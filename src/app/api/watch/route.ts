import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

/** Live games available to spectate (public info only). */
export async function GET(): Promise<NextResponse> {
  const db = getDb();
  const games = db
    .prepare(
      `SELECT g.id, g.type, g.time_control AS timeControl, g.move_count AS moveCount,
              g.created_at AS createdAt, g.fen, g.turn, g.rated,
              wp.username AS whiteName, bp.username AS blackName,
              wr.rating AS whiteRating, br.rating AS blackRating
       FROM games g
       LEFT JOIN profiles wp ON wp.user_id = g.white_id
       LEFT JOIN profiles bp ON bp.user_id = g.black_id
       LEFT JOIN ratings wr ON wr.user_id = g.white_id AND wr.category =
         CASE WHEN g.tc_base_ms <= 120000 THEN 'bullet'
              WHEN g.tc_base_ms <= 300000 THEN 'blitz' ELSE 'rapid' END
       LEFT JOIN ratings br ON br.user_id = g.black_id AND br.category =
         CASE WHEN g.tc_base_ms <= 120000 THEN 'bullet'
              WHEN g.tc_base_ms <= 300000 THEN 'blitz' ELSE 'rapid' END
       WHERE g.status = 'playing' AND g.type IN ('live', 'tournament', 'computer')
       ORDER BY g.move_count DESC, g.created_at DESC
       LIMIT 40`
    )
    .all() as Array<Record<string, unknown>>;

  // featured: highest move-count live rated games
  const featured = games.filter((g) => g.type === "live").slice(0, 4);
  return NextResponse.json({
    ok: true,
    data: { games, featured },
  });
}
