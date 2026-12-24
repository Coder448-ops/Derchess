import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail, rateLimit } from "@/lib/api";
import { getDb, now, tx } from "@/lib/db";
import { glicko2Update } from "@/lib/rating/glicko2";
import { checkAchievements } from "@/lib/achievements";

/**
 * Submit a puzzle attempt. The server validates the played moves against the
 * stored solution (authoritative) and updates the user's puzzle rating.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  if (!rateLimit(`puzzle:${user.id}`, 60, 60_000)) return fail("Slow down.", 429);

  let body: { puzzleId?: string; moves?: string[]; hintsUsed?: number; solved?: boolean };
  try {
    body = await req.json();
  } catch {
    return fail("Invalid request body.");
  }
  if (!body.puzzleId) return fail("puzzleId required.");

  const db = getDb();
  const puzzle = db.prepare("SELECT * FROM puzzles WHERE id = ?").get(body.puzzleId) as
    | Record<string, unknown>
    | undefined;
  if (!puzzle) return fail("Puzzle not found.", 404);

  // Reconstruct solution structure
  let main: string[] = [];
  let alts: Array<{ first: string; rest: string[] }> = [];
  try {
    const parsed = JSON.parse(puzzle.solution as string);
    if (Array.isArray(parsed)) main = parsed;
    else {
      main = parsed.main ?? [];
      alts = parsed.alts ?? [];
    }
  } catch {
    /* ignore */
  }
  if (!alts.length) {
    try {
      alts = JSON.parse((puzzle.alternatives as string) ?? "[]");
    } catch {
      /* ignore */
    }
  }

  const moves = Array.isArray(body.moves) ? body.moves.filter((m) => typeof m === "string") : [];
  const hintsUsed = Math.max(0, Math.min(3, Number(body.hintsUsed) || 0));

  // Validate against every accepted line (prefix = still going, full = solved).
  let status: "wrong" | "incomplete" | "solved" = "wrong";
  let matchedLine: string[] = [];
  if (moves.length > 0) {
    const accepted = [{ first: main[0], rest: main.slice(1) }, ...alts].filter((a) => a.first);
    for (const a of accepted) {
      const expected = [a.first, ...a.rest];
      if (moves.length <= expected.length && moves.every((m, i) => m === expected[i])) {
        matchedLine = expected;
        status = moves.length === expected.length ? "solved" : "incomplete";
        break;
      }
    }
  }
  const solved = status === "solved";
  void body.solved;

  const before = (
    db
      .prepare("SELECT rating, rd, volatility FROM ratings WHERE user_id = ? AND category = 'puzzle'")
      .get(user.id) as { rating: number; rd: number; volatility: number } | undefined
  ) ?? { rating: 1200, rd: 350, volatility: 0.06 };

  const opponent = {
    rating: puzzle.rating as number,
    rd: (puzzle.rating_rd as number) || 100,
    volatility: 0.06,
  };
  const after = glicko2Update(before, [{ score: solved ? 1 : 0, opponent }]);

  if (status === "incomplete") {
    return NextResponse.json({
      ok: true,
      data: {
        status,
        solved: false,
        line: matchedLine,
        rating: Math.round(before.rating),
        delta: 0,
        streak: (
          db.prepare("SELECT current_streak FROM puzzle_streaks WHERE user_id = ?").get(user.id) as
            | { current_streak: number }
            | undefined
        )?.current_streak ?? 0,
        unlocked: [],
      },
    });
  }

  tx(() => {
    db.prepare(
      `INSERT INTO puzzle_attempts (user_id, puzzle_id, solved, hints_used, attempts, rating_before, rating_after, created_at)
       VALUES (?, ?, ?, ?, 1, ?, ?, ?)`
    ).run(user.id, puzzle.id as string, solved ? 1 : 0, hintsUsed, before.rating, after.rating, now());

    db.prepare(
      `UPDATE ratings SET rating = ?, rd = ?, volatility = ?, updated_at = ?,
        games_played = games_played + 1,
        wins = wins + ?, losses = losses + ?,
        peak_rating = MAX(peak_rating, ?)
       WHERE user_id = ? AND category = 'puzzle'`
    ).run(
      after.rating,
      after.rd,
      after.volatility,
      now(),
      solved ? 1 : 0,
      solved ? 0 : 1,
      Math.round(after.rating),
      user.id
    );

    db.prepare(
      "UPDATE puzzles SET plays = plays + 1, solves = solves + ? WHERE id = ?"
    ).run(solved ? 1 : 0, puzzle.id as string);

    if (solved) {
      db.prepare(
        `INSERT INTO puzzle_streaks (user_id, current_streak, best_streak, last_solved_at)
         VALUES (?, 1, 1, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           current_streak = current_streak + 1,
           best_streak = MAX(best_streak, current_streak + 1),
           last_solved_at = excluded.last_solved_at`
      ).run(user.id, now());
    } else {
      db.prepare(
        "INSERT INTO puzzle_streaks (user_id, current_streak, best_streak) VALUES (?, 0, 0) ON CONFLICT(user_id) DO UPDATE SET current_streak = 0"
      ).run(user.id);
    }
  });

  const streak = db
    .prepare("SELECT current_streak, best_streak FROM puzzle_streaks WHERE user_id = ?")
    .get(user.id) as { current_streak: number; best_streak: number } | undefined;
  const unlocked = checkAchievements(user.id);

  return NextResponse.json({
    ok: true,
    data: {
      status,
      solved,
      // on failure reveal the solution so the player can learn from it
      line: solved ? matchedLine : matchedLine.length ? matchedLine : main,
      rating: Math.round(after.rating),
      delta: Math.round((after.rating - before.rating) * 10) / 10,
      streak: streak?.current_streak ?? 0,
      bestStreak: streak?.best_streak ?? 0,
      explanation: puzzle.explanation,
      mainLine: main,
      unlocked,
    },
  });
}
