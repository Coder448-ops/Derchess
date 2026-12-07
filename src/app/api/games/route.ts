import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail } from "@/lib/api";
import { listGamesForUser, createGame, getGameView } from "@/lib/chess/service";
import { getDb } from "@/lib/db";
import { TIME_CONTROLS } from "@/lib/chess/game";

export async function GET(req: NextRequest): Promise<NextResponse> {
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  const url = new URL(req.url);
  const limit = Math.min(50, parseInt(url.searchParams.get("limit") ?? "30", 10) || 30);
  const type = url.searchParams.get("type") ?? undefined;
  const opponent = url.searchParams.get("opponent") ?? undefined;
  // profile pages request another player's games by username
  let owner = user.id;
  const username = url.searchParams.get("username");
  if (username && username.toLowerCase() !== user.username.toLowerCase()) {
    const row = getDb()
      .prepare("SELECT user_id FROM profiles WHERE lower(username) = lower(?)")
      .get(username) as { user_id: string } | undefined;
    if (!row) return fail("Player not found.", 404);
    owner = row.user_id;
  }
  const games = listGamesForUser(owner, { limit, type, opponent });
  return NextResponse.json({ ok: true, data: { games } });
}

/** Create a challenge: daily or custom casual live game. */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  let body: {
    type?: string;
    timeControl?: string;
    rated?: boolean;
    opponent?: string;
  };
  try {
    body = await req.json();
  } catch {
    return fail("Invalid request body.");
  }
  const type = body.type === "daily" ? "daily" : body.type === "casual" ? "casual" : "daily";
  const timeControl = body.timeControl === "daily" || !body.timeControl ? "daily" : body.timeControl;
  if (!TIME_CONTROLS[timeControl]) return fail("Unknown time control.");
  if (type === "daily" && timeControl !== "daily") return fail("Daily games use the daily clock.");

  let opponentId: string | null = null;
  if (body.opponent) {
    const db = getDb();
    const row = db
      .prepare("SELECT user_id FROM profiles WHERE lower(username) = lower(?)")
      .get(body.opponent) as { user_id: string } | undefined;
    if (!row) return fail("Opponent not found.");
    if (row.user_id === user.id) return fail("You cannot play yourself.");
    opponentId = row.user_id;
  }
  if (type === "daily" && !opponentId) {
    return fail("Pick an opponent for a daily game — live pairing happens in Play.");
  }

  const gameId = createGame({
    type,
    timeControl,
    rated: body.rated !== false,
    whiteId: user.id,
    blackId: opponentId,
  });
  return NextResponse.json({ ok: true, data: { gameId, game: getGameView(gameId) } });
}
