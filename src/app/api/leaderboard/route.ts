import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail } from "@/lib/api";
import { getLeaderboard } from "@/lib/rating/apply";

export async function GET(req: NextRequest): Promise<NextResponse> {
  await requireAuth();
  const url = new URL(req.url);
  const category = url.searchParams.get("category") ?? "rapid";
  if (!["bullet", "blitz", "rapid", "daily", "puzzle"].includes(category)) {
    return fail("Unknown category.");
  }
  const board = getLeaderboard(category, 50);
  return NextResponse.json({ ok: true, data: { category, board } });
}
