import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail } from "@/lib/api";
import { listOpeningStats } from "@/lib/openings/stats";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest): Promise<NextResponse> {
  await requireAuth();
  const openings = listOpeningStats();
  return NextResponse.json({ ok: true, data: { openings } });
}
