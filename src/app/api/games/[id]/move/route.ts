import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail } from "@/lib/api";
import { applyMove, getGameRow, clocksAt } from "@/lib/chess/game";
import { applyGameRatings } from "@/lib/rating/apply";
import { checkAchievements } from "@/lib/achievements";
import { identifyOpening, gameMoves } from "@/lib/chess/service";
import { getDb } from "@/lib/db";

/**
 * Daily / correspondence moves (also used for casual games not on WS).
 * Server-authoritative: validates actor, turn, legality, and clocks.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  const row = getGameRow(id);
  if (!row) return fail("Game not found.", 404);
  if (row.status !== "playing") return fail("Game is over.");
  if (row.type !== "daily" && row.type !== "casual") {
    return fail("This game is played in real time.");
  }

  let body: { from?: string; to?: string; promotion?: string };
  try {
    body = await req.json();
  } catch {
    return fail("Invalid request body.");
  }
  if (!body.from || !body.to) return fail("from and to are required.");

  const res = applyMove(id, {
    from: body.from,
    to: body.to,
    promotion: body.promotion,
    actorId: user.id,
  });
  if (!res.ok) return fail(res.error ?? "Move rejected.", 400);

  // opening identification on first moves
  const moves = gameMoves(id);
  if (moves.length >= 3) {
    const opening = identifyOpening(moves.map((m) => m.san));
    if (opening.name) {
      getDb()
        .prepare("UPDATE games SET opening = ?, opening_eco = ? WHERE id = ?")
        .run(opening.name, opening.eco, id);
    }
  }

  let ended = null;
  if (res.ended) {
    const changes = applyGameRatings({
      gameId: id,
      timeControl: row.time_control,
      rated: Boolean(row.rated),
      whiteId: row.white_id,
      blackId: row.black_id,
      result: res.ended.result,
    });
    for (const uid of [row.white_id, row.black_id]) if (uid) checkAchievements(uid);
    ended = { ...res.ended, ratingChanges: changes };
  }

  const row2 = getGameRow(id)!;
  return NextResponse.json({
    ok: true,
    data: {
      fen: res.game!.fen,
      turn: res.game!.turn,
      moveCount: res.game!.moveCount,
      clocks: clocksAt(row2),
      last: res.game!.history[res.game!.history.length - 1],
      ended,
    },
  });
}
