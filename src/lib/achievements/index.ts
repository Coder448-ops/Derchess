/** Achievement unlocking driven by real database events. */
import { getDb, now } from "@/lib/db";

interface AchievementDef {
  id: string;
  requirement: string;
}

function unlock(userId: string, achievementId: string): boolean {
  const db = getDb();
  try {
    db.prepare(
      "INSERT INTO user_achievements (user_id, achievement_id, unlocked_at, progress) VALUES (?, ?, ?, 1)"
    ).run(userId, achievementId, now());
    return true;
  } catch {
    return false; // already unlocked
  }
}

function scalar(sql: string, ...params: unknown[]): number {
  const r = getDb().prepare(sql).get(...(params as never[])) as { c: number } | undefined;
  return r?.c ?? 0;
}

function bestWinStreak(userId: string): number {
  const games = getDb()
    .prepare(
      `SELECT winner, white_id, black_id FROM games
       WHERE status = 'finished' AND (white_id = ? OR black_id = ?)
       ORDER BY COALESCE(ended_at, created_at) ASC`
    )
    .all(userId, userId) as Array<{ winner: string | null; white_id: string; black_id: string }>;
  let best = 0;
  let cur = 0;
  for (const g of games) {
    const won =
      (g.winner === "w" && g.white_id === userId) || (g.winner === "b" && g.black_id === userId);
    if (won) {
      cur++;
      best = Math.max(best, cur);
    } else if (g.winner !== null) {
      cur = 0;
    }
  }
  return best;
}

function maxRating(userId: string): number {
  return (
    getDb()
      .prepare("SELECT COALESCE(MAX(peak_rating), 0) AS c FROM ratings WHERE user_id = ?")
      .get(userId) as { c: number }
  ).c;
}

/**
 * Evaluate all achievement requirements for a user and unlock any newly met.
 * Returns list of newly unlocked achievement ids.
 */
export function checkAchievements(userId: string): string[] {
  const db = getDb();
  const defs = db
    .prepare("SELECT id, requirement FROM achievements")
    .all() as unknown as AchievementDef[];
  const owned = new Set(
    (
      db
        .prepare("SELECT achievement_id FROM user_achievements WHERE user_id = ?")
        .all(userId) as Array<{ achievement_id: string }>
    ).map((r) => r.achievement_id)
  );

  const stats: Record<string, number> = {
    games: scalar(
      "SELECT COUNT(*) AS c FROM games WHERE status = 'finished' AND (white_id = ? OR black_id = ?)",
      userId,
      userId
    ),
    wins: scalar(
      `SELECT COUNT(*) AS c FROM games WHERE status='finished' AND (
         (winner='w' AND white_id=?) OR (winner='b' AND black_id=?))`,
      userId,
      userId
    ),
    checkmate_wins: scalar(
      `SELECT COUNT(*) AS c FROM games WHERE status='finished' AND end_reason='checkmate' AND (
         (winner='w' AND white_id=?) OR (winner='b' AND black_id=?))`,
      userId,
      userId
    ),
    win_streak: bestWinStreak(userId),
    puzzles_solved: scalar(
      "SELECT COUNT(*) AS c FROM puzzle_attempts WHERE user_id = ? AND solved = 1",
      userId
    ),
    puzzle_streak: scalar(
      "SELECT current_streak AS c FROM puzzle_streaks WHERE user_id = ?",
      userId
    ),
    lessons_completed: scalar(
      "SELECT COUNT(*) AS c FROM lesson_progress WHERE user_id = ? AND completed = 1",
      userId
    ),
    tournaments_played: scalar(
      "SELECT COUNT(*) AS c FROM tournament_players WHERE user_id = ?",
      userId
    ),
    tournaments_won: scalar(
      `SELECT COUNT(*) AS c FROM tournament_players tp
       JOIN tournaments t ON t.id = tp.tournament_id
       WHERE tp.user_id = ? AND t.status = 'finished' AND tp.score = (
         SELECT MAX(score) FROM tournament_players WHERE tournament_id = t.id)`,
      userId
    ),
    daily_wins: scalar(
      `SELECT COUNT(*) AS c FROM games WHERE status='finished' AND type='daily' AND (
         (winner='w' AND white_id=?) OR (winner='b' AND black_id=?))`,
      userId,
      userId
    ),
    analyses: scalar("SELECT COUNT(*) AS c FROM game_analysis WHERE user_id = ?", userId),
    friends: scalar("SELECT COUNT(*) AS c FROM friendships WHERE user_id = ?", userId),
    openings_studied: scalar(
      "SELECT COUNT(*) AS c FROM audit_log WHERE user_id = ? AND action = 'opening_study'",
      userId
    ),
  };
  stats.rating = Math.round(maxRating(userId));

  const unlocked: string[] = [];
  for (const def of defs) {
    if (owned.has(def.id)) continue;
    const [kind, valStr] = def.requirement.split(":");
    const target = parseInt(valStr, 10);
    const have = stats[kind];
    if (typeof have === "number" && have >= target) {
      if (unlock(userId, def.id)) unlocked.push(def.id);
    }
  }
  return unlocked;
}

export function userAchievements(userId: string): Array<{
  id: string;
  name: string;
  description: string;
  icon: string;
  tier: string;
  unlockedAt: number;
}> {
  return getDb()
    .prepare(
      `SELECT a.id, a.name, a.description, a.icon, a.tier, ua.unlocked_at AS unlockedAt
       FROM user_achievements ua JOIN achievements a ON a.id = ua.achievement_id
       WHERE ua.user_id = ? ORDER BY ua.unlocked_at DESC`
    )
    .all(userId) as never;
}

export function allAchievements(userId: string): Array<Record<string, unknown>> {
  return getDb()
    .prepare(
      `SELECT a.*, ua.unlocked_at AS unlockedAt, ua.progress
       FROM achievements a
       LEFT JOIN user_achievements ua ON ua.achievement_id = a.id AND ua.user_id = ?
       ORDER BY a.tier, a.id`
    )
    .all(userId) as never;
}
