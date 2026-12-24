import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail, rateLimit } from "@/lib/api";
import {
  listFriends,
  listFriendRequests,
  sendFriendRequest,
  respondFriendRequest,
  removeFriend,
  userIdOf,
} from "@/lib/social";
import { checkAchievements } from "@/lib/achievements";

export async function GET(): Promise<NextResponse> {
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  return NextResponse.json({
    ok: true,
    data: {
      friends: listFriends(user.id),
      requests: listFriendRequests(user.id),
    },
  });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  if (!rateLimit(`friends:${user.id}`, 30, 60_000)) return fail("Slow down.", 429);
  let body: { action?: string; username?: string; requestId?: number; accept?: boolean };
  try {
    body = await req.json();
  } catch {
    return fail("Invalid request body.");
  }

  if (body.action === "add") {
    if (!body.username) return fail("username required.");
    const target = userIdOf(body.username);
    if (!target) return fail("Player not found.", 404);
    const res = sendFriendRequest(user.id, target);
    if (!res.ok) return fail(res.error!, 400);
    const unlocked = checkAchievements(user.id);
    return NextResponse.json({ ok: true, data: { sent: true, unlocked } });
  }
  if (body.action === "respond") {
    if (!body.requestId) return fail("requestId required.");
    const res = respondFriendRequest(body.requestId, user.id, body.accept !== false);
    if (!res.ok) return fail(res.error!, 400);
    return NextResponse.json({ ok: true, data: { responded: true } });
  }
  if (body.action === "remove") {
    if (!body.username) return fail("username required.");
    const target = userIdOf(body.username);
    if (!target) return fail("Player not found.", 404);
    removeFriend(user.id, target);
    return NextResponse.json({ ok: true, data: { removed: true } });
  }
  return fail("Unknown action.");
}
