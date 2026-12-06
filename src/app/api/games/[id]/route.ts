import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail } from "@/lib/api";
import { getGameView, gameMoves } from "@/lib/chess/service";
import { buildState, getGameRow, clocksAt, drawOfferedByOpponent } from "@/lib/chess/game";
import { getDb } from "@/lib/db";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;
  const user = await requireAuth();
  const view = getGameView(id);
  if (!view) return fail("Game not found.", 404);
  const row = getGameRow(id)!;
  const isPlayer = user && (row.white_id === user.id || row.black_id === user.id);
  const moves = gameMoves(id);
  const state = buildState(row);
  const clocks = clocksAt(row);
  const db = getDb();
  const participants = db
    .prepare(
      `SELECT p.username, gp.color FROM game_participants gp
       JOIN profiles p ON p.user_id = gp.user_id WHERE gp.game_id = ?`
    )
    .all(id) as Array<{ username: string; color: string }>;

  return NextResponse.json({
    ok: true,
    data: {
      initialFen: row.initial_fen,
      game: view,
      moves,
      fen: state.fen,
      turn: state.turn,
      clocks,
      participants,
      youPlay: isPlayer ? (row.white_id === user!.id ? "w" : "b") : null,
      drawOffered: isPlayer ? drawOfferedByOpponent(id, user!.id) : false,
      ratingStarts: { white: row.white_rating_start, black: row.black_rating_start },
    },
  });
}
