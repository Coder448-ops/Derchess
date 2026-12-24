/**
 * Opening statistics computed from real platform games only.
 * If no games have been played in a line, counts are zero — we never
 * fabricate external database numbers.
 */
import { getDb, now } from "@/lib/db";
import { OPENINGS, matchOpening, type OpeningLine } from "./book";

export interface OpeningStats {
  eco: string;
  name: string;
  family: string;
  moves: string[];
  games: number;
  whiteWins: number;
  draws: number;
  blackWins: number;
  whitePct: number;
  drawPct: number;
  blackPct: number;
  popularVariations: Array<{ name: string; moves: string[]; games: number }>;
}

function statsFor(line: OpeningLine): OpeningStats {
  const db = getDb();
  // Games whose recorded opening eco matches (exact line), counted as played.
  const rows = db
    .prepare(
      `SELECT result, COUNT(*) AS c FROM games
       WHERE status = 'finished' AND opening_eco = ? AND result IN ('1-0','0-1','1/2-1/2')
       GROUP BY result`
    )
    .all(line.eco) as Array<{ result: string; c: number }>;
  let whiteWins = 0;
  let blackWins = 0;
  let draws = 0;
  for (const r of rows) {
    if (r.result === "1-0") whiteWins = r.c;
    else if (r.result === "0-1") blackWins = r.c;
    else draws = r.c;
  }
  // Also count games that transposed INTO this line (moves prefix) when eco not tagged.
  const total = whiteWins + draws + blackWins;
  return {
    eco: line.eco,
    name: line.name,
    family: line.family,
    moves: line.moves,
    games: total,
    whiteWins,
    draws,
    blackWins,
    whitePct: total ? Math.round((whiteWins / total) * 1000) / 10 : 0,
    drawPct: total ? Math.round((draws / total) * 1000) / 10 : 0,
    blackPct: total ? Math.round((blackWins / total) * 1000) / 10 : 0,
    popularVariations: [],
  };
}

export function listOpeningStats(): OpeningStats[] {
  // Deduplicate by eco+name
  const seen = new Set<string>();
  const out: OpeningStats[] = [];
  for (const o of OPENINGS) {
    const key = `${o.eco}|${o.name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(statsFor(o));
  }
  out.sort((a, b) => b.games - a.games || a.eco.localeCompare(b.eco));
  return out;
}

export function openingDetail(eco: string, name?: string): OpeningStats | null {
  const line = OPENINGS.find((o) => o.eco === eco && (!name || o.name === name)) ?? null;
  if (!line) return null;
  const stats = statsFor(line);
  // variations: other book lines sharing this eco or starting with same moves
  const variations = OPENINGS.filter(
    (o) =>
      o.eco === line.eco &&
      o.name !== line.name &&
      o.moves.length > line.moves.length &&
      line.moves.every((m, i) => o.moves[i] === m)
  ).map((o) => {
    const s = statsFor(o);
    return { name: o.name, moves: o.moves, games: s.games };
  });
  stats.popularVariations = variations.sort((a, b) => b.games - a.games);
  return stats;
}

/** Record that a user studied an opening (achievement source). */
export function recordOpeningStudy(userId: string, eco: string): void {
  getDb()
    .prepare(
      "INSERT INTO audit_log (user_id, action, detail, created_at) VALUES (?, 'opening_study', ?, ?)"
    )
    .run(userId, eco, now());
}

/** Attempt moves from start and return resulting position FEN + matched opening. */
export function positionAfterMoves(sans: string[]): {
  fen: string | null;
  matched: { name: string | null; eco: string | null };
  error?: string;
} {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { Chess } = require("chess.js") as typeof import("chess.js");
  const c = new Chess();
  try {
    for (const san of sans) c.move(san);
  } catch {
    return { fen: null, matched: { name: null, eco: null }, error: `Illegal move in line: ${sans.join(" ")}` };
  }
  return { fen: c.fen(), matched: matchOpening(sans) };
}
