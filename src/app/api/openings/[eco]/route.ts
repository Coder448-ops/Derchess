import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail } from "@/lib/api";
import { openingDetail, positionAfterMoves } from "@/lib/openings/stats";
import { OPENINGS } from "@/lib/openings/book";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ eco: string }> }
): Promise<NextResponse> {
  const { eco } = await params;
  await requireAuth();
  const url = new URL(req.url);
  const name = url.searchParams.get("name") ?? undefined;
  const detail = openingDetail(eco, name);
  if (!detail) return fail("Opening not found.", 404);
  const line = OPENINGS.find((o) => o.eco === eco && (!name || o.name === name));
  const pos = line ? positionAfterMoves(line.moves) : null;
  return NextResponse.json({
    ok: true,
    data: { opening: detail, fenAfter: pos?.fen ?? null, error: pos?.error ?? null },
  });
}
