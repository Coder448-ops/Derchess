import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

/** Daily puzzle — deterministic pick by date, shared by all users. */
export async function GET(): Promise<NextResponse> {
  const day = new Date().toISOString().slice(0, 10);
  const db = getDb();
  const all = db.prepare("SELECT id, fen, theme, themes, difficulty, rating FROM puzzles").all() as Array<
    Record<string, unknown>
  >;
  if (all.length === 0) {
    return NextResponse.json({ ok: true, data: { puzzle: null } });
  }
  // stable hash of the date
  let h = 0;
  for (let i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) >>> 0;
  const pick = all[h % all.length];
  return NextResponse.json({
    ok: true,
    data: {
      puzzle: {
        id: pick.id,
        fen: pick.fen,
        theme: pick.theme,
        themes: JSON.parse((pick.themes as string) ?? "[]"),
        difficulty: pick.difficulty,
        rating: pick.rating,
        date: day,
      },
    },
  });
}
