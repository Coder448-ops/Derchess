/**
 * Idempotent database seeding: achievements, lessons, tournaments, puzzles.
 * Puzzle generation is cached on disk (first run takes a few minutes).
 */
import fs from "node:fs";
import path from "node:path";
import { getDb, newId, now, tx } from "@/lib/db";
import { ACHIEVEMENTS } from "@/lib/db/schema";
import { LESSONS } from "@/lib/learn/content";
import { generatePuzzles, type GeneratedPuzzle } from "@/lib/puzzles/generator";

const DATA_DIR = process.env.DER_CHESS_DATA_DIR || path.join(process.cwd(), "data");
const PUZZLE_CACHE = path.join(DATA_DIR, "puzzles.cache.json");

function count(sql: string, ...params: unknown[]): number {
  const r = getDb().prepare(sql).get(...(params as never[])) as { c: number } | undefined;
  return r?.c ?? 0;
}

export function seedAchievements(): number {
  const db = getDb();
  let inserted = 0;
  for (const a of ACHIEVEMENTS) {
    try {
      db.prepare(
        "INSERT INTO achievements (id, name, description, icon, tier, requirement) VALUES (?, ?, ?, ?, ?, ?)"
      ).run(a.id, a.name, a.description, a.icon, a.tier, a.requirement);
      inserted++;
    } catch {
      /* exists */
    }
  }
  return inserted;
}

export function seedLessons(): number {
  const db = getDb();
  let inserted = 0;
  let order = 0;
  for (const l of LESSONS) {
    order++;
    try {
      const res = db
        .prepare(
          `INSERT INTO lessons (id, slug, title, level, category, order_index, minutes, content)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(slug) DO UPDATE SET
             title = excluded.title,
             level = excluded.level,
             category = excluded.category,
             order_index = excluded.order_index,
             minutes = excluded.minutes,
             content = excluded.content`
        )
        .run(
          newId("les"),
          l.slug,
          l.title,
          l.level,
          l.category,
          order,
          l.minutes,
          JSON.stringify(l.steps)
        );
      if (res.changes > 0) inserted++;
    } catch {
      /* exists */
    }
  }
  return inserted;
}

/** One scheduled demo tournament (real, joinable — not fake results). */
export function seedTournaments(): number {
  const db = getDb();
  const existing = count("SELECT COUNT(*) AS c FROM tournaments");
  if (existing > 0) return 0;
  const admin = db
    .prepare("SELECT id FROM users WHERE is_admin = 1 ORDER BY created_at LIMIT 1")
    .get() as { id: string } | undefined;
  if (!admin) return 0; // no users yet — created later by an admin
  const id = newId("trn");
  const slug = "weekly-arena";
  const starts = now() + 2 * 3600_000;
  db.prepare(
    `INSERT INTO tournaments (id, slug, name, description, format, status, time_control,
      tc_base_ms, tc_inc_ms, rated, max_players, rounds, starts_at, ends_at, created_by, created_at, tie_break)
     VALUES (?, ?, ?, ?, 'arena', 'scheduled', '5+0', 300000, 0, 1, 64, 7, ?, ?, ?, ?, 'buchholz')`
  ).run(
    id,
    slug,
    "Weekly Blitz Arena",
    "Two hours of non-stop blitz. Win = 2 pts, draw = 1 pt. Top of the standings takes the crown.",
    starts,
    starts + 2 * 3600_000,
    admin.id,
    now()
  );
  return 1;
}

function loadPuzzleCache(): GeneratedPuzzle[] | null {
  try {
    if (!fs.existsSync(PUZZLE_CACHE)) return null;
    const raw = JSON.parse(fs.readFileSync(PUZZLE_CACHE, "utf8")) as GeneratedPuzzle[];
    return Array.isArray(raw) && raw.length > 0 ? raw : null;
  } catch {
    return null;
  }
}

function savePuzzleCache(puzzles: GeneratedPuzzle[]): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(PUZZLE_CACHE, JSON.stringify(puzzles));
  } catch (err) {
    console.warn("[seed] could not write puzzle cache:", err);
  }
}

/**
 * Seed puzzles: cache → generate → store.
 * `background` logs instead of throwing when generation would block startup.
 */
export async function seedPuzzles(opts: { target?: number; force?: boolean } = {}): Promise<number> {
  const db = getDb();
  const existing = count("SELECT COUNT(*) AS c FROM puzzles");
  if (existing > 0 && !opts.force) return 0;

  let puzzles = loadPuzzleCache();
  if (!puzzles || opts.force) {
    console.log("[seed] generating puzzles (first run takes a few minutes)…");
    puzzles = generatePuzzles({ seed: 20261206, targetCount: opts.target ?? 180, maxCandidates: 1500 });
    savePuzzleCache(puzzles);
  }
  // alternatives: store as JSON alongside — add column if missing
  ensurePuzzleAltColumn();
  tx(() => {
    for (const p of puzzles) {
      try {
        const id = `pz_${hashId(p.fen)}`;
        db.prepare(
          `INSERT OR IGNORE INTO puzzles (id, fen, solution, solution_san, alternatives, theme, themes, difficulty,
            rating, rating_rd, plays, solves, source, explanation, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 350, 0, 0, 'generated', ?, ?)`
        ).run(
          id,
          p.fen,
          JSON.stringify({ main: p.solution, alts: p.alternatives }),
          JSON.stringify(p.solution),
          JSON.stringify(p.alternatives),
          p.theme,
          JSON.stringify(p.themes),
          p.difficulty,
          p.rating,
          p.explanation,
          now()
        );
      } catch (err) {
        console.warn("[seed] puzzle insert failed:", err);
      }
    }
  });
  return count("SELECT COUNT(*) AS c FROM puzzles");

function hashId(s: string): string {
  let h1 = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h1 ^= s.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return (h1 >>> 0).toString(36) + s.length.toString(36);
}
}

function ensurePuzzleAltColumn(): void {
  const db = getDb();
  const cols = db.prepare("PRAGMA table_info(puzzles)").all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === "alternatives")) {
    db.exec("ALTER TABLE puzzles ADD COLUMN alternatives TEXT");
  }
}

export interface SeedResult {
  achievements: number;
  lessons: number;
  tournaments: number;
  puzzles: number;
}

/** Synchronous portion of seeding (fast). Puzzles handled separately. */
export function seedSync(): SeedResult {
  const achievements = seedAchievements();
  const lessons = seedLessons();
  const tournaments = seedTournaments();
  const puzzles = count("SELECT COUNT(*) AS c FROM puzzles");
  return { achievements, lessons, tournaments, puzzles };
}

/** Full seed including puzzle generation (may take minutes on first run). */
export async function seedAll(): Promise<SeedResult> {
  const sync = seedSync();
  const puzzles = await seedPuzzles();
  return { ...sync, puzzles };
}

/** Called on server start: fast seed now, puzzles in background if missing. */
export function startSeeding(): void {
  try {
    const res = seedSync();
    console.log(
      `[seed] achievements +${res.achievements}, lessons +${res.lessons}, tournaments +${res.tournaments} (puzzles in db: ${res.puzzles})`
    );
    if (res.puzzles === 0) {
      void seedPuzzles()
        .then((n) => console.log(`[seed] puzzles ready: ${n}`))
        .catch((err) => console.error("[seed] puzzle generation failed:", err));
    }
  } catch (err) {
    console.error("[seed] failed:", err);
  }
}
