import { NextResponse } from "next/server";
import { requireAuth, fail } from "@/lib/api";
import { getDb } from "@/lib/db";

export async function GET(): Promise<NextResponse> {
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  const db = getDb();
  const totals = db
    .prepare(
      `SELECT COUNT(*) AS attempts,
        SUM(CASE WHEN solved = 1 THEN 1 ELSE 0 END) AS solved
       FROM puzzle_attempts WHERE user_id = ?`
    )
    .get(user.id) as { attempts: number; solved: number | null };
  const streak = db
    .prepare("SELECT current_streak, best_streak FROM puzzle_streaks WHERE user_id = ?")
    .get(user.id) as { current_streak: number; best_streak: number } | undefined;
  const rating = db
    .prepare("SELECT rating, peak_rating, wins, losses FROM ratings WHERE user_id = ? AND category = 'puzzle'")
    .get(user.id) as Record<string, unknown> | undefined;
  const byTheme = db
    .prepare(
      `SELECT p.theme, COUNT(*) AS attempts, SUM(a.solved) AS solved
       FROM puzzle_attempts a JOIN puzzles p ON p.id = a.puzzle_id
       WHERE a.user_id = ? GROUP BY p.theme ORDER BY attempts DESC LIMIT 12`
    )
    .all(user.id) as Array<{ theme: string; attempts: number; solved: number }>;

  return NextResponse.json({
    ok: true,
    data: {
      attempts: totals.attempts ?? 0,
      solved: totals.solved ?? 0,
      accuracy: totals.attempts ? Math.round(((totals.solved ?? 0) / totals.attempts) * 100) : 0,
      streak: streak?.current_streak ?? 0,
      bestStreak: streak?.best_streak ?? 0,
      rating: rating?.rating ?? 1200,
      peak: rating?.peak_rating ?? 1200,
      byTheme,
    },
  });
}
