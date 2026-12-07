/** Game creation, history, and views. */
import { Chess } from "chess.js";
import { getDb, newId, now, tx } from "@/lib/db";
import { TIME_CONTROLS, type TimeControl } from "./game";
import { matchOpening } from "@/lib/openings/book";

export interface CreateGameOptions {
  type: "live" | "daily" | "computer" | "casual" | "tournament";
  timeControl: string;
  rated: boolean;
  whiteId: string | null;
  blackId: string | null;
  initialFen?: string;
  tournamentId?: string;
}

export function tcOf(key: string): TimeControl {
  return TIME_CONTROLS[key] ?? TIME_CONTROLS["5+0"];
}

export function createGame(opts: CreateGameOptions): string {
  const db = getDb();
  const tc = tcOf(opts.timeControl);
  const id = newId("g");
  const ts = now();
  const initialFen = opts.initialFen ?? new Chess().fen();
  const rated = opts.rated && opts.type !== "computer" ? 1 : 0;

  let whiteRating: number | null = null;
  let blackRating: number | null = null;
  if (opts.whiteId) {
    whiteRating = (
      db
        .prepare(
          "SELECT rating FROM ratings WHERE user_id = ? AND category = ?"
        )
        .get(opts.whiteId, tc.category) as { rating: number } | undefined
    )?.rating ?? 1200;
  }
  if (opts.blackId) {
    blackRating = (
      db
        .prepare(
          "SELECT rating FROM ratings WHERE user_id = ? AND category = ?"
        )
        .get(opts.blackId, tc.category) as { rating: number } | undefined
    )?.rating ?? 1200;
  }

  // side to move comes from the position (standard start = white)
  let startTurn: "w" | "b" = "w";
  try {
    startTurn = new Chess(initialFen).turn();
  } catch {
    startTurn = "w";
  }

  db.prepare(
    `INSERT INTO games (id, type, time_control, tc_base_ms, tc_inc_ms, rated, status,
      white_id, black_id, white_rating_start, black_rating_start,
      fen, initial_fen, white_clock_ms, black_clock_ms, turn, created_at, started_at, last_move_at,
      tournament_id, chat_enabled)
     VALUES (?, ?, ?, ?, ?, ?, 'playing', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    opts.type,
    tc.key,
    tc.baseMs,
    tc.incMs,
    rated,
    opts.whiteId,
    opts.blackId,
    whiteRating,
    blackRating,
    initialFen,
    initialFen,
    tc.baseMs,
    tc.baseMs,
    startTurn,
    ts,
    ts,
    ts,
    opts.tournamentId ?? null,
    opts.type === "tournament" ? 1 : 1
  );

  if (opts.whiteId) {
    db.prepare(
      "INSERT OR IGNORE INTO game_participants (game_id, user_id, color) VALUES (?, ?, 'w')"
    ).run(id, opts.whiteId);
  }
  if (opts.blackId) {
    db.prepare(
      "INSERT OR IGNORE INTO game_participants (game_id, user_id, color) VALUES (?, ?, 'b')"
    ).run(id, opts.blackId);
  }
  return id;
}

export interface GameListItem {
  id: string;
  type: string;
  timeControl: string;
  result: string | null;
  winner: string | null;
  endReason: string | null;
  createdAt: number;
  endedAt: number | null;
  white: { username: string; rating: number | null; change: number | null };
  black: { username: string; rating: number | null; change: number | null };
  opening: string | null;
  rated: boolean;
  pgn: string;
  moveCount: number;
}

function username(uid: string | null): string {
  if (!uid) return "Computer";
  const r = getDb()
    .prepare("SELECT username FROM profiles WHERE user_id = ?")
    .get(uid) as { username: string } | undefined;
  return r?.username ?? "Unknown";
}

export function listGamesForUser(
  userId: string,
  opts: { limit?: number; type?: string; opponent?: string } = {}
): GameListItem[] {
  const db = getDb();
  const limit = opts.limit ?? 30;
  let sql = `
    SELECT g.*, 
      wp.username AS whiteName, bp.username AS blackName
    FROM games g
    LEFT JOIN profiles wp ON wp.user_id = g.white_id
    LEFT JOIN profiles bp ON bp.user_id = g.black_id
    WHERE (g.white_id = ? OR g.black_id = ?) AND g.status != 'queued'`;
  const params: unknown[] = [userId, userId];
  if (opts.type) {
    sql += " AND g.type = ?";
    params.push(opts.type);
  }
  if (opts.opponent) {
    sql += " AND (g.white_id = ? OR g.black_id = ?)";
    params.push(opts.opponent, opts.opponent);
  }
  sql += " ORDER BY g.created_at DESC LIMIT ?";
  params.push(limit);
  const rows = db.prepare(sql).all(...(params as never[])) as Array<Record<string, unknown>>;
  return rows.map(mapGameRow);
}

function mapGameRow(g: Record<string, unknown>): GameListItem {
  const whiteId = g.white_id as string | null;
  const blackId = g.black_id as string | null;
  return {
    id: g.id as string,
    type: g.type as string,
    timeControl: g.time_control as string,
    result: (g.result as string | null) ?? null,
    winner: (g.winner as string | null) ?? null,
    endReason: (g.end_reason as string | null) ?? null,
    createdAt: g.created_at as number,
    endedAt: (g.ended_at as number | null) ?? null,
    white: {
      username: whiteId ? ((g.whiteName as string) ?? "Unknown") : "Stockfish",
      rating: (g.white_rating_start as number | null) ?? null,
      change: (g.white_rating_change as number | null) ?? null,
    },
    black: {
      username: blackId ? ((g.blackName as string) ?? "Unknown") : "Stockfish",
      rating: (g.black_rating_start as number | null) ?? null,
      change: (g.black_rating_change as number | null) ?? null,
    },
    opening: (g.opening as string | null) ?? null,
    rated: Boolean(g.rated),
    pgn: (g.pgn as string) ?? "",
    moveCount: (g.move_count as number) ?? 0,
  };
}

export function getGameView(gameId: string): (GameListItem & { raw: Record<string, unknown> }) | null {
  const g = getDb()
    .prepare(
      `SELECT g.*, wp.username AS whiteName, bp.username AS blackName
       FROM games g
       LEFT JOIN profiles wp ON wp.user_id = g.white_id
       LEFT JOIN profiles bp ON bp.user_id = g.black_id
       WHERE g.id = ?`
    )
    .get(gameId) as Record<string, unknown> | undefined;
  if (!g) return null;
  return { ...mapGameRow(g), raw: g };
}

export interface MoveLine {
  san: string;
  from: string;
  to: string;
  promotion?: string;
  fen: string;
}

export function gameMoves(gameId: string): MoveLine[] {
  const rows = getDb()
    .prepare(
      "SELECT san, from_sq, to_sq, promotion, fen_after FROM game_moves WHERE game_id = ? ORDER BY ply"
    )
    .all(gameId) as Array<{
    san: string;
    from_sq: string;
    to_sq: string;
    promotion: string | null;
    fen_after: string;
  }>;
  return rows.map((r) => ({
    san: r.san,
    from: r.from_sq,
    to: r.to_sq,
    promotion: r.promotion ?? undefined,
    fen: r.fen_after,
  }));
}

/** Identify opening (ECO) from the move list using the opening book. */
export function identifyOpening(sans: string[]): { name: string | null; eco: string | null } {
  return matchOpening(sans);
}

export function recordMove(
  gameId: string,
  fen: string,
  turn: "w" | "b"
): void {
  getDb().prepare("UPDATE games SET fen = ?, turn = ? WHERE id = ?").run(fen, turn, gameId);
}

export function markGameStarted(gameId: string): void {
  getDb()
    .prepare("UPDATE games SET started_at = COALESCE(started_at, ?) WHERE id = ?")
    .run(now(), gameId);
}

export function abandonStaleGames(maxIdleMs: number): number {
  const cutoff = now() - maxIdleMs;
  const db = getDb();
  const stale = db
    .prepare(
      `SELECT id, white_id, black_id, turn FROM games
       WHERE status = 'playing' AND type = 'live' AND COALESCE(last_move_at, created_at) < ?`
    )
    .all(cutoff) as Array<{ id: string; white_id: string | null; black_id: string | null; turn: string }>;
  let count = 0;
  for (const g of stale) {
    tx(() => {
      db.prepare(
        `UPDATE games SET status = 'abandoned', result = '*', end_reason = 'abandon', ended_at = ? WHERE id = ?`
      ).run(now(), g.id);
      // The player who failed to move (current turn) forfeits.
      const loser = g.turn === "w" ? g.white_id : g.black_id;
      if (loser) {
        const winner = g.turn === "w" ? g.black_id : g.white_id;
        db.prepare(
          `UPDATE games SET status = 'finished', result = ?, winner = ?, end_reason = 'abandon' WHERE id = ?`
        ).run(g.turn === "w" ? "0-1" : "1-0", winner ? (g.turn === "w" ? "b" : "w") : null, g.id);
      }
      count++;
    });
  }
  return count;
}

export function spectatorView(gameId: string) {
  const view = getGameView(gameId);
  if (!view) return null;
  return {
    ...view,
    moves: gameMoves(gameId),
  };
}
