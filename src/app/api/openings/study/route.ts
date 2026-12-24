import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail } from "@/lib/api";
import { recordOpeningStudy } from "@/lib/openings/stats";
import { checkAchievements } from "@/lib/achievements";
import { getDb, now } from "@/lib/db";

export async function POST(req: NextRequest): Promise<NextResponse> {
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  let body: { eco?: string };
  try {
    body = await req.json();
  } catch {
    return fail("Invalid request body.");
  }
  if (!body.eco) return fail("eco required.");
  const db = getDb();
  const seen = db
    .prepare(
      "SELECT 1 FROM audit_log WHERE user_id = ? AND action = 'opening_study' AND detail = ?"
    )
    .get(user.id, body.eco);
  if (!seen) {
    recordOpeningStudy(user.id, body.eco);
    void now;
  }
  const unlocked = checkAchievements(user.id);
  return NextResponse.json({ ok: true, data: { studied: true, unlocked } });
}
