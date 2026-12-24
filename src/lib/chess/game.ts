/**
 * Server-authoritative game engine.
 * Every move is validated with chess.js against the persisted FEN;
 * clocks are computed from server time — clients never supply clock state.
 */
import { Chess } from "chess.js";
import { getDb, now, tx } from "@/lib/db";

export type Color = "w" | "b";

export interface TimeControl {
  key: string;
  label: string;
  baseMs: number;
  incMs: number;
  category: "bullet" | "blitz" | "rapid" | "daily";
}

export const TIME_CONTROLS: Record<string, TimeControl> = {
  "1+0": { key: "1+0", label: "Bullet 1+0", baseMs: 60_000, incMs: 0, category: "bullet" },
  "2+1": { key: "2+1", label: "Bullet 2+1", baseMs: 120_000, incMs: 1_000, category: "bullet" },
  "3+0": { key: "3+0", label: "Blitz 3+0", baseMs: 180_000, incMs: 0, category: "blitz" },
  "3+2": { key: "3+2", label: "Blitz 3+2", baseMs: 180_000, incMs: 2_000, category: "blitz" },
  "5+0": { key: "5+0", label: "Blitz 5+0", baseMs: 300_000, incMs: 0, category: "blitz" },
  "5+3": { key: "5+3", label: "Blitz 5+3", baseMs: 300_000, incMs: 3_000, category: "blitz" },
  "10+0": { key: "10+0", label: "Rapid 10+0", baseMs: 600_000, incMs: 0, category: "rapid" },
  "10+5": { key: "10+5", label: "Rapid 10+5", baseMs: 600_000, incMs: 5_000, category: "rapid" },
  "15+10": { key: "15+10", label: "Rapid 15+10", baseMs: 900_000, incMs: 10_000, category: "rapid" },
  daily: { key: "daily", label: "Daily", baseMs: 7 * 24 * 3600_000, incMs: 0, category: "daily" },
};

export interface GameState {
  id: string;
  fen: string;
  turn: Color;
  status: string;
  whiteId: string | null;
  blackId: string | null;
  moveCount: number;
  whiteClockMs: number | null;
  blackClockMs: number | null;
  lastMoveAt: number | null;
  history: Array<{ san: string; from: string; to: string; promotion?: string; fen: string }>;
}

export interface MoveResult {
  ok: boolean;
  error?: string;
  game?: GameState;
  ended?: { result: string; winner: Color | null; reason: string };
}

export interface GameRow {
  id: string;
  type: string;
  time_control: string;
  tc_base_ms: number;
  tc_inc_ms: number;
  rated: number;
  status: string;
  white_id: string | null;
  black_id: string | null;
  white_rating_start: number | null;
  black_rating_start: number | null;
  white_rating_change: number | null;
  black_rating_change: number | null;
  result: string | null;
  winner: string | null;
  end_reason: string | null;
  fen: string;
  initial_fen: string;
  turn: string;
  move_count: number;
  white_clock_ms: number | null;
  black_clock_ms: number | null;
  last_move_at: number | null;
  created_at: number;
  ended_at: number | null;
  tournament_id: string | null;
  opening: string | null;
  opening_eco: string | null;
  chat_enabled: number;
  pgn: string;
}

export function getGameRow(id: string): GameRow | undefined {
  return getDb().prepare("SELECT * FROM games WHERE id = ?").get(id) as GameRow | undefined;
}

export function loadChess(row: GameRow): Chess {
  const c = new Chess();
  c.load(row.fen);
  return c;
}

export function buildState(row: GameRow): GameState {
  const moves = getDb()
    .prepare(
      "SELECT san, from_sq, to_sq, promotion, fen_after FROM game_moves WHERE game_id = ? ORDER BY ply"
    )
    .all(row.id) as Array<{
    san: string;
    from_sq: string;
    to_sq: string;
    promotion: string | null;
    fen_after: string;
  }>;
  return {
    id: row.id,
    fen: row.fen,
    turn: row.turn as Color,
    status: row.status,
    whiteId: row.white_id,
    blackId: row.black_id,
    moveCount: row.move_count,
    whiteClockMs: row.white_clock_ms,
    blackClockMs: row.black_clock_ms,
    lastMoveAt: row.last_move_at,
    history: moves.map((m) => ({
      san: m.san,
      from: m.from_sq,
      to: m.to_sq,
      promotion: m.promotion ?? undefined,
      fen: m.fen_after,
    })),
  };
}

/** Clocks remaining for a side at `at` (server time). Null clock = untimed. */
export function clocksAt(row: GameRow, at: number = now()): {
  whiteMs: number | null;
  blackMs: number | null;
} {
  if (row.status !== "playing") {
    return { whiteMs: row.white_clock_ms, blackMs: row.black_clock_ms };
  }
  if (row.white_clock_ms == null || row.black_clock_ms == null) {
    return { whiteMs: row.white_clock_ms, blackMs: row.black_clock_ms };
  }
  if (!row.last_move_at) {
    return { whiteMs: row.white_clock_ms, blackMs: row.black_clock_ms };
  }
  const elapsed = Math.max(0, at - row.last_move_at);
  if (row.turn === "w") {
    return { whiteMs: Math.max(0, row.white_clock_ms - elapsed), blackMs: row.black_clock_ms };
  }
  return { whiteMs: row.white_clock_ms, blackMs: Math.max(0, row.black_clock_ms - elapsed) };
}

export interface EndCondition {
  result: string; // "1-0" | "0-1" | "1/2-1/2"
  winner: Color | null;
  reason: string;
}

function detectEnd(c: Chess): EndCondition | null {
  if (c.isCheckmate()) {
    const winner: Color = c.turn() === "w" ? "b" : "w";
    return {
      result: winner === "w" ? "1-0" : "0-1",
      winner,
      reason: "checkmate",
    };
  }
  if (c.isStalemate()) return { result: "1/2-1/2", winner: null, reason: "stalemate" };
  if (c.isThreefoldRepetition())
    return { result: "1/2-1/2", winner: null, reason: "repetition" };
  if (c.isDrawByFiftyMoves())
    return { result: "1/2-1/2", winner: null, reason: "fifty" };
  if (c.isInsufficientMaterial())
    return { result: "1/2-1/2", winner: null, reason: "material" };
  if (c.isDraw()) return { result: "1/2-1/2", winner: null, reason: "draw" };
  return null;
}

export interface ApplyMoveOptions {
  from: string;
  to: string;
  promotion?: string;
  /** Who is making the move (user id) — authorization check. */
  actorId: string;
  /** Internal bot move (computer games only) — skips actor authorization. */
  asBot?: boolean;
}

/**
 * Apply a move to a live game. Validates actor, turn, legality, clocks.
 * Returns updated state or an error. Ends the game when rules require it.
 */
export function applyMove(gameId: string, opts: ApplyMoveOptions): MoveResult {
  const db = getDb();
  const row = getGameRow(gameId);
  if (!row) return { ok: false, error: "Game not found." };
  if (row.status !== "playing") return { ok: false, error: "Game is over." };

  let color: Color;
  if (opts.asBot) {
    if (row.type !== "computer") return { ok: false, error: "Invalid bot move." };
    color = row.turn as Color;
  } else {
    const isWhite = row.white_id === opts.actorId;
    const isBlack = row.black_id === opts.actorId;
    if (!isWhite && !isBlack) return { ok: false, error: "You are not in this game." };
    color = isWhite ? "w" : "b";
    if (row.turn !== color) return { ok: false, error: "It is not your turn." };
  }

  const chess = loadChess(row);

  // Legality — chess.js throws on illegal moves.
  let move;
  try {
    move = chess.move({
      from: opts.from,
      to: opts.to,
      promotion: opts.promotion || "q",
    });
  } catch {
    return { ok: false, error: "Illegal move." };
  }

  const at = now();
  const { whiteMs, blackMs } = clocksAt(row, at);
  let newWhite = whiteMs;
  let newBlack = blackMs;
  if (newWhite != null && newBlack != null) {
    if (newWhite <= 0 || newBlack <= 0) {
      // Clock already expired — flag before move counts.
      return finishByTimeout(gameId, row, at);
    }
    // Charge mover, then add increment.
    if (color === "w") {
      newWhite = Math.max(0, newWhite + row.tc_inc_ms);
    } else {
      newBlack = Math.max(0, newBlack + row.tc_inc_ms);
    }
  }

  const end = detectEnd(chess);
  const san = move.san;
  const fen = chess.fen();
  const ply = row.move_count + 1;

  const updated = tx(() => {
    db.prepare(
      `INSERT INTO game_moves (game_id, ply, san, from_sq, to_sq, promotion, fen_after, clock_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      gameId,
      ply,
      san,
      opts.from,
      opts.to,
      opts.promotion ?? null,
      fen,
      color === "w" ? newWhite : newBlack,
      at
    );
    db.prepare(
      `UPDATE games SET fen = ?, turn = ?, move_count = ?, white_clock_ms = ?, black_clock_ms = ?,
        last_move_at = ? WHERE id = ?`
    ).run(fen, chess.turn(), ply, newWhite, newBlack, at, gameId);

    if (end) {
      finishGame(gameId, end.result, end.winner, end.reason, at);
    }
    return getGameRow(gameId)!;
  });

  return {
    ok: true,
    game: buildState(updated),
    ended: end
      ? { result: end.result, winner: end.winner, reason: end.reason }
      : undefined,
  };
}

function finishByTimeout(gameId: string, row: GameRow, at: number): MoveResult {
  const { whiteMs, blackMs } = clocksAt(row, at);
  const winner: Color = (whiteMs ?? 1) <= 0 ? "b" : "w";
  tx(() => finishGame(gameId, winner === "w" ? "1-0" : "0-1", winner, "timeout", at));
  const updated = getGameRow(gameId)!;
  return {
    ok: false,
    error: "Flag fell.",
    game: buildState(updated),
    ended: { result: winner === "w" ? "1-0" : "0-1", winner, reason: "timeout" },
  };
}

/** Persist game-over state + participants bookkeeping (ratings handled separately). */
export function finishGame(
  gameId: string,
  result: string,
  winner: Color | null,
  reason: string,
  at: number = now()
): void {
  const db = getDb();
  const row = getGameRow(gameId);
  if (!row || row.status !== "playing") return;
  const c = loadChess(row);
  // Rebuild PGN from full move list.
  const moves = db
    .prepare("SELECT san, ply FROM game_moves WHERE game_id = ? ORDER BY ply")
    .all(gameId) as Array<{ san: string; ply: number }>;
  const pgn = rebuildPgn(row, moves);
  db.prepare(
    `UPDATE games SET status = 'finished', result = ?, winner = ?, end_reason = ?,
      ended_at = ?, pgn = ?, fen = ? WHERE id = ?`
  ).run(
    result,
    winner,
    reason,
    at,
    pgn,
    c.isGameOver() ? row.fen : row.fen,
    gameId
  );
}

function rebuildPgn(
  row: GameRow,
  moves: Array<{ san: string; ply: number }>
): string {
  try {
    const c = new Chess();
    if (row.initial_fen !== new Chess().fen()) {
      c.load(row.initial_fen);
      c.setHeader("SetUp", "1");
      c.setHeader("FEN", row.initial_fen);
    }
    c.setHeader("Event", row.type === "computer" ? "Derchess vs Computer" : "Derchess Live Game");
    c.setHeader("Site", "Derchess");
    c.setHeader("Date", new Date().toISOString().slice(0, 10).replace(/-/g, "."));
    c.setHeader("White", row.white_id ?? "?");
    c.setHeader("Black", row.black_id ?? "?");
    for (const m of moves) {
      try {
        c.move(m.san);
      } catch {
        break;
      }
    }
    return c.pgn();
  } catch {
    return "";
  }
}

export function resignGame(gameId: string, actorId: string): MoveResult {
  const row = getGameRow(gameId);
  if (!row) return { ok: false, error: "Game not found." };
  if (row.status !== "playing") return { ok: false, error: "Game is over." };
  let loser: Color | null = null;
  if (row.white_id === actorId) loser = "w";
  else if (row.black_id === actorId) loser = "b";
  else return { ok: false, error: "You are not in this game." };
  const winner: Color = loser === "w" ? "b" : "w";
  const at = now();
  tx(() => finishGame(gameId, winner === "w" ? "1-0" : "0-1", winner, "resign", at));
  return {
    ok: true,
    game: buildState(getGameRow(gameId)!),
    ended: {
      result: winner === "w" ? "1-0" : "0-1",
      winner,
      reason: "resign",
    },
  };
}

const drawKey = (gameId: string, userId: string) => `draw:${gameId}:${userId}`;

function otherPlayer(row: GameRow, actorId: string): string | null {
  if (row.white_id === actorId) return row.black_id;
  if (row.black_id === actorId) return row.white_id;
  return null;
}

export function offerDraw(
  gameId: string,
  actorId: string
): { ok: boolean; error?: string; accepted?: boolean } {
  const row = getGameRow(gameId);
  if (!row) return { ok: false, error: "Game not found." };
  if (row.status !== "playing") return { ok: false, error: "Game is over." };
  const opponent = otherPlayer(row, actorId);
  if (!opponent) return { ok: false, error: "You are not in this game." };
  const db = getDb();
  // If the opponent already offered a draw, this call accepts it.
  const opponentOffer = db
    .prepare("SELECT key FROM rate_limits WHERE key = ?")
    .get(drawKey(gameId, opponent));
  if (opponentOffer) {
    const at = now();
    tx(() => finishGame(gameId, "1/2-1/2", null, "agreement", at));
    db.prepare("DELETE FROM rate_limits WHERE key = ?").run(drawKey(gameId, opponent));
    return { ok: true, accepted: true };
  }
  db.prepare("DELETE FROM rate_limits WHERE key = ?").run(drawKey(gameId, actorId));
  db.prepare(
    "INSERT INTO rate_limits (key, count, window_start) VALUES (?, 1, ?)"
  ).run(drawKey(gameId, actorId), now());
  return { ok: true, accepted: false };
}

export function acceptDraw(gameId: string, actorId: string): MoveResult {
  const row = getGameRow(gameId);
  if (!row) return { ok: false, error: "Game not found." };
  if (row.status !== "playing") return { ok: false, error: "Game is over." };
  const opponent = otherPlayer(row, actorId);
  if (!opponent) return { ok: false, error: "You are not in this game." };
  const db = getDb();
  const opponentOffer = db
    .prepare("SELECT key FROM rate_limits WHERE key = ?")
    .get(drawKey(gameId, opponent));
  if (!opponentOffer) return { ok: false, error: "No draw offer to accept." };
  const at = now();
  tx(() => finishGame(gameId, "1/2-1/2", null, "agreement", at));
  db.prepare("DELETE FROM rate_limits WHERE key = ?").run(drawKey(gameId, opponent));
  db.prepare("DELETE FROM rate_limits WHERE key = ?").run(drawKey(gameId, actorId));
  return {
    ok: true,
    game: buildState(getGameRow(gameId)!),
    ended: { result: "1/2-1/2", winner: null, reason: "agreement" },
  };
}

export function declineDraw(gameId: string, actorId: string): void {
  const db = getDb();
  const row = getGameRow(gameId);
  if (!row) return;
  const opponent = otherPlayer(row, actorId);
  if (opponent) db.prepare("DELETE FROM rate_limits WHERE key = ?").run(drawKey(gameId, opponent));
}

export function drawOfferedByOpponent(gameId: string, actorId: string): boolean {
  const row = getGameRow(gameId);
  if (!row) return false;
  const opponent = otherPlayer(row, actorId);
  if (!opponent) return false;
  return !!getDb()
    .prepare("SELECT key FROM rate_limits WHERE key = ?")
    .get(drawKey(gameId, opponent));
}

export interface TakebackResult {
  ok: boolean;
  error?: string;
  game?: GameState;
}

/** Undo the last full move (both plies) if the requesting side is entitled to it. */
export function requestTakeback(gameId: string, actorId: string): TakebackResult {
  const row = getGameRow(gameId);
  if (!row) return { ok: false, error: "Game not found." };
  if (row.status !== "playing") return { ok: false, error: "Game is over." };
  const isPlayer = row.white_id === actorId || row.black_id === actorId;
  if (!isPlayer) return { ok: false, error: "You are not in this game." };
  const db = getDb();
  const moves = db
    .prepare("SELECT id, ply, fen_after FROM game_moves WHERE game_id = ? ORDER BY ply DESC LIMIT 2")
    .all(gameId) as Array<{ id: number; ply: number; fen_after: string }>;
  if (moves.length === 0) return { ok: false, error: "No moves to take back." };

  const chess = loadChess(row);
  // Take back until it's the requester's turn again (max 2 plies).
  const toRemove: number[] = [];
  for (const m of moves) {
    toRemove.push(m.id);
    chess.undo();
    const turn = chess.turn();
    const requesterIsWhite = row.white_id === actorId;
    if ((requesterIsWhite && turn === "w") || (!requesterIsWhite && turn === "b")) break;
  }
  if (toRemove.length === moves.length && moves.length === 1) {
    // Only opponent's single ply available: only allow if now requester's turn — handled above.
  }
  const fen = chess.fen();
  const plyCount = (
    db
      .prepare("SELECT COUNT(*) AS c FROM game_moves WHERE game_id = ? AND id NOT IN (" + toRemove.join(",") + ")")
      .get(gameId) as { c: number }
  ).c;
  tx(() => {
    for (const id of toRemove) {
      db.prepare("DELETE FROM game_moves WHERE id = ?").run(id);
    }
    db.prepare(
      "UPDATE games SET fen = ?, turn = ?, move_count = ?, last_move_at = ? WHERE id = ?"
    ).run(fen, chess.turn(), plyCount, now(), gameId);
    db.prepare("DELETE FROM rate_limits WHERE key LIKE ?").run(`draw:${gameId}:%`);
  });
  return { ok: true, game: buildState(getGameRow(gameId)!) };
}

/** Daily-chess moves use the same engine through the REST API. */
export function getOpenGamesFor(userId: string): number {
  return (
    getDb()
      .prepare(
        `SELECT COUNT(*) AS c FROM games
         WHERE status = 'playing' AND type = 'daily' AND (white_id = ? OR black_id = ?)`
      )
      .get(userId, userId) as { c: number }
  ).c;
}
