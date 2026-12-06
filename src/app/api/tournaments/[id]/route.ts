import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail } from "@/lib/api";
import { getTournament, standings, runTournamentTick } from "@/lib/tournaments/scheduler";
import { getDb } from "@/lib/db";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;
  const user = await requireAuth();
  runTournamentTick(); // keep state fresh on view
  const t = getTournament(id);
  if (!t) return fail("Tournament not found.", 404);
  const db = getDb();
  const players = db
    .prepare(
      `SELECT p.username, p.display_name AS displayName, tp.joined_at AS joinedAt, tp.score
       FROM tournament_players tp JOIN profiles p ON p.user_id = tp.user_id
       WHERE tp.tournament_id = ? AND tp.withdrawn = 0`
    )
    .all(t.id) as Array<Record<string, unknown>>;
  const rounds = db
    .prepare("SELECT round, pairing, created_at AS createdAt FROM tournament_rounds WHERE tournament_id = ? ORDER BY round")
    .all(t.id) as Array<Record<string, unknown>>;
  const chat = db
    .prepare(
      `SELECT tc.body, tc.created_at AS createdAt, p.username
       FROM tournament_chat tc JOIN profiles p ON p.user_id = tc.user_id
       WHERE tc.tournament_id = ? ORDER BY tc.id DESC LIMIT 50`
    )
    .all(t.id) as Array<Record<string, unknown>>;
  const joined = user
    ? Boolean(
        db
          .prepare("SELECT 1 FROM tournament_players WHERE tournament_id = ? AND user_id = ? AND withdrawn = 0")
          .get(t.id, user.id)
      )
    : false;

  return NextResponse.json({
    ok: true,
    data: {
      tournament: { ...t, players: players.length },
      joined,
      players,
      standings: standings(t.id),
      rounds,
      chat: chat.reverse(),
    },
  });
}
