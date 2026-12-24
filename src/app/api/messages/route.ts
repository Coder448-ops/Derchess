import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail, rateLimit } from "@/lib/api";
import {
  listConversations,
  getThread,
  sendMessage,
  userIdOf,
  unreadMessageCount,
} from "@/lib/social";

export async function GET(req: NextRequest): Promise<NextResponse> {
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  const url = new URL(req.url);
  const other = url.searchParams.get("user");
  if (other) {
    const otherId = userIdOf(other);
    if (!otherId) return fail("Player not found.", 404);
    return NextResponse.json({
      ok: true,
      data: { thread: getThread(user.id, otherId) },
    });
  }
  return NextResponse.json({
    ok: true,
    data: { conversations: listConversations(user.id), unread: unreadMessageCount(user.id) },
  });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  if (!rateLimit(`msg:${user.id}`, 40, 60_000)) return fail("Slow down.", 429);
  let body: { to?: string; body?: string };
  try {
    body = await req.json();
  } catch {
    return fail("Invalid request body.");
  }
  if (!body.to || !body.body) return fail("to and body required.");
  const target = userIdOf(body.to);
  if (!target) return fail("Player not found.", 404);
  const res = sendMessage(user.id, target, body.body);
  if (!res.ok) return fail(res.error!, 400);
  return NextResponse.json({ ok: true, data: { id: res.id } });
}
