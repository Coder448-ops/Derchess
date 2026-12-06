import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail } from "@/lib/api";
import { registerPlayer, withdrawPlayer, getTournament } from "@/lib/tournaments/scheduler";
import { getDb, now } from "@/lib/db";
import { notify } from "@/lib/social";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  let body: { action?: string };
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const t = getTournament(id);
  if (!t) return fail("Tournament not found.", 404);

  if (body.action === "withdraw") {
    const res = withdrawPlayer(t.id, user.id);
    if (!res.ok) return fail(res.error!, 400);
    return NextResponse.json({ ok: true, data: { joined: false } });
  }

  const res = registerPlayer(t.id, user.id);
  if (!res.ok) return fail(res.error!, 400);
  notify(t.created_by, "tournament", "New registration", `joined ${t.name}`, `/tournaments/${t.slug}`);
  void getDb;
  void now;
  return NextResponse.json({ ok: true, data: { joined: true } });
}
