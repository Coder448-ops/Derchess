import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail } from "@/lib/api";
import { createClub, joinClub, leaveClub, listClubs, clubMembers } from "@/lib/social";

export async function GET(req: NextRequest): Promise<NextResponse> {
  const user = await requireAuth();
  const url = new URL(req.url);
  const clubId = url.searchParams.get("id");
  if (clubId) {
    return NextResponse.json({ ok: true, data: { members: clubMembers(clubId) } });
  }
  return NextResponse.json({
    ok: true,
    data: { clubs: listClubs(user?.id) },
  });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  let body: { action?: string; name?: string; description?: string; clubId?: string };
  try {
    body = await req.json();
  } catch {
    return fail("Invalid request body.");
  }
  if (body.action === "create") {
    const res = createClub(user.id, body.name ?? "", body.description ?? "");
    if (!res.ok) return fail(res.error!, 400);
    return NextResponse.json({ ok: true, data: { slug: res.slug } });
  }
  if (body.action === "join") {
    const res = joinClub(body.clubId ?? "", user.id);
    if (!res.ok) return fail(res.error!, 400);
    return NextResponse.json({ ok: true, data: { joined: true } });
  }
  if (body.action === "leave") {
    const res = leaveClub(body.clubId ?? "", user.id);
    if (!res.ok) return fail(res.error!, 400);
    return NextResponse.json({ ok: true, data: { left: true } });
  }
  return fail("Unknown action.");
}
