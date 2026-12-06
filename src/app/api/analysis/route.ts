import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail } from "@/lib/api";
import { getDb, now } from "@/lib/db";
import { getGameRow } from "@/lib/chess/game";

/** Save / load game analysis (engine output computed client-side). */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  const url = new URL(req.url);
  const gameId = url.searchParams.get("gameId");
  if (!gameId) return fail("gameId required.");
  const row = getDb()
    .prepare("SELECT analysis, created_at FROM game_analysis WHERE game_id = ? AND user_id = ?")
    .get(gameId, user.id) as { analysis: string; created_at: number } | undefined;
  if (!row) return NextResponse.json({ ok: true, data: { analysis: null } });
  return NextResponse.json({
    ok: true,
    data: { analysis: JSON.parse(row.analysis), savedAt: row.created_at },
  });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  let body: { gameId?: string; analysis?: unknown };
  try {
    body = await req.json();
  } catch {
    return fail("Invalid request body.");
  }
  if (!body.gameId || !body.analysis) return fail("gameId and analysis required.");
  const game = getGameRow(body.gameId);
  if (!game) return fail("Game not found.", 404);
  const isPlayer = game.white_id === user.id || game.black_id === user.id;
  if (!isPlayer) return fail("You can only save analysis of your own games.", 403);
  const payload = JSON.stringify(body.analysis);
  if (payload.length > 500_000) return fail("Analysis too large.", 413);
  const db = getDb();
  db.prepare(
    `INSERT INTO game_analysis (game_id, user_id, analysis, created_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(game_id, user_id) DO UPDATE SET analysis = excluded.analysis, created_at = excluded.created_at`
  ).run(body.gameId, user.id, payload, now());
  const { checkAchievements } = await import("@/lib/achievements");
  const unlocked = checkAchievements(user.id);
  return NextResponse.json({ ok: true, data: { saved: true, unlocked } });
}
