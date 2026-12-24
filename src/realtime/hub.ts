/**
 * Realtime hub: WebSocket gameplay server.
 * The server is authoritative for moves, clocks, and results.
 */
import type { WebSocket } from "ws";
import { getDb, now, tx } from "@/lib/db";
import { verifySessionToken } from "@/lib/auth/crypto";
import {
  applyMove,
  buildState,
  clocksAt,
  declineDraw,
  drawOfferedByOpponent,
  finishGame,
  getGameRow,
  offerDraw,
  resignGame,
  requestTakeback,
  acceptDraw,
  TIME_CONTROLS,
} from "@/lib/chess/game";
import { createGame, abandonStaleGames } from "@/lib/chess/service";
import { applyGameRatings } from "@/lib/rating/apply";
import { checkAchievements } from "@/lib/achievements";
import { usernameOf, notify } from "@/lib/social";
import { chooseBotMove, BOT_LEVELS } from "./engine";
import type { ClientMsg, ServerMsg, MovePayload } from "./protocol";
import { runTournamentTick } from "@/lib/tournaments/scheduler";

interface Conn {
  ws: WebSocket;
  userId: string | null;
  username: string;
  subscriptions: Set<string>;
  alive: boolean;
  lastMsgAt: number;
  msgWindow: number[];
  challengeTo?: string;
}

interface QueueEntry {
  conn: Conn;
  timeControl: string;
  rated: boolean;
  rating: number;
  since: number;
}

interface Challenge {
  id: string;
  fromId: string;
  fromName: string;
  toId: string;
  timeControl: string;
  rated: boolean;
  type: "live" | "daily";
  createdAt: number;
}

const conns = new Set<Conn>();
const queues = new Map<string, QueueEntry[]>(); // key: tc|rated
const challenges = new Map<string, Challenge>();
const gameSubs = new Map<string, Set<Conn>>(); // gameId -> conns
const userConns = new Map<string, Set<Conn>>(); // userId -> conns
const botGames = new Set<string>();
const spectatorDelayMs = 3000;

function send(conn: Conn, msg: ServerMsg): void {
  if (conn.ws.readyState === 1) {
    try {
      conn.ws.send(JSON.stringify(msg));
    } catch {
      /* ignore */
    }
  }
}

function broadcastGame(gameId: string, msg: ServerMsg, exclude?: Conn): void {
  const subs = gameSubs.get(gameId);
  if (!subs) return;
  for (const c of subs) {
    if (c === exclude) continue;
    send(c, msg);
  }
}

/** Spectators get moves after a delay to reduce ghosting. */
function broadcastMove(gameId: string, msg: ServerMsg): void {
  const subs = gameSubs.get(gameId);
  if (!subs) return;
  const row = getGameRow(gameId);
  for (const c of subs) {
    const isPlayer =
      row && ((row.white_id && c.userId === row.white_id) || (row.black_id && c.userId === row.black_id));
    if (isPlayer || !row || row.type !== "live" || !row.rated) {
      send(c, msg);
    } else {
      const payload = JSON.stringify(msg);
      setTimeout(() => {
        if (c.ws.readyState === 1) c.ws.send(payload);
      }, spectatorDelayMs);
    }
  }
}

function onlineCount(): number {
  return userConns.size;
}

function presenceUpdate(userId: string, online: boolean): void {
  const db = getDb();
  db.prepare("UPDATE profiles SET is_online = ?, last_seen_at = ? WHERE user_id = ?").run(
    online ? 1 : 0,
    now(),
    userId
  );
  let username = "";
  try {
    username = usernameOf(userId);
  } catch {
    return;
  }
  // notify friends' connections
  const friends = db
    .prepare("SELECT friend_id FROM friendships WHERE user_id = ?")
    .all(userId) as Array<{ friend_id: string }>;
  for (const f of friends) {
    const set = userConns.get(f.friend_id);
    if (set) for (const c of set) send(c, { t: "presence", username, online });
  }
}

// ---------------- matchmaking ----------------

function ratingOf(userId: string, category: string): number {
  const r = getDb()
    .prepare("SELECT rating FROM ratings WHERE user_id = ? AND category = ?")
    .get(userId, category) as { rating: number } | undefined;
  return r?.rating ?? 1200;
}

function enqueue(conn: Conn, timeControl: string, rated: boolean): void {
  const tc = TIME_CONTROLS[timeControl];
  if (!tc || tc.category === "daily") {
    send(conn, { t: "error", message: "Invalid time control for live play." });
    return;
  }
  if (!conn.userId) {
    send(conn, { t: "error", message: "Sign in to play." });
    return;
  }
  dequeue(conn);
  const key = `${timeControl}|${rated ? 1 : 0}`;
  const list = queues.get(key) ?? [];
  const entry: QueueEntry = {
    conn,
    timeControl,
    rated,
    rating: ratingOf(conn.userId, tc.category),
    since: now(),
  };

  // Try to find a compatible opponent now.
  for (let i = 0; i < list.length; i++) {
    const opp = list[i];
    if (opp.conn.userId === conn.userId) continue;
    const waitMs = now() - opp.since;
    const tolerance = 200 + Math.floor(waitMs / 2000) * 50;
    if (Math.abs(opp.rating - entry.rating) <= tolerance) {
      list.splice(i, 1);
      queues.set(key, list);
      matchPair(opp, entry);
      send(conn, { t: "queued", timeControl });
      return;
    }
  }
  list.push(entry);
  queues.set(key, list);
  send(conn, { t: "queued", timeControl });
}

function dequeue(conn: Conn): void {
  for (const [key, list] of queues) {
    const idx = list.findIndex((e) => e.conn === conn);
    if (idx >= 0) {
      list.splice(idx, 1);
      queues.set(key, list);
      send(conn, { t: "dequeued" });
    }
  }
}

function matchPair(a: QueueEntry, b: QueueEntry): void {
  const whiteFirst = Math.random() < 0.5;
  const white = whiteFirst ? a : b;
  const black = whiteFirst ? b : a;
  const gameId = createGame({
    type: "live",
    timeControl: a.timeControl,
    rated: a.rated,
    whiteId: white.conn.userId,
    blackId: black.conn.userId,
  });
  send(white.conn, { t: "matched", gameId });
  send(black.conn, { t: "matched", gameId });
  subscribe(white.conn, gameId);
  subscribe(black.conn, gameId);
  pushState(gameId);
}

// ---------------- subscriptions ----------------

function subscribe(conn: Conn, gameId: string): void {
  if (!conn.userId) return;
  const row = getGameRow(gameId);
  if (!row) {
    send(conn, { t: "error", message: "Game not found." });
    return;
  }
  const isPlayer =
    row.white_id === conn.userId || row.black_id === conn.userId || row.status !== "playing";
  // Players always; others only once the game has started (no queue sniping).
  if (!isPlayer && row.status === "queued") {
    send(conn, { t: "error", message: "Game has not started yet." });
    return;
  }
  conn.subscriptions.add(gameId);
  let set = gameSubs.get(gameId);
  if (!set) {
    set = new Set();
    gameSubs.set(gameId, set);
  }
  set.add(conn);
}

function unsubscribe(conn: Conn, gameId: string): void {
  conn.subscriptions.delete(gameId);
  gameSubs.get(gameId)?.delete(conn);
}

function pushState(gameId: string): void {
  const row = getGameRow(gameId);
  if (!row) return;
  const state = buildState(row);
  const moves: MovePayload[] = state.history.map((h, i) => ({
    san: h.san,
    from: h.from,
    to: h.to,
    promotion: h.promotion,
    fen: h.fen,
    ply: i + 1,
  }));
  const db = getDb();
  const clocks = clocksAt(row);
  const whiteName = row.white_id ? usernameOf(row.white_id) : "Stockfish";
  const blackName = row.black_id ? usernameOf(row.black_id) : "Stockfish";
  const whiteRating = row.white_id ? row.white_rating_start : null;
  const blackRating = row.black_id ? row.black_rating_start : null;
  const subs = gameSubs.get(gameId);
  if (!subs) return;
  for (const c of subs) {
    const youPlay =
      c.userId && c.userId === row.white_id
        ? "w"
        : c.userId && c.userId === row.black_id
          ? "b"
          : null;
    send(c, {
      t: "state",
      gameId,
      fen: state.fen,
      turn: state.turn,
      status: state.status,
      moves,
      whiteId: row.white_id,
      blackId: row.black_id,
      whiteName,
      blackName,
      whiteRating,
      blackRating,
      clocks: { ...clocks, turn: state.turn, at: now() },
      rated: Boolean(row.rated),
      type: row.type,
      timeControl: row.time_control,
      youPlay,
      drawOffered: youPlay && c.userId ? drawOfferedByOpponent(gameId, c.userId) : false,
      result:
        state.status !== "playing"
          ? {
              result: row.result ?? "*",
              winner: (row.winner as "w" | "b" | null) ?? null,
              reason: row.end_reason ?? "",
            }
          : undefined,
    });
  }
}

// ---------------- game flow ----------------

function handleMove(conn: Conn, msg: Extract<ClientMsg, { t: "move" }>): void {
  if (!conn.userId) return;
  const row = getGameRow(msg.gameId);
  if (!row) return send(conn, { t: "error", message: "Game not found." });
  if (row.status !== "playing") return send(conn, { t: "error", message: "Game is over." });

  const res = applyMove(msg.gameId, {
    from: msg.from,
    to: msg.to,
    promotion: msg.promotion,
    actorId: conn.userId,
  });
  if (!res.ok) {
    // count illegal attempts (anti-cheat evidence trail)
    getDb()
      .prepare(
        "INSERT INTO audit_log (user_id, action, detail, created_at) VALUES (?, 'illegal_move', ?, ?)"
      )
      .run(conn.userId, JSON.stringify({ gameId: msg.gameId, from: msg.from, to: msg.to }), now());
    return send(conn, { t: "error", message: res.error ?? "Move rejected.", code: "illegal" });
  }

  const state = res.game!;
  const last = state.history[state.history.length - 1];
  const movePayload: MovePayload = {
    san: last.san,
    from: last.from,
    to: last.to,
    promotion: last.promotion,
    fen: last.fen,
    ply: state.moveCount,
  };
  const row2 = getGameRow(msg.gameId)!;
  const clocks = clocksAt(row2);
  broadcastMove(msg.gameId, {
    t: "move",
    gameId: msg.gameId,
    move: movePayload,
    turn: state.turn,
    clocks: { ...clocks, turn: state.turn, at: now() },
  });

  if (res.ended) {
    finishAndBroadcast(msg.gameId, res.ended.result, res.ended.winner, res.ended.reason);
    return;
  }

  // Bot reply for computer games.
  if (row2.type === "computer") {
    const botIsWhite = row2.white_id === null;
    const botTurn = botIsWhite ? state.turn === "w" : state.turn === "b";
    if (botTurn) void scheduleBotMove(msg.gameId);
  }
}

async function scheduleBotMove(gameId: string): Promise<void> {
  const row = getGameRow(gameId);
  if (!row || row.status !== "playing" || row.type !== "computer") return;
  if (botGames.has(gameId)) return;
  botGames.add(gameId);
  broadcastGame(gameId, { t: "botThinking", gameId, thinking: true });
  try {
    const levelRow = getDb()
      .prepare(
        "SELECT detail FROM audit_log WHERE action = 'bot_level' AND detail LIKE ? ORDER BY id DESC LIMIT 1"
      )
      .get(`%${gameId}%`) as { detail: string } | undefined;
    const level = parseInt(levelRow?.detail?.match(/"level":(\d+)/)?.[1] ?? "3", 10);
    const moveUci = await chooseBotMove(row.fen, level, { randomOpening: true });
    if (!moveUci) return;
    const from = moveUci.slice(0, 2);
    const to = moveUci.slice(2, 4);
    const promotion = moveUci.length > 4 ? moveUci.slice(4) : undefined;
    const res = applyMove(gameId, { from, to, promotion, actorId: "", asBot: true });
    if (!res.ok) {
      // Bot attempted something illegal (shouldn't happen) — random legal fallback.
      const { Chess } = await import("chess.js");
      const c = new Chess(row.fen);
      const legal = c.moves({ verbose: true });
      if (legal.length) {
        const pick = legal[Math.floor(Math.random() * legal.length)];
        const fallback = applyMove(gameId, {
          from: pick.from,
          to: pick.to,
          promotion: pick.promotion,
          actorId: "",
          asBot: true,
        });
        if (fallback.ok) emitMoveBroadcast(gameId, fallback.game!);
      }
      return;
    }
    emitMoveBroadcast(gameId, res.game!);
    if (res.ended) finishAndBroadcast(gameId, res.ended.result, res.ended.winner, res.ended.reason);
  } catch (err) {
    console.error("[bot]", gameId, err);
  } finally {
    botGames.delete(gameId);
    broadcastGame(gameId, { t: "botThinking", gameId, thinking: false });
  }
}

function emitMoveBroadcast(gameId: string, state: ReturnType<typeof buildState>): void {
  const last = state.history[state.history.length - 1];
  if (!last) return;
  const row = getGameRow(gameId)!;
  const clocks = clocksAt(row);
  broadcastMove(gameId, {
    t: "move",
    gameId,
    move: {
      san: last.san,
      from: last.from,
      to: last.to,
      promotion: last.promotion,
      fen: last.fen,
      ply: state.moveCount,
    },
    turn: state.turn,
    clocks: { ...clocks, turn: state.turn, at: now() },
  });
  if (row.type === "computer" && state.status === "playing") {
    const botIsWhite = row.white_id === null;
    const botTurn = botIsWhite ? state.turn === "w" : state.turn === "b";
    if (botTurn) void scheduleBotMove(gameId);
  }
}

function finishAndBroadcast(
  gameId: string,
  result: string,
  winner: "w" | "b" | null,
  reason: string
): void {
  const row = getGameRow(gameId);
  if (!row) return;
  const ratingChanges = applyGameRatings({
    gameId,
    timeControl: row.time_control,
    rated: Boolean(row.rated) && row.type !== "computer",
    whiteId: row.white_id,
    blackId: row.black_id,
    result,
  });
  // notify players + achievements
  for (const uid of [row.white_id, row.black_id]) {
    if (!uid) continue;
    const unlocked = checkAchievements(uid);
    const username = usernameOf(uid);
    notify(
      uid,
      "game_over",
      "Game finished",
      `Result: ${result} (${reason})`,
      `/game/${gameId}`
    );
    void username;
    void unlocked;
  }
  broadcastGame(gameId, {
    t: "gameover",
    gameId,
    result,
    winner,
    reason,
    ratingChanges: { white: ratingChanges.whiteChange, black: ratingChanges.blackChange },
    whiteRating: ratingChanges.whiteChange,
    blackRating: ratingChanges.blackChange,
  });
  // tournament hook
  if (row.tournament_id) {
    runTournamentTick(row.tournament_id);
  }
}

// ---------------- challenges ----------------

function makeChallenge(conn: Conn, msg: Extract<ClientMsg, { t: "challenge" }>): void {
  if (!conn.userId) return;
  // live challenges must use a real-time clock (daily games go through REST)
  const tc = TIME_CONTROLS[msg.timeControl];
  if (!tc || tc.category === "daily") {
    return send(conn, { t: "error", message: "Invalid time control for a live challenge." });
  }
  const db = getDb();
  const target = db
    .prepare("SELECT user_id FROM profiles WHERE lower(username) = lower(?)")
    .get(msg.toUsername) as { user_id: string } | undefined;
  if (!target) return send(conn, { t: "error", message: "Player not found." });
  if (target.user_id === conn.userId)
    return send(conn, { t: "error", message: "You cannot challenge yourself." });
  const blocked = db
    .prepare("SELECT 1 FROM blocked_users WHERE user_id = ? AND blocked_id = ?")
    .get(target.user_id, conn.userId);
  if (blocked) return send(conn, { t: "error", message: "This player is not accepting challenges." });
  const settings = db
    .prepare("SELECT allow_challenges FROM profiles WHERE user_id = ?")
    .get(target.user_id) as { allow_challenges: string };
  if (settings.allow_challenges === "none")
    return send(conn, { t: "error", message: "This player is not accepting challenges." });
  if (settings.allow_challenges === "friends") {
    const friends = db
      .prepare("SELECT 1 FROM friendships WHERE user_id = ? AND friend_id = ?")
      .get(target.user_id, conn.userId);
    if (!friends) return send(conn, { t: "error", message: "This player only accepts friend challenges." });
  }
  const id = `ch_${now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const challenge: Challenge = {
    id,
    fromId: conn.userId,
    fromName: conn.username,
    toId: target.user_id,
    timeControl: msg.timeControl,
    rated: msg.rated,
    type: msg.type,
    createdAt: now(),
  };
  challenges.set(id, challenge);
  const targets = userConns.get(target.user_id);
  if (targets) {
    for (const c of targets) {
      send(c, {
        t: "challenge",
        id,
        from: conn.username,
        to: "",
        timeControl: msg.timeControl,
        rated: msg.rated,
        type: msg.type,
      });
    }
  } else {
    notify(
      target.user_id,
      "challenge",
      "Challenge received",
      `${conn.username} challenged you to ${msg.timeControl}`,
      "/play"
    );
  }
  send(conn, { t: "challengeResponse", id, accepted: false }); // queued marker
  setTimeout(() => challenges.delete(id), 120_000);
}

function respondChallenge(conn: Conn, msg: Extract<ClientMsg, { t: "respondChallenge" }>): void {
  const ch = challenges.get(msg.challengeId);
  if (!ch || ch.toId !== conn.userId) {
    return send(conn, { t: "error", message: "Challenge expired." });
  }
  challenges.delete(msg.challengeId);
  if (!msg.accept) {
    const fromConns = userConns.get(ch.fromId);
    if (fromConns) for (const c of fromConns) send(c, { t: "challengeResponse", id: ch.id, accepted: false });
    return;
  }
  const gameId = createGame({
    type: ch.type === "daily" ? "daily" : "live",
    timeControl: ch.timeControl,
    rated: ch.rated,
    whiteId: ch.fromId,
    blackId: conn.userId,
  });
  for (const uid of [ch.fromId, ch.toId]) {
    const set = userConns.get(uid);
    if (set) for (const c of set) send(c, { t: "challengeResponse", id: ch.id, accepted: true, gameId });
  }
  const fromConns = userConns.get(ch.fromId);
  if (fromConns) for (const c of fromConns) subscribe(c, gameId);
  subscribe(conn, gameId);
  pushState(gameId);
}

// ---------------- bot games ----------------

function startBotGame(conn: Conn, msg: Extract<ClientMsg, { t: "botGame" }>): void {
  if (!conn.userId) return;
  const tc = TIME_CONTROLS[msg.timeControl];
  if (!tc) return send(conn, { t: "error", message: "Invalid time control." });
  // normalize strength (1–20) to engine tiers (1–6)
  let level = Number.isFinite(msg.level) ? Math.min(6, Math.max(1, msg.level!)) : 0;
  if (!level && Number.isFinite(msg.strength)) {
    level = Math.min(6, Math.max(1, Math.round(((msg.strength as number) / 20) * 6)));
  }
  if (!level) level = 3;
  const requested = msg.color ?? msg.asColor ?? "random";
  const color: "w" | "b" = requested === "w" || requested === "b" ? requested : Math.random() < 0.5 ? "w" : "b";
  const whiteId = color === "w" ? conn.userId : null;
  const blackId = color === "b" ? conn.userId : null;
  const gameId = createGame({
    type: "computer",
    timeControl: msg.timeControl,
    rated: false,
    whiteId,
    blackId,
  });
  getDb()
    .prepare("INSERT INTO audit_log (user_id, action, detail, created_at) VALUES (?, 'bot_level', ?, ?)")
    .run(conn.userId, JSON.stringify({ gameId, level }), now());
  send(conn, { t: "matched", gameId });
  subscribe(conn, gameId);
  pushState(gameId);
  // If the bot is white, it moves first.
  if (color === "b") void scheduleBotMove(gameId);
}

// ---------------- main message router ----------------

function handle(conn: Conn, raw: string): void {
  // simple rate limiting: max 30 messages / 5s
  const t = now();
  conn.msgWindow = conn.msgWindow.filter((x) => t - x < 5000);
  if (conn.msgWindow.length >= 30) {
    return send(conn, { t: "error", message: "Slow down.", code: "rate" });
  }
  conn.msgWindow.push(t);

  let msg: ClientMsg;
  try {
    msg = JSON.parse(raw) as ClientMsg;
  } catch {
    return send(conn, { t: "error", message: "Invalid message." });
  }
  switch (msg.t) {
    case "ping":
      return send(conn, { t: "pong", serverTime: now() });
    case "queue":
      return enqueue(conn, msg.timeControl, msg.rated !== false);
    case "dequeue":
      return dequeue(conn);
    case "move":
      return handleMove(conn, msg);
    case "resign": {
      const res = resignGame(msg.gameId, conn.userId ?? "");
      if (!res.ok) return send(conn, { t: "error", message: res.error! });
      if (res.ended) finishAndBroadcast(msg.gameId, res.ended.result, res.ended.winner, res.ended.reason);
      return;
    }
    case "draw": {
      if (msg.action === "offer") {
        const res = offerDraw(msg.gameId, conn.userId ?? "");
        if (!res.ok) return send(conn, { t: "error", message: res.error! });
        if (res.accepted) {
          finishAndBroadcast(msg.gameId, "1/2-1/2", null, "agreement");
        } else {
          broadcastGame(msg.gameId, { t: "drawOffered", gameId: msg.gameId, by: "w" }, conn);
        }
        return;
      }
      if (msg.action === "accept") {
        const res = acceptDraw(msg.gameId, conn.userId ?? "");
        if (!res.ok) return send(conn, { t: "error", message: res.error! });
        finishAndBroadcast(msg.gameId, "1/2-1/2", null, "agreement");
        return;
      }
      declineDraw(msg.gameId, conn.userId ?? "");
      broadcastGame(msg.gameId, { t: "drawDeclined", gameId: msg.gameId });
      return;
    }
    case "takeback": {
      const res = requestTakeback(msg.gameId, conn.userId ?? "");
      if (!res.ok) return send(conn, { t: "error", message: res.error! });
      pushState(msg.gameId);
      return;
    }
    case "chat": {
      if (!conn.userId) return;
      if (!msg.body?.trim() || msg.body.length > 500) return;
      const row = getGameRow(msg.gameId);
      if (!row) return;
      if (!row.chat_enabled) return;
      broadcastGame(msg.gameId, {
        t: "chat",
        gameId: msg.gameId,
        from: conn.username,
        body: msg.body.trim(),
        at: now(),
      });
      return;
    }
    case "subscribe":
      subscribe(conn, msg.gameId);
      pushState(msg.gameId);
      return;
    case "unsubscribe":
      return unsubscribe(conn, msg.gameId);
    case "botGame":
      return startBotGame(conn, msg);
    case "challenge":
      return makeChallenge(conn, msg);
    case "respondChallenge":
      return respondChallenge(conn, msg);
    default:
      return send(conn, { t: "error", message: "Unknown message." });
  }
}

// ---------------- connection lifecycle ----------------

export function handleConnection(ws: WebSocket, req: { headers: Record<string, unknown> }): void {
  const cookieHeader = String(req.headers.cookie ?? "");
  const cookies = parseCookies(cookieHeader);
  const payload = verifySessionToken(cookies["dc_session"]);
  const conn: Conn = {
    ws,
    userId: payload?.uid ?? null,
    username: "",
    subscriptions: new Set(),
    alive: true,
    lastMsgAt: now(),
    msgWindow: [],
  };
  if (conn.userId) {
    try {
      conn.username = usernameOf(conn.userId);
    } catch {
      conn.userId = null;
    }
  }
  if (conn.userId) {
    let set = userConns.get(conn.userId);
    if (!set) {
      set = new Set();
      userConns.set(conn.userId, set);
    }
    set.add(conn);
    if (set.size === 1) presenceUpdate(conn.userId, true);
  }
  conns.add(conn);
  send(conn, { t: "hello", userId: conn.userId, online: onlineCount() });

  ws.on("message", (data: unknown) => {
    conn.alive = true;
    try {
      handle(conn, String(data));
    } catch (err) {
      console.error("[ws] message error", err);
      send(conn, { t: "error", message: "Server error." });
    }
  });
  ws.on("close", () => {
    dequeue(conn);
    for (const g of [...conn.subscriptions]) unsubscribe(conn, g);
    conns.delete(conn);
    if (conn.userId) {
      const set = userConns.get(conn.userId);
      if (set) {
        set.delete(conn);
        if (set.size === 0) {
          userConns.delete(conn.userId);
          presenceUpdate(conn.userId, false);
        }
      }
    }
  });
  ws.on("error", () => {
    /* handled via close */
  });
}

function parseCookies(header: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

// ---------------- background loops ----------------

let clockTimer: ReturnType<typeof setInterval> | null = null;
let tickTimer: ReturnType<typeof setInterval> | null = null;

export function startBackgroundJobs(): void {
  if (clockTimer) return;

  // Clock ticking + timeout detection (live games).
  clockTimer = setInterval(() => {
    try {
      const playing = getDb()
        .prepare(
          `SELECT id, turn, type, status FROM games
           WHERE status = 'playing' AND (type = 'live' OR type = 'computer' OR type = 'tournament')`
        )
        .all() as Array<{ id: string; turn: string; type: string; status: string }>;
      const at = now();
      for (const g of playing) {
        const row = getGameRow(g.id);
        if (!row || row.status !== "playing") continue;
        const clocks = clocksAt(row, at);
        if (clocks.whiteMs != null && clocks.blackMs != null) {
          if (clocks.whiteMs <= 0 || clocks.blackMs <= 0) {
            const winner: "w" | "b" = clocks.whiteMs <= 0 ? "b" : "w";
            tx(() => finishGame(g.id, winner === "w" ? "1-0" : "0-1", winner, "timeout", at));
            finishAndBroadcast(g.id, winner === "w" ? "1-0" : "0-1", winner, "timeout");
            continue;
          }
          if (gameSubs.has(g.id)) {
            broadcastGame(g.id, {
              t: "clock",
              gameId: g.id,
              clocks: { ...clocks, turn: row.turn as "w" | "b", at },
            });
          }
        } else if (g.type === "daily") {
          // Daily: 24h per move.
          const deadline = (row.last_move_at ?? row.created_at) + 24 * 3600_000;
          if (at > deadline) {
            const winner: "w" | "b" = row.turn === "w" ? "b" : "w";
            tx(() => finishGame(g.id, winner === "w" ? "1-0" : "0-1", winner, "timeout", at));
            finishAndBroadcast(g.id, winner === "w" ? "1-0" : "0-1", winner, "timeout");
          }
        }
      }
    } catch (err) {
      console.error("[clock]", err);
    }
  }, 1000);

  // Matchmaking starvation check: periodically try to pair queued entries across widening tolerance.
  tickTimer = setInterval(() => {
    try {
      for (const [key, list] of queues) {
        if (list.length < 2) continue;
        for (let i = 0; i < list.length; i++) {
          for (let j = i + 1; j < list.length; j++) {
            const a = list[i];
            const b = list[j];
            if (!a || !b || a.conn.userId === b.conn.userId) continue;
            const wait = now() - Math.min(a.since, b.since);
            const tolerance = 250 + Math.floor(wait / 3000) * 75;
            if (Math.abs(a.rating - b.rating) <= tolerance) {
              list.splice(j, 1);
              list.splice(i, 1);
              queues.set(key, list);
              matchPair(a, b);
              break;
            }
          }
        }
      }
      // tournament scheduler
      runTournamentTick();
      // stale live game abandonment
      abandonStaleGames(10 * 60_000);
    } catch (err) {
      console.error("[tick]", err);
    }
  }, 5000);
}

export function stopBackgroundJobs(): void {
  if (clockTimer) clearInterval(clockTimer);
  if (tickTimer) clearInterval(tickTimer);
  clockTimer = null;
  tickTimer = null;
}

export { BOT_LEVELS };
