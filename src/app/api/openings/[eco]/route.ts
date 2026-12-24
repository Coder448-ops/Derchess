import { NextRequest, NextResponse } from "next/server";
import { fail } from "@/lib/api";
import { positionAfterMoves } from "@/lib/openings/stats";
import { OPENINGS } from "@/lib/openings/book";
import { openingToView } from "@/lib/openings/view";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ eco: string }> }
): Promise<NextResponse> {
  const { eco } = await params;
  const url = new URL(req.url);
  const name = url.searchParams.get("name") ?? undefined;
  const line = OPENINGS.find((o) => o.eco === eco && (!name || o.name === name));
  if (!line) return fail("Opening not found.", 404);
  const pos = positionAfterMoves(line.moves);
  return NextResponse.json({
    ok: true,
    data: {
      opening: openingToView(line),
      fenAfter: pos?.fen ?? null,
      error: pos?.error ?? null,
    },
  });
}
