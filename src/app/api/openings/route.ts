import { NextRequest, NextResponse } from "next/server";
import { OPENINGS } from "@/lib/openings/book";
import { openingToView } from "@/lib/openings/view";

export const dynamic = "force-dynamic";

/** Search the authored ECO book. `?q=` matches name, ECO code, family or moves. */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().toLowerCase();
  const openings = OPENINGS.map(openingToView).filter((o) => {
    if (!q) return true;
    return (
      o.name.toLowerCase().includes(q) ||
      o.eco.toLowerCase().includes(q) ||
      o.family.toLowerCase().includes(q) ||
      o.movesSan.join(" ").toLowerCase().includes(q)
    );
  });
  return NextResponse.json({ ok: true, data: { openings } });
}
