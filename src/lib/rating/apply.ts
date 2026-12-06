/** Server-side rating application after game completion (idempotent). */
import { getDb, now, tx } from "@/lib/db";
import {
  categoryForTimeControl,
  glicko2Update,
  type PlayerRating,
  type RatingCategory,
} from "./glicko2";

export interface GameResultInput {
  gameId: string;
  timeControl: string;
  rated: boolean;
  whiteId: string | null;
  blackId: string | null;
  /** "1-0" | "0-1" | "1/2-1/2" */
  result: string;
}

function readRating(userId: string, category: RatingCategory): PlayerRating {
  const db = getDb();
  const r = db
    .prepare(
      "SELECT rating, rd, volatility FROM ratings WHERE user_id = ? AND category = ?"
    )
    .get(userId, category) as
    | { rating: number; rd: number; volatility: number }
    | undefined;
  if (r) return { rating: r.rating, rd: r.rd, volatility: r.volatility };
  db.prepare(
    `INSERT INTO ratings (user_id, category, rating, rd, volatility, updated_at)
     VALUES (?, ?, 1200, 350, 0.06, ?)`
  ).run(userId, category, now());
  return { rating: 1200, rd: 350, volatility: 0.06 };
}

/**
 * Apply a finished game's rating changes. Idempotent per game (guarded by
 * games.rated_at). Returns rating changes for both players.
 */
export function applyGameRatings(
  input: GameResultInput
): { whiteChange: number | null; blackChange: number | null } {
  const db = getDb();
  if (!input.rated || !input.whiteId || !input.blackId) {
    return { whiteChange: null, blackChange: null };
  }
  const row = db
    .prepare("SELECT rated_at FROM games WHERE id = ?")
    .get(input.gameId) as { rated_at: number | null } | undefined;
  if (!row) return { whiteChange: null, blackChange: null };
  if (row.rated_at != null) return { whiteChange: null, blackChange: null }; // already rated

  const category = categoryForTimeControl(input.timeControl);
  const whiteScore = input.result === "1-0" ? 1 : input.result === "0-1" ? 0 : 0.5;
  const blackScore = 1 - whiteScore;

  const whiteOld = readRating(input.whiteId, category);
  const blackOld = readRating(input.blackId, category);
  const whiteNew = glicko2Update(whiteOld, [{ score: whiteScore, opponent: blackOld }]);
  const blackNew = glicko2Update(blackOld, [{ score: blackScore, opponent: whiteOld }]);

  const ts = now();
  const changed = tx(() => {
    const already = db
      .prepare("SELECT rated_at FROM games WHERE id = ?")
      .get(input.gameId) as { rated_at: number | null };
    if (already.rated_at != null) return false;
    db.prepare("UPDATE games SET rated_at = ?, white_rating_change = ?, black_rating_change = ? WHERE id = ?").run(
      ts,
      Math.round((whiteNew.rating - whiteOld.rating) * 10) / 10,
      Math.round((blackNew.rating - blackOld.rating) * 10) / 10,
      input.gameId
    );
    // ratings rows
    for (const [uid, oldR, newR, score] of [
      [input.whiteId, whiteOld, whiteNew, whiteScore],
      [input.blackId, blackOld, blackNew, blackScore],
    ] as const) {
      db.prepare(
        `UPDATE ratings SET rating = ?, rd = ?, volatility = ?, updated_at = ?,
          games_played = games_played + 1,
          wins = wins + ?, draws = draws + ?, losses = losses + ?,
          peak_rating = MAX(peak_rating, ?)
         WHERE user_id = ? AND category = ?`
      ).run(
        newR.rating,
        newR.rd,
        newR.volatility,
        ts,
        score === 1 ? 1 : 0,
        score === 0.5 ? 1 : 0,
        score === 0 ? 1 : 0,
        Math.round(newR.rating),
        uid,
        category
      );
      db.prepare(
        `INSERT INTO rating_history (user_id, category, old_rating, new_rating, delta, game_id, reason, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'game', ?)`
      ).run(
        uid,
        category,
        oldR.rating,
        newR.rating,
        Math.round((newR.rating - oldR.rating) * 10) / 10,
        input.gameId,
        ts
      );
    }
    return true;
  });

  if (!changed) return { whiteChange: null, blackChange: null };
  return {
    whiteChange: Math.round((whiteNew.rating - whiteOld.rating) * 10) / 10,
    blackChange: Math.round((blackNew.rating - blackOld.rating) * 10) / 10,
  };
}

export function getRatings(
  userId: string
): Record<string, { rating: number; rd: number; games: number; peak: number; w: number; d: number; l: number }> {
  const rows = getDb()
    .prepare(
      "SELECT category, rating, rd, games_played, peak_rating, wins, draws, losses FROM ratings WHERE user_id = ?"
    )
    .all(userId) as Array<Record<string, unknown>>;
  const out: Record<string, { rating: number; rd: number; games: number; peak: number; w: number; d: number; l: number }> = {};
  for (const r of rows) {
    out[r.category as string] = {
      rating: r.rating as number,
      rd: r.rd as number,
      games: r.games_played as number,
      peak: r.peak_rating as number,
      w: r.wins as number,
      d: r.draws as number,
      l: r.losses as number,
    };
  }
  return out;
}

export function getLeaderboard(
  category: string,
  limit = 50
): Array<{ username: string; rating: number; games: number; country: string | null; title: string | null }> {
  return getDb()
    .prepare(
      `SELECT p.username, p.country, p.title, r.rating, r.games_played AS games
       FROM ratings r JOIN profiles p ON p.user_id = r.user_id
       WHERE r.category = ? AND r.games_played >= 5
       ORDER BY r.rating DESC LIMIT ?`
    )
    .all(category, limit) as never;
}
