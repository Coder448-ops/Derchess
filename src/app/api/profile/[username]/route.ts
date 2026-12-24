import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail } from "@/lib/api";
import { getDb } from "@/lib/db";
import { getRatings } from "@/lib/rating/apply";
import { userAchievements } from "@/lib/achievements";
import { listGamesForUser } from "@/lib/chess/service";
import { usernameOf } from "@/lib/social";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ username: string }> }
): Promise<NextResponse> {
  const { username } = await params;
  const viewer = await requireAuth();
  const db = getDb();
  const profile = db
    .prepare(
      `SELECT u.id, u.created_at AS accountCreatedAt, u.email_verified AS emailVerified,
              p.username, p.display_name AS displayName, p.country, p.bio, p.joined_at AS joinedAt,
              p.avatar_seed AS avatarSeed, p.title, p.is_online AS isOnline, p.last_seen_at AS lastSeenAt,
              p.show_online AS showOnline, p.show_country AS showCountry, p.allow_challenges AS allowChallenges
       FROM profiles p JOIN users u ON u.id = p.user_id
       WHERE lower(p.username) = lower(?) AND u.status = 'active'`
    )
    .get(username) as Record<string, unknown> | undefined;
  if (!profile) return fail("Player not found.", 404);
  const uid = profile.id as string;

  const stats = db
    .prepare(
      `SELECT COUNT(*) AS games,
        SUM(CASE WHEN status='finished' THEN 1 ELSE 0 END) AS finished,
        SUM(CASE WHEN (winner='w' AND white_id=?) OR (winner='b' AND black_id=?) THEN 1 ELSE 0 END) AS wins,
        SUM(CASE WHEN status='finished' AND result IN ('1/2-1/2') AND (white_id=? OR black_id=?) THEN 1 ELSE 0 END) AS draws
       FROM games WHERE (white_id = ? OR black_id = ?)`
    )
    .get(uid, uid, uid, uid, uid, uid) as Record<string, number>;

  const favoriteOpenings = db
    .prepare(
      `SELECT opening AS name, COUNT(*) AS games FROM games
       WHERE (white_id = ? OR black_id = ?) AND opening IS NOT NULL AND status = 'finished'
       GROUP BY opening ORDER BY games DESC LIMIT 5`
    )
    .all(uid, uid) as Array<{ name: string; games: number }>;

  const puzzleStats = db
    .prepare(
      `SELECT r.rating, r.peak_rating AS peak FROM ratings r
       WHERE r.user_id = ? AND r.category = 'puzzle'`
    )
    .get(uid) as { rating: number; peak: number } | undefined;

  const visibility = {
    online: Boolean(profile.showOnline),
    country: Boolean(profile.showCountry),
  };
  const isSelf = viewer?.id === uid;
  const isFriend =
    viewer &&
    db
      .prepare("SELECT 1 FROM friendships WHERE user_id = ? AND friend_id = ?")
      .get(viewer.id, uid)
      ? true
      : false;
  // pending friend request between viewer and this profile, from the viewer's POV
  let friendPending: { direction: "in" | "out"; id: number } | null = null;
  if (viewer && viewer.id !== uid) {
    const incoming = db
      .prepare(
        "SELECT id FROM friend_requests WHERE from_user = ? AND to_user = ? AND status = 'pending'"
      )
      .get(uid, viewer.id) as { id: number } | undefined;
    const outgoing = db
      .prepare(
        "SELECT id FROM friend_requests WHERE from_user = ? AND to_user = ? AND status = 'pending'"
      )
      .get(viewer.id, uid) as { id: number } | undefined;
    if (incoming) friendPending = { direction: "in", id: incoming.id };
    else if (outgoing) friendPending = { direction: "out", id: outgoing.id };
  }

  return NextResponse.json({
    ok: true,
    data: {
      profile: {
        ...profile,
        email: isSelf ? profile.email : undefined,
        isOnline: visibility.online ? Boolean(profile.isOnline) : false,
        country: visibility.country ? profile.country : null,
        ratings: getRatings(uid),
        achievements: userAchievements(uid),
        stats: {
          games: stats.games ?? 0,
          finished: stats.finished ?? 0,
          wins: stats.wins ?? 0,
          draws: stats.draws ?? 0,
          losses: Math.max(0, (stats.finished ?? 0) - (stats.wins ?? 0) - (stats.draws ?? 0)),
        },
        favoriteOpenings,
        puzzleRating: puzzleStats?.rating ?? null,
        puzzlePeak: puzzleStats?.peak ?? null,
        recentGames: listGamesForUser(uid, { limit: 10 }),
        isSelf: Boolean(isSelf),
        isFriend: Boolean(isFriend),
        friendPending,
      },
    },
  });
}
