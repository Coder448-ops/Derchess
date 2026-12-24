/** Friends, messages, notifications, clubs. */
import { getDb, newId, now, tx } from "@/lib/db";

// ---------- friends ----------

export function sendFriendRequest(from: string, to: string): { ok: boolean; error?: string } {
  if (from === to) return { ok: false, error: "You cannot add yourself." };
  const db = getDb();
  const target = db.prepare("SELECT id FROM users WHERE id = ? AND status = 'active'").get(to);
  if (!target) return { ok: false, error: "User not found." };
  const already = db
    .prepare(
      "SELECT 1 FROM friendships WHERE user_id = ? AND friend_id = ?"
    )
    .get(from, to);
  if (already) return { ok: false, error: "Already friends." };
  const blocked = db
    .prepare("SELECT 1 FROM blocked_users WHERE (user_id = ? AND blocked_id = ?) OR (user_id = ? AND blocked_id = ?)")
    .get(to, from, from, to);
  if (blocked) return { ok: false, error: "Cannot send a friend request to this user." };
  try {
    db.prepare(
      "INSERT INTO friend_requests (from_user, to_user, status, created_at) VALUES (?, ?, 'pending', ?)"
    ).run(from, to, now());
  } catch {
    return { ok: false, error: "A request is already pending." };
  }
  notify(to, "friend_request", "New friend request", "sent you a friend request.", `/profile/${usernameOf(from)}`);
  return { ok: true };
}

export function respondFriendRequest(
  requestId: number,
  responder: string,
  accept: boolean
): { ok: boolean; error?: string } {
  const db = getDb();
  const req = db
    .prepare("SELECT * FROM friend_requests WHERE id = ? AND to_user = ? AND status = 'pending'")
    .get(requestId, responder) as { from_user: string; to_user: string } | undefined;
  if (!req) return { ok: false, error: "Request not found." };
  tx(() => {
    db.prepare("UPDATE friend_requests SET status = ?, responded_at = ? WHERE id = ?").run(
      accept ? "accepted" : "declined",
      now(),
      requestId
    );
    if (accept) {
      const ts = now();
      db.prepare("INSERT INTO friendships (user_id, friend_id, created_at) VALUES (?, ?, ?)").run(
        req.from_user,
        req.to_user,
        ts
      );
      db.prepare("INSERT INTO friendships (user_id, friend_id, created_at) VALUES (?, ?, ?)").run(
        req.to_user,
        req.from_user,
        ts
      );
      notify(req.from_user, "friend_accept", "Friend request accepted", `is now your friend.`, `/profile/${usernameOf(req.to_user)}`);
    }
  });
  return { ok: true };
}

export function removeFriend(a: string, b: string): { ok: boolean } {
  const db = getDb();
  db.prepare("DELETE FROM friendships WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)").run(
    a,
    b,
    b,
    a
  );
  return { ok: true };
}

export function listFriends(userId: string): Array<{
  username: string;
  displayName: string;
  isOnline: boolean;
  rating: number;
  title: string | null;
}> {
  const db = getDb();
  return db
    .prepare(
      `SELECT p.username, p.display_name, p.is_online, p.title, r.rating
       FROM friendships f
       JOIN profiles p ON p.user_id = f.friend_id
       LEFT JOIN ratings r ON r.user_id = p.user_id AND r.category = 'rapid'
       WHERE f.user_id = ?
       ORDER BY p.is_online DESC, p.username`
    )
    .all(userId) as never;
}

export function listFriendRequests(userId: string): Array<{
  id: number;
  from: string;
  username: string;
  displayName: string;
  createdAt: number;
}> {
  return getDb()
    .prepare(
      `SELECT fr.id, fr.from_user AS "from", p.username, p.display_name AS displayName, fr.created_at AS createdAt
       FROM friend_requests fr JOIN profiles p ON p.user_id = fr.from_user
       WHERE fr.to_user = ? AND fr.status = 'pending'
       ORDER BY fr.created_at DESC`
    )
    .all(userId) as never;
}

// ---------- messaging ----------

export function sendMessage(from: string, to: string, body: string): { ok: boolean; error?: string; id?: number } {
  const db = getDb();
  if (!body.trim() || body.length > 2000) return { ok: false, error: "Message must be 1–2000 characters." };
  const target = db.prepare("SELECT id FROM users WHERE id = ? AND status = 'active'").get(to);
  if (!target) return { ok: false, error: "User not found." };
  const blocked = db
    .prepare("SELECT 1 FROM blocked_users WHERE user_id = ? AND blocked_id = ?")
    .get(to, from);
  if (blocked) return { ok: false, error: "You cannot message this user." };
  const info = db
    .prepare("INSERT INTO messages (from_user, to_user, body, created_at) VALUES (?, ?, ?, ?)")
    .run(from, to, body.trim(), now());
  notify(to, "message", `New message from ${usernameOf(from)}`, body.trim().slice(0, 120), "/community?tab=messages");
  return { ok: true, id: Number(info.lastInsertRowid) };
}

export function listConversations(userId: string): Array<{
  username: string;
  displayName: string;
  lastBody: string;
  lastAt: number;
  unread: number;
}> {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT p.username, p.display_name AS displayName, m.body AS lastBody, m.created_at AS lastAt,
        (SELECT COUNT(*) FROM messages m2
          WHERE ((m2.from_user = p.user_id AND m2.to_user = ?) OR (m2.from_user = ? AND m2.to_user = p.user_id))
            AND m2.to_user = ? AND m2.read_at IS NULL) AS unread
       FROM messages m
       JOIN profiles p ON p.user_id = CASE WHEN m.from_user = ? THEN m.to_user ELSE m.from_user END
       WHERE m.id IN (
         SELECT MAX(id) FROM messages
         WHERE from_user = ? OR to_user = ?
         GROUP BY CASE WHEN from_user = ? THEN to_user ELSE from_user END
       )
       ORDER BY m.created_at DESC`
    )
    .all(userId, userId, userId, userId, userId, userId, userId) as never;
  return rows;
}

export function getThread(userId: string, other: string, limit = 100): Array<Record<string, unknown>> {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, from_user, to_user, body, created_at, read_at FROM messages
       WHERE (from_user = ? AND to_user = ?) OR (from_user = ? AND to_user = ?)
       ORDER BY id DESC LIMIT ?`
    )
    .all(userId, other, other, userId, limit) as never;
  db.prepare(
    "UPDATE messages SET read_at = ? WHERE from_user = ? AND to_user = ? AND read_at IS NULL"
  ).run(now(), other, userId);
  return rows;
}

export function unreadMessageCount(userId: string): number {
  return (
    getDb()
      .prepare("SELECT COUNT(*) AS c FROM messages WHERE to_user = ? AND read_at IS NULL")
      .get(userId) as { c: number }
  ).c;
}

// ---------- notifications ----------

export function notify(
  userId: string,
  kind: string,
  title: string,
  body: string | null,
  link: string | null = null
): void {
  getDb()
    .prepare(
      "INSERT INTO notifications (user_id, kind, title, body, link, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    )
    .run(userId, kind, title, body, link, now());
}

export function listNotifications(userId: string, limit = 50): Array<Record<string, unknown>> {
  return getDb()
    .prepare(
      `SELECT id, kind, title, body, link, read_at, created_at
       FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT ?`
    )
    .all(userId, limit) as never;
}

export function unreadNotificationCount(userId: string): number {
  return (
    getDb()
      .prepare("SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND read_at IS NULL")
      .get(userId) as { c: number }
  ).c;
}

export function markNotificationsRead(userId: string): void {
  getDb()
    .prepare("UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL")
    .run(now(), userId);
}

// ---------- blocks & reports ----------

export function blockUser(userId: string, blockedId: string): { ok: boolean; error?: string } {
  if (userId === blockedId) return { ok: false, error: "You cannot block yourself." };
  try {
    getDb()
      .prepare("INSERT INTO blocked_users (user_id, blocked_id, created_at) VALUES (?, ?, ?)")
      .run(userId, blockedId, now());
  } catch {
    return { ok: false, error: "Already blocked." };
  }
  removeFriend(userId, blockedId);
  return { ok: true };
}

export function unblockUser(userId: string, blockedId: string): void {
  getDb().prepare("DELETE FROM blocked_users WHERE user_id = ? AND blocked_id = ?").run(userId, blockedId);
}

export function listBlocked(userId: string): string[] {
  return (
    getDb()
      .prepare("SELECT blocked_id FROM blocked_users WHERE user_id = ?")
      .all(userId) as Array<{ blocked_id: string }>
  ).map((r) => r.blocked_id);
}

export function createReport(
  reporter: string,
  subjectId: string | null,
  subjectType: string,
  reason: string,
  details: string
): { ok: boolean; error?: string } {
  if (!reason.trim()) return { ok: false, error: "A reason is required." };
  getDb()
    .prepare(
      `INSERT INTO reports (reporter_id, subject_id, subject_type, reason, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(reporter, subjectId, subjectType, reason, details.slice(0, 2000), now());
  return { ok: true };
}

// ---------- clubs ----------

export function createClub(
  ownerId: string,
  name: string,
  description: string
): { ok: boolean; error?: string; slug?: string } {
  if (name.trim().length < 3 || name.trim().length > 50) {
    return { ok: false, error: "Club name must be 3–50 characters." };
  }
  const db = getDb();
  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "club";
  let finalSlug = slug;
  let i = 1;
  while (db.prepare("SELECT 1 FROM clubs WHERE slug = ?").get(finalSlug)) {
    finalSlug = `${slug}-${i++}`;
  }
  const id = newId("club");
  tx(() => {
    db.prepare(
      "INSERT INTO clubs (id, slug, name, description, avatar_seed, owner_id, created_at, member_count) VALUES (?, ?, ?, ?, ?, ?, ?, 1)"
    ).run(id, finalSlug, name.trim(), description.trim(), name.trim().toLowerCase(), ownerId, now());
    db.prepare(
      "INSERT INTO club_members (club_id, user_id, role, joined_at) VALUES (?, ?, 'owner', ?)"
    ).run(id, ownerId, now());
  });
  return { ok: true, slug: finalSlug };
}

export function joinClub(clubId: string, userId: string): { ok: boolean; error?: string } {
  const db = getDb();
  const club = db.prepare("SELECT id FROM clubs WHERE id = ? OR slug = ?").get(clubId, clubId);
  if (!club) return { ok: false, error: "Club not found." };
  try {
    tx(() => {
      db.prepare("INSERT INTO club_members (club_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)").run(
        (club as { id: string }).id,
        userId,
        now()
      );
      db.prepare("UPDATE clubs SET member_count = member_count + 1 WHERE id = ?").run(
        (club as { id: string }).id
      );
    });
  } catch {
    return { ok: false, error: "You are already a member." };
  }
  return { ok: true };
}

export function leaveClub(clubId: string, userId: string): { ok: boolean; error?: string } {
  const db = getDb();
  const club = db.prepare("SELECT id, owner_id FROM clubs WHERE id = ? OR slug = ?").get(clubId, clubId) as
    | { id: string; owner_id: string }
    | undefined;
  if (!club) return { ok: false, error: "Club not found." };
  if (club.owner_id === userId) return { ok: false, error: "Owner cannot leave. Transfer or delete the club." };
  tx(() => {
    db.prepare("DELETE FROM club_members WHERE club_id = ? AND user_id = ?").run(club.id, userId);
    db.prepare("UPDATE clubs SET member_count = MAX(1, member_count - 1) WHERE id = ?").run(club.id);
  });
  return { ok: true };
}

export function listClubs(userId?: string): Array<Record<string, unknown>> {
  return getDb()
    .prepare(
      `SELECT c.*, p.username AS ownerName,
        CASE WHEN ? IS NULL THEN 0 ELSE EXISTS(SELECT 1 FROM club_members cm WHERE cm.club_id = c.id AND cm.user_id = ?) END AS isMember
       FROM clubs c JOIN profiles p ON p.user_id = c.owner_id
       ORDER BY c.member_count DESC, c.created_at DESC`
    )
    .all(userId ?? "", userId ?? "") as never;
}

export function clubMembers(clubId: string): Array<Record<string, unknown>> {
  return getDb()
    .prepare(
      `SELECT p.username, p.display_name, cm.role, cm.joined_at
       FROM club_members cm JOIN profiles p ON p.user_id = cm.user_id
       WHERE cm.club_id = ? ORDER BY CASE cm.role WHEN 'owner' THEN 0 WHEN 'officer' THEN 1 ELSE 2 END, p.username`
    )
    .all(clubId) as never;
}

// ---------- helpers ----------

export function usernameOf(userId: string): string {
  const r = getDb().prepare("SELECT username FROM profiles WHERE user_id = ?").get(userId) as
    | { username: string }
    | undefined;
  return r?.username ?? "unknown";
}

export function userIdOf(username: string): string | null {
  const r = getDb()
    .prepare("SELECT user_id FROM profiles WHERE lower(username) = lower(?)")
    .get(username) as { user_id: string } | undefined;
  return r?.user_id ?? null;
}
