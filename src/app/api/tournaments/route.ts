import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail, rateLimit } from "@/lib/api";
import { getDb, newId, now } from "@/lib/db";
import { registerPlayer, withdrawPlayer } from "@/lib/tournaments/scheduler";
import { TIME_CONTROLS } from "@/lib/chess/game";

function slugify(name: string): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "tournament";
  const db = getDb();
  let slug = base;
  let i = 1;
  while (db.prepare("SELECT 1 FROM tournaments WHERE slug = ?").get(slug)) slug = `${base}-${i++}`;
  return slug;
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const user = await requireAuth();
  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const db = getDb();
  let sql = `
    SELECT t.*, p.username AS creatorName,
      (SELECT COUNT(*) FROM tournament_players tp WHERE tp.tournament_id = t.id AND tp.withdrawn = 0) AS players,
      ${user ? "(SELECT COUNT(*) FROM tournament_players tp2 WHERE tp2.tournament_id = t.id AND tp2.user_id = ? AND tp2.withdrawn = 0)" : "0"} AS joined
    FROM tournaments t JOIN profiles p ON p.user_id = t.created_by`;
  const params: unknown[] = [];
  if (user) params.push(user.id);
  if (status) {
    sql += " WHERE t.status = ?";
    params.push(status);
  }
  sql += " ORDER BY CASE t.status WHEN 'running' THEN 0 WHEN 'scheduled' THEN 1 ELSE 2 END, t.starts_at DESC LIMIT 60";
  const rows = db.prepare(sql).all(...(params as never[])) as Array<Record<string, unknown>>;
  return NextResponse.json({ ok: true, data: { tournaments: rows } });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  if (!rateLimit(`tcreate:${user.id}`, 5, 3600_000)) return fail("You can create a few tournaments per hour.", 429);
  let body: {
    name?: string;
    description?: string;
    format?: string;
    timeControl?: string;
    startsInMinutes?: number;
    durationMinutes?: number;
    maxPlayers?: number;
    rounds?: number;
  };
  try {
    body = await req.json();
  } catch {
    return fail("Invalid request body.");
  }
  const name = body.name?.trim();
  if (!name || name.length < 3) return fail("Name must be at least 3 characters.");
  const format = ["arena", "swiss", "roundrobin", "knockout"].includes(body.format ?? "")
    ? (body.format as string)
    : "arena";
  const tcKey = body.timeControl && TIME_CONTROLS[body.timeControl] ? body.timeControl : "5+0";
  const tc = TIME_CONTROLS[tcKey];
  const startsIn = Math.max(1, Math.min(7 * 24 * 60, Number(body.startsInMinutes) || 60));
  const duration = Math.max(15, Math.min(6 * 60, Number(body.durationMinutes) || 120));
  const startsAt = now() + startsIn * 60_000;

  const id = newId("trn");
  const slug = slugify(name);
  getDb()
    .prepare(
      `INSERT INTO tournaments (id, slug, name, description, format, status, time_control,
        tc_base_ms, tc_inc_ms, rated, max_players, rounds, starts_at, ends_at, created_by, created_at, tie_break)
       VALUES (?, ?, ?, ?, ?, 'scheduled', ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, 'buchholz')`
    )
    .run(
      id,
      slug,
      name,
      (body.description ?? "").slice(0, 1000),
      format,
      tcKey,
      tc.baseMs,
      tc.incMs,
      Math.max(4, Math.min(256, Number(body.maxPlayers) || 32)),
      Math.max(3, Math.min(15, Number(body.rounds) || 7)),
      startsAt,
      startsAt + duration * 60_000,
      user.id,
      now()
    );
  // creator auto-registers
  registerPlayer(id, user.id);
  return NextResponse.json({ ok: true, data: { id, slug } });
}
