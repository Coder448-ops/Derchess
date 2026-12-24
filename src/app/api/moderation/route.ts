import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail, rateLimit } from "@/lib/api";
import { createReport, blockUser, unblockUser, listBlocked, userIdOf, usernameOf } from "@/lib/social";

/** Reports & blocking. */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  if (!rateLimit(`mod:${user.id}`, 20, 3600_000)) return fail("Slow down.", 429);
  let body: {
    action?: string;
    username?: string;
    reason?: string;
    details?: string;
    subjectType?: string;
  };
  try {
    body = await req.json();
  } catch {
    return fail("Invalid request body.");
  }
  if (body.action === "report") {
    const subjectId = body.username ? userIdOf(body.username) : null;
    if (body.username && !subjectId) return fail("Player not found.", 404);
    const res = createReport(user.id, subjectId, body.subjectType ?? "user", body.reason ?? "", body.details ?? "");
    if (!res.ok) return fail(res.error!, 400);
    return NextResponse.json({ ok: true, data: { reported: true } });
  }
  if (body.action === "block") {
    if (!body.username) return fail("username required.");
    const target = userIdOf(body.username);
    if (!target) return fail("Player not found.", 404);
    const res = blockUser(user.id, target);
    if (!res.ok) return fail(res.error!, 400);
    return NextResponse.json({ ok: true, data: { blocked: true } });
  }
  if (body.action === "unblock") {
    if (!body.username) return fail("username required.");
    const target = userIdOf(body.username);
    if (!target) return fail("Player not found.", 404);
    unblockUser(user.id, target);
    return NextResponse.json({ ok: true, data: { unblocked: true } });
  }
  if (body.action === "listBlocked") {
    const ids = listBlocked(user.id);
    const names = ids.map((id) => {
      try {
        return usernameOf(id);
      } catch {
        return "unknown";
      }
    });
    return NextResponse.json({ ok: true, data: { blocked: names } });
  }
  return fail("Unknown action.");
}
