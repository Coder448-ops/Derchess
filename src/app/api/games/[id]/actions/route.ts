import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail } from "@/lib/api";
import { getGameRow, resignGame, offerDraw, acceptDraw } from "@/lib/chess/game";
import { applyGameRatings } from "@/lib/rating/apply";
import { checkAchievements } from "@/lib/achievements";

/** Resign / draw offer+accept for daily & casual games (non-WS). */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  const row = getGameRow(id);
  if (!row) return fail("Game not found.", 404);

  let body: { action?: string };
  try {
    body = await req.json();
  } catch {
    return fail("Invalid request body.");
  }

  const finishIfOver = (ended: { result: string; winner: "w" | "b" | null; reason: string } | undefined) => {
    if (!ended) return null;
    const changes = applyGameRatings({
      gameId: id,
      timeControl: row.time_control,
      rated: Boolean(row.rated) && row.type !== "computer",
      whiteId: row.white_id,
      blackId: row.black_id,
      result: ended.result,
    });
    for (const uid of [row.white_id, row.black_id]) if (uid) checkAchievements(uid);
    return { ...ended, ratingChanges: changes };
  };

  if (body.action === "resign") {
    const res = resignGame(id, user.id);
    if (!res.ok) return fail(res.error!, 400);
    return NextResponse.json({ ok: true, data: { ended: finishIfOver(res.ended) } });
  }
  if (body.action === "draw") {
    const res = offerDraw(id, user.id);
    if (!res.ok) return fail(res.error!, 400);
    if (res.accepted) {
      return NextResponse.json({
        ok: true,
        data: { accepted: true, ended: finishIfOver({ result: "1/2-1/2", winner: null, reason: "agreement" }) },
      });
    }
    return NextResponse.json({ ok: true, data: { accepted: false, offered: true } });
  }
  if (body.action === "acceptDraw") {
    const res = acceptDraw(id, user.id);
    if (!res.ok) return fail(res.error!, 400);
    return NextResponse.json({ ok: true, data: { ended: finishIfOver(res.ended) } });
  }
  return fail("Unknown action.");
}
