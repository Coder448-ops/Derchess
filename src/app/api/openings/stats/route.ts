import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { listOpeningStats } from "@/lib/openings/stats";

/**
 * Aggregated opening statistics from finished games on this server.
 * `?eco=ALL` (default) returns every book line; otherwise filters to one ECO.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const eco = new URL(req.url).searchParams.get("eco") ?? "ALL";
  let stats = listOpeningStats();
  if (eco && eco !== "ALL") stats = stats.filter((s) => s.eco === eco);

  // average game length per opening (finished games only)
  const avgRows = getDb()
    .prepare(
      `SELECT opening_eco AS eco, AVG(move_count) AS avgMoves
       FROM games
       WHERE status = 'finished' AND opening_eco IS NOT NULL
       GROUP BY opening_eco`
    )
    .all() as Array<{ eco: string; avgMoves: number | null }>;
  const avgByEco = new Map(avgRows.map((r) => [r.eco, Math.round(r.avgMoves ?? 0)]));

  return NextResponse.json({
    ok: true,
    data: {
      stats: stats.map((s) => ({
        eco: s.eco,
        name: s.name,
        moves: s.games,
        whiteWins: s.whiteWins,
        draws: s.draws,
        blackWins: s.blackWins,
        avgMoves: avgByEco.get(s.eco) ?? 0,
      })),
    },
  });
}
