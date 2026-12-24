import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail } from "@/lib/api";
import { getDb } from "@/lib/db";

export interface PuzzleDto {
  id: string;
  fen: string;
  theme: string;
  themes: string[];
  difficulty: string;
  rating: number;
  explanation: string | null;
  solution: string[]; // main line UCI (server keeps full data; validation is server-side)
  alternatives: Array<{ first: string; rest: string[] }>;
}

function toDto(row: Record<string, unknown>): PuzzleDto {
  let solution: string[] = [];
  let alts: Array<{ first: string; rest: string[] }> = [];
  try {
    const parsed = JSON.parse(row.solution as string);
    if (Array.isArray(parsed)) solution = parsed;
    else {
      solution = parsed.main ?? [];
      alts = parsed.alts ?? [];
    }
  } catch {
    /* ignore */
  }
  try {
    if (!alts.length && row.alternatives) alts = JSON.parse(row.alternatives as string);
  } catch {
    /* ignore */
  }
  return {
    id: row.id as string,
    fen: row.fen as string,
    theme: row.theme as string,
    themes: JSON.parse((row.themes as string) ?? "[]"),
    difficulty: row.difficulty as string,
    rating: row.rating as number,
    explanation: (row.explanation as string) ?? null,
    solution,
    alternatives: alts,
  };
}

/** Fetch a puzzle matched to the user (rating-proximity) or random by filters. */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  const url = new URL(req.url);
  const difficulty = url.searchParams.get("difficulty");
  const theme = url.searchParams.get("theme");
  const exclude = url.searchParams.get("exclude");

  const db = getDb();
  const rating = (
    db
      .prepare("SELECT rating FROM ratings WHERE user_id = ? AND category = 'puzzle'")
      .get(user.id) as { rating: number } | undefined
  )?.rating ?? 1200;

  let sql = `SELECT * FROM puzzles WHERE 1=1`;
  const params: unknown[] = [];
  if (difficulty) {
    sql += " AND difficulty = ?";
    params.push(difficulty);
  }
  if (theme) {
    sql += " AND (theme = ? OR themes LIKE ?)";
    params.push(theme, `%"${theme}"%`);
  }
  if (exclude) {
    sql += " AND id != ?";
    params.push(exclude);
  }
  // weight toward user rating: pick random among closest 40
  sql += " ORDER BY ABS(rating - ?) LIMIT 40";
  params.push(rating);
  const rows = db.prepare(sql).all(...(params as never[])) as Array<Record<string, unknown>>;
  if (rows.length === 0) return fail("No puzzles match.", 404);
  const pick = rows[Math.floor(Math.random() * rows.length)];
  const dto = toDto(pick);
  // do NOT reveal the solution to the client before solving
  return NextResponse.json({
    ok: true,
    data: { ...dto, solution: undefined, alternatives: undefined },
  });
}
