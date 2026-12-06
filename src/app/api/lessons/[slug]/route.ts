import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail } from "@/lib/api";
import { getDb } from "@/lib/db";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
): Promise<NextResponse> {
  const { slug } = await params;
  const user = await requireAuth();
  const db = getDb();
  const lesson = db
    .prepare("SELECT * FROM lessons WHERE slug = ?")
    .get(slug) as Record<string, unknown> | undefined;
  if (!lesson) return fail("Lesson not found.", 404);
  let content: unknown = [];
  try {
    content = JSON.parse(lesson.content as string);
  } catch {
    /* ignore */
  }
  let progress: Record<string, unknown> | null = null;
  if (user) {
    progress =
      (db
        .prepare("SELECT * FROM lesson_progress WHERE user_id = ? AND lesson_id = ?")
        .get(user.id, lesson.id as string) as Record<string, unknown>) ?? null;
  }
  return NextResponse.json({
    ok: true,
    data: {
      lesson: {
        id: lesson.id,
        slug: lesson.slug,
        title: lesson.title,
        level: lesson.level,
        category: lesson.category,
        minutes: lesson.minutes,
        content,
      },
      progress,
    },
  });
}
