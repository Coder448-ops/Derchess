import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail } from "@/lib/api";
import {
  listNotifications,
  markNotificationsRead,
  unreadNotificationCount,
} from "@/lib/social";

export async function GET(): Promise<NextResponse> {
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  return NextResponse.json({
    ok: true,
    data: {
      notifications: listNotifications(user.id),
      unread: unreadNotificationCount(user.id),
    },
  });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  let body: { markRead?: boolean };
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  if (body.markRead !== false) markNotificationsRead(user.id);
  return NextResponse.json({ ok: true, data: { read: true } });
}
