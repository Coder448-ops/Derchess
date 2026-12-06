import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth/session";
import { requireAuth } from "@/lib/api";
import { getRatings } from "@/lib/rating/apply";
import { getSettings, updateSettings } from "@/lib/auth/users";
import { userAchievements, checkAchievements } from "@/lib/achievements";
import {
  unreadMessageCount,
  unreadNotificationCount,
  listNotifications,
} from "@/lib/social";
import { fail, rateLimit, clientIp } from "@/lib/api";
import { getDb, now } from "@/lib/db";

export async function GET(): Promise<NextResponse> {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ ok: true, data: { user: null } });
  const db = getDb();
  const profile = db
    .prepare(
      `SELECT username, display_name AS displayName, country, bio, joined_at AS joinedAt,
              avatar_seed AS avatarSeed, title, show_online AS showOnline, show_country AS showCountry,
              allow_challenges AS allowChallenges
       FROM profiles WHERE user_id = ?`
    )
    .get(user.id) as Record<string, unknown> | undefined;
  const stats = db
    .prepare(
      `SELECT COUNT(*) AS games,
        SUM(CASE WHEN (winner='w' AND white_id=?) OR (winner='b' AND black_id=?) THEN 1 ELSE 0 END) AS wins
       FROM games WHERE status='finished' AND (white_id = ? OR black_id = ?)`
    )
    .get(user.id, user.id, user.id, user.id) as { games: number; wins: number | null };
  checkAchievements(user.id);
  return NextResponse.json({
    ok: true,
    data: {
      user: {
        ...user,
        profile,
        ratings: getRatings(user.id),
        achievements: userAchievements(user.id),
        stats: { games: stats.games ?? 0, wins: stats.wins ?? 0 },
        unreadMessages: unreadMessageCount(user.id),
        unreadNotifications: unreadNotificationCount(user.id),
        notifications: listNotifications(user.id, 20),
        settings: getSettings(user.id),
      },
    },
  });
}

export async function PATCH(req: NextRequest): Promise<NextResponse> {
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  const ip = clientIp(req);
  if (!rateLimit(`me:${user.id}:${ip}`, 60, 60_000)) return fail("Slow down.", 429);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail("Invalid request body.");
  }
  const db = getDb();

  // profile updates
  const profilePatch: Record<string, unknown> = {};
  if (typeof body.displayName === "string") profilePatch.display_name = body.displayName.slice(0, 40);
  if (typeof body.country === "string" || body.country === null)
    profilePatch.country = body.country ? String(body.country).slice(0, 2) : null;
  if (typeof body.bio === "string") profilePatch.bio = body.bio.slice(0, 500);
  if (typeof body.title === "string" || body.title === null)
    profilePatch.title = body.title ? String(body.title).slice(0, 24) : null;
  if (typeof body.showOnline === "boolean") profilePatch.show_online = body.showOnline ? 1 : 0;
  if (typeof body.showCountry === "boolean") profilePatch.show_country = body.showCountry ? 1 : 0;
  if (typeof body.allowChallenges === "string" && ["everyone", "friends", "none"].includes(body.allowChallenges)) {
    profilePatch.allow_challenges = body.allowChallenges;
  }
  if (Object.keys(profilePatch).length > 0) {
    const keys = Object.keys(profilePatch);
    db.prepare(
      `UPDATE profiles SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE user_id = ?`
    ).run(...(Object.values(profilePatch) as never[]), user.id);
  }

  // settings updates
  if (body.settings && typeof body.settings === "object") {
    updateSettings(user.id, body.settings as Record<string, unknown>);
  }

  // account deletion
  if (body.deleteAccount === true) {
    if (typeof body.confirmPassword !== "string") return fail("Confirm your password to delete the account.");
    const u = db.prepare("SELECT password_hash FROM users WHERE id = ?").get(user.id) as
      | { password_hash: string }
      | undefined;
    if (!u) return fail("Account not found.", 404);
    const { verifyPassword } = await import("@/lib/auth/crypto");
    if (!verifyPassword(body.confirmPassword, u.password_hash)) return fail("Incorrect password.", 403);
    // Anonymize rather than break FKs: keep games, remove identity.
    const newUsername = `deleted_${user.id.slice(-8)}`;
    db.prepare("UPDATE users SET status = 'deleted', email = ?, password_hash = ?, email_verified = 0 WHERE id = ?").run(
      `deleted+${user.id}@invalid.local`,
      "scrypt$16384$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==",
      user.id
    );
    db.prepare(
      "UPDATE profiles SET username = ?, display_name = 'Deleted Player', bio = NULL, country = NULL, avatar_seed = 'deleted', is_online = 0 WHERE user_id = ?"
    ).run(newUsername, user.id);
    const resp = NextResponse.json({ ok: true, data: { deleted: true } });
    resp.cookies.set("dc_session", "", { path: "/", maxAge: 0 });
    return resp;
  }

  return NextResponse.json({ ok: true, data: { updated: true, at: now() } });
}
