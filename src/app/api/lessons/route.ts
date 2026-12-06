import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail } from "@/lib/api";
import { getDb, now } from "@/lib/db";
import { LESSONS } from "@/lib/learn/content";

export async function GET(): Promise<NextResponse> {
  const user = await requireAuth();
  const db = getDb();
  const progressCols = user
    ? "lp.completed, lp.step_index AS stepIndex, lp.updated_at AS updatedAt"
    : "NULL AS completed, NULL AS stepIndex, NULL AS updatedAt";
  const rows = db
    .prepare(
      `SELECT l.id, l.slug, l.title, l.level, l.category, l.minutes, l.order_index,
        ${progressCols}
       FROM lessons l
       ${user ? "LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.user_id = ?" : ""}
       ORDER BY l.level, l.order_index`
    )
    .all(...(user ? [user.id] : [])) as Array<Record<string, unknown>>;
  return NextResponse.json({ ok: true, data: { lessons: rows } });
}

/** Save progress (step index / completion). */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  let body: { slug?: string; stepIndex?: number; completed?: boolean; exercisesOk?: number; exercisesTotal?: number };
  try {
    body = await req.json();
  } catch {
    return fail("Invalid request body.");
  }
  if (!body.slug) return fail("slug required.");
  const db = getDb();
  const lesson = db.prepare("SELECT id FROM lessons WHERE slug = ?").get(body.slug) as
    | { id: string }
    | undefined;
  if (!lesson) return fail("Lesson not found.", 404);

  const stepIndex = Math.max(0, Number(body.stepIndex) || 0);
  const completed = body.completed ? 1 : 0;
  db.prepare(
    `INSERT INTO lesson_progress (user_id, lesson_id, step_index, completed, exercises_ok, exercises_total, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, lesson_id) DO UPDATE SET
       step_index = MAX(lesson_progress.step_index, excluded.step_index),
       completed = MAX(lesson_progress.completed, excluded.completed),
       exercises_ok = excluded.exercises_ok,
       exercises_total = excluded.exercises_total,
       updated_at = excluded.updated_at`
  ).run(
    user.id,
    lesson.id,
    stepIndex,
    completed,
    Number(body.exercisesOk) || 0,
    Number(body.exercisesTotal) || 0,
    now()
  );
  void LESSONS;
  const { checkAchievements } = await import("@/lib/achievements");
  const unlocked = checkAchievements(user.id);
  return NextResponse.json({ ok: true, data: { saved: true, unlocked } });
}
