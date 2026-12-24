"use client";

/**
 * Static (GitHub Pages) edition: emulates the read/offline REST endpoints in
 * the browser so puzzles, lessons, analysis, openings and settings work
 * without a server. Online features (accounts, live play, social) are
 * handled by the full Node server deployment.
 */
import { Chess } from "chess.js";
import puzzlesRaw from "../../data/puzzles.cache.json";
import { LESSONS } from "./learn/content";
import { OPENINGS } from "./openings/book";
import { openingToView } from "./openings/view";
import { glicko2Update } from "./rating/glicko2";
import { ruleBasedCoach, type CoachRequest } from "./coach";

type RawPuzzle = {
  fen: string;
  solution: string[];
  alternatives: Array<{ first: string; rest: string[] }>;
  theme: string;
  themes: string[];
  difficulty: string;
  rating: number;
  explanation?: string;
};

function hashId(s: string): string {
  let h1 = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h1 ^= s.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return (h1 >>> 0).toString(36) + s.length.toString(36);
}

const PUZZLES = ((puzzlesRaw as unknown as RawPuzzle[]) ?? []).map((p) => ({
  ...p,
  id: `pz_${hashId(p.fen)}`,
}));

const OPENING_VIEWS = OPENINGS.map(openingToView);

interface PuzzleProgress {
  rating: number;
  rd: number;
  volatility: number;
  wins: number;
  losses: number;
  peak: number;
  attempts: number;
  solved: number;
  byTheme: Record<string, { attempts: number; solved: number }>;
  currentStreak: number;
  bestStreak: number;
}

interface LocalState {
  settings: Record<string, unknown>;
  displayName: string;
  country: string | null;
  lessonProgress: Record<string, { step_index: number; completed: number }>;
  puzzle: PuzzleProgress;
  studied: string[];
}

const STORAGE_KEY = "derchess_static_v1";

function defaultState(): LocalState {
  return {
    settings: {
      board_theme: "emerald",
      piece_set: "classic",
      sound_enabled: 1,
      coordinates: 1,
      language: "en",
    },
    displayName: "Guest",
    country: null,
    lessonProgress: {},
    puzzle: {
      rating: 1200,
      rd: 350,
      volatility: 0.06,
      wins: 0,
      losses: 0,
      peak: 1200,
      attempts: 0,
      solved: 0,
      byTheme: {},
      currentStreak: 0,
      bestStreak: 0,
    },
    studied: [],
  };
}

function loadState(): LocalState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as Partial<LocalState>;
    const base = defaultState();
    return {
      ...base,
      ...parsed,
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
      puzzle: { ...base.puzzle, ...(parsed.puzzle ?? {}) },
      lessonProgress: parsed.lessonProgress ?? {},
      studied: parsed.studied ?? [],
    };
  } catch {
    return defaultState();
  }
}

function saveState(state: LocalState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable (private mode) — state stays in memory */
  }
}

function guestUser(state: LocalState) {
  const p = state.puzzle;
  const baseRating = () => ({ rating: 1200, rd: 350, games: 0, peak: 1200, w: 0, d: 0, l: 0 });
  return {
    id: "u_guest",
    email: "guest@local",
    username: "guest",
    displayName: state.displayName,
    isAdmin: false,
    emailVerified: false,
    avatarSeed: "guest",
    country: state.country,
    title: null,
    isCoach: false,
    profile: {
      username: "guest",
      displayName: state.displayName,
      country: state.country,
      bio: "Local guest profile (static edition)",
      joinedAt: Date.now(),
    },
    ratings: {
      rapid: baseRating(),
      blitz: baseRating(),
      bullet: baseRating(),
      daily: baseRating(),
      puzzle: {
        rating: Math.round(p.rating),
        rd: p.rd,
        games: p.attempts,
        peak: Math.round(p.peak),
        w: p.wins,
        d: 0,
        l: p.losses,
      },
    },
    achievements: [],
    stats: { games: 0, wins: 0 },
    unreadMessages: 0,
    unreadNotifications: 0,
    notifications: [],
    settings: state.settings,
  };
}

type ApiResult = { status: number; body: Record<string, unknown> };

const ok = (data: unknown): ApiResult => ({ status: 200, body: { ok: true, data } });
const fail = (error: string, status = 400): ApiResult => ({ status, body: { ok: false, error } });
const okRaw = (body: Record<string, unknown>): ApiResult => ({ status: 200, body: { ok: true, ...body } });

function handle(
  path: string,
  method: string,
  params: URLSearchParams,
  body: Record<string, unknown>
): ApiResult {
  const state = loadState();

  // ---------- me / settings ----------
  if (path === "/api/me" && method === "GET") {
    return ok({ user: guestUser(state) });
  }
  if (path === "/api/me" && method === "PATCH") {
    if (typeof body.displayName === "string") state.displayName = body.displayName.slice(0, 40) || "Guest";
    if (typeof body.country === "string" || body.country === null) {
      state.country = body.country ? String(body.country).slice(0, 2) : null;
    }
    if (body.settings && typeof body.settings === "object") {
      state.settings = { ...state.settings, ...(body.settings as Record<string, unknown>) };
    }
    saveState(state);
    return ok({ updated: true, at: Date.now() });
  }

  // ---------- puzzles ----------
  if (path === "/api/puzzles/daily") {
    if (PUZZLES.length === 0) return ok({ puzzle: null });
    const day = new Date().toISOString().slice(0, 10);
    let h = 0;
    for (let i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) >>> 0;
    const pick = PUZZLES[h % PUZZLES.length];
    return ok({
      puzzle: {
        id: pick.id,
        fen: pick.fen,
        theme: pick.theme,
        themes: pick.themes,
        difficulty: pick.difficulty,
        rating: pick.rating,
        date: day,
      },
    });
  }
  if (path === "/api/puzzles/next") {
    const difficulty = params.get("difficulty");
    const theme = params.get("theme");
    const exclude = params.get("exclude");
    const rating = state.puzzle.rating ?? 1200;
    let rows = PUZZLES.filter(
      (p) =>
        (!difficulty || p.difficulty === difficulty) &&
        (!theme || p.theme === theme || p.themes.includes(theme)) &&
        (!exclude || p.id !== exclude)
    );
    if (rows.length === 0) return fail("No puzzles match.", 404);
    rows = [...rows].sort((a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating)).slice(0, 40);
    const pick = rows[Math.floor(Math.random() * rows.length)];
    return ok({
      id: pick.id,
      fen: pick.fen,
      theme: pick.theme,
      themes: pick.themes,
      difficulty: pick.difficulty,
      rating: pick.rating,
      explanation: pick.explanation ?? null,
    });
  }
  if (path === "/api/puzzles/attempt" && method === "POST") {
    const puzzle = PUZZLES.find((p) => p.id === body.puzzleId);
    if (!puzzle) return fail("Puzzle not found.", 404);
    const main = puzzle.solution ?? [];
    const alts = puzzle.alternatives ?? [];
    const moves = Array.isArray(body.moves) ? (body.moves as string[]).filter((m) => typeof m === "string") : [];
    let status: "wrong" | "incomplete" | "solved" = "wrong";
    let matchedLine: string[] = [];
    if (moves.length > 0) {
      const accepted = [{ first: main[0], rest: main.slice(1) }, ...alts].filter((a) => a.first);
      for (const a of accepted) {
        const expected = [a.first, ...a.rest];
        if (moves.length <= expected.length && moves.every((m, i) => m === expected[i])) {
          matchedLine = expected;
          status = moves.length === expected.length ? "solved" : "incomplete";
          break;
        }
      }
    }
    const solved = status === "solved";
    const p = state.puzzle;
    const before = { rating: p.rating, rd: p.rd, volatility: p.volatility };
    if (status === "incomplete") {
      return ok({
        status,
        solved: false,
        line: matchedLine,
        rating: Math.round(before.rating),
        delta: 0,
        streak: p.currentStreak,
        unlocked: [],
      });
    }
    const after = glicko2Update(before, [
      { score: solved ? 1 : 0, opponent: { rating: puzzle.rating, rd: 100, volatility: 0.06 } },
    ]);
    p.attempts += 1;
    p.byTheme[puzzle.theme] = p.byTheme[puzzle.theme] ?? { attempts: 0, solved: 0 };
    p.byTheme[puzzle.theme].attempts += 1;
    if (solved) {
      p.solved += 1;
      p.wins += 1;
      p.byTheme[puzzle.theme].solved += 1;
      p.currentStreak += 1;
      p.bestStreak = Math.max(p.bestStreak, p.currentStreak);
    } else {
      p.losses += 1;
      p.currentStreak = 0;
    }
    p.rating = after.rating;
    p.rd = after.rd;
    p.volatility = after.volatility;
    p.peak = Math.max(p.peak, after.rating);
    saveState(state);
    return ok({
      status,
      solved,
      line: solved ? matchedLine : matchedLine.length ? matchedLine : main,
      rating: Math.round(after.rating),
      delta: Math.round((after.rating - before.rating) * 10) / 10,
      streak: p.currentStreak,
      bestStreak: p.bestStreak,
      explanation: puzzle.explanation ?? null,
      mainLine: main,
      unlocked: [],
    });
  }
  if (path === "/api/puzzles/stats") {
    const p = state.puzzle;
    return ok({
      attempts: p.attempts,
      solved: p.solved,
      accuracy: p.attempts ? Math.round((p.solved / p.attempts) * 100) : 0,
      streak: p.currentStreak,
      bestStreak: p.bestStreak,
      rating: Math.round(p.rating),
      peak: Math.round(p.peak),
      byTheme: Object.entries(p.byTheme).map(([theme, v]) => ({ theme, ...v })),
    });
  }

  // ---------- lessons ----------
  if (path === "/api/lessons" && method === "GET") {
    return ok({
      lessons: LESSONS.map((l, i) => {
        const prog = state.lessonProgress[l.slug];
        return {
          id: `les_${l.slug}`,
          slug: l.slug,
          title: l.title,
          level: l.level,
          category: l.category,
          minutes: l.minutes,
          order_index: i,
          completed: prog?.completed ? 1 : null,
          stepIndex: prog?.step_index ?? null,
        };
      }),
    });
  }
  if (path === "/api/lessons" && method === "POST") {
    const slug = typeof body.slug === "string" ? body.slug : "";
    const lesson = LESSONS.find((l) => l.slug === slug);
    if (!lesson) return fail("Lesson not found.", 404);
    const prev = state.lessonProgress[slug] ?? { step_index: 0, completed: 0 };
    state.lessonProgress[slug] = {
      step_index: Math.max(prev.step_index, Math.max(0, Number(body.stepIndex) || 0)),
      completed: Math.max(prev.completed, body.completed ? 1 : 0),
    };
    saveState(state);
    return ok({ saved: true, unlocked: [] });
  }
  if (path.startsWith("/api/lessons/") && method === "GET") {
    const slug = decodeURIComponent(path.slice("/api/lessons/".length));
    const lesson = LESSONS.find((l) => l.slug === slug);
    if (!lesson) return fail("Lesson not found.", 404);
    const prog = state.lessonProgress[slug] ?? null;
    return ok({
      lesson: {
        id: `les_${lesson.slug}`,
        slug: lesson.slug,
        title: lesson.title,
        level: lesson.level,
        category: lesson.category,
        minutes: lesson.minutes,
        content: lesson.steps,
      },
      progress: prog,
    });
  }

  // ---------- openings ----------
  if (path === "/api/openings/stats") {
    return ok({ stats: [] });
  }
  if (path === "/api/openings/study" && method === "POST") {
    if (typeof body.eco === "string" && !state.studied.includes(body.eco)) {
      state.studied.push(body.eco);
      saveState(state);
    }
    return ok({ studied: true, unlocked: [] });
  }
  if (path === "/api/openings" && method === "GET") {
    const q = (params.get("q") ?? "").trim().toLowerCase();
    const openings = OPENING_VIEWS.filter(
      (o) =>
        !q ||
        o.name.toLowerCase().includes(q) ||
        o.eco.toLowerCase().includes(q) ||
        o.family.toLowerCase().includes(q) ||
        o.movesSan.join(" ").toLowerCase().includes(q)
    );
    return ok({ openings });
  }
  if (path.startsWith("/api/openings/") && method === "GET") {
    const eco = decodeURIComponent(path.slice("/api/openings/".length));
    const name = params.get("name") ?? undefined;
    const line = OPENINGS.find((o) => o.eco === eco && (!name || o.name === name));
    if (!line) return fail("Opening not found.", 404);
    const chess = new Chess();
    try {
      for (const san of line.moves) chess.move(san);
    } catch {
      /* ignore */
    }
    return ok({ opening: openingToView(line), fenAfter: chess.fen(), error: null });
  }

  // ---------- coach ----------
  if (path === "/api/coach" && method === "POST") {
    const plies = Array.isArray(body.plies) ? body.plies : [];
    if (plies.length === 0) return fail("Provide engine analysis (plies[]) — run analysis first.");
    const base = ruleBasedCoach(body as unknown as CoachRequest);
    return ok({ ...base, prose: null, engineSource: "stockfish-client", llmUsed: false });
  }

  // ---------- read-only online endpoints (empty in the static edition) ----------
  if (path === "/api/games" && method === "GET") return ok({ games: [] });
  if (path === "/api/watch") return ok({ games: [], featured: [] });
  if (path === "/api/tournaments" && method === "GET") return ok({ tournaments: [] });
  if (path === "/api/leaderboard") return ok({ rows: [] });
  if (path === "/api/friends" && method === "GET") return ok({ friends: [], requests: [] });
  if (path === "/api/notifications") {
    return method === "GET" ? ok({ notifications: [], unread: 0 }) : ok({ updated: true });
  }
  if (path === "/api/messages" && method === "GET") return ok({ threads: [], messages: [] });
  if (path === "/api/clubs" && method === "GET") return ok({ clubs: [] });
  if (path === "/api/auth/logout" && method === "POST") return okRaw({ data: {} });
  if (path.startsWith("/api/auth/")) {
    return fail("Online accounts are not available in the static edition. Run the full Derchess server.", 403);
  }

  return fail("This online feature needs the full Derchess server.", 404);
}

function safeJson(raw: unknown): Record<string, unknown> {
  if (typeof raw !== "string") return {};
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function installStaticApi(): void {
  if (typeof window === "undefined") return;
  const w = window as unknown as { __derchessStaticApi?: boolean };
  if (w.__derchessStaticApi) return;
  w.__derchessStaticApi = true;

  const originalFetch = window.fetch.bind(window);
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    try {
      const rawUrl =
        typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const url = new URL(rawUrl, window.location.href);
      let path = url.pathname;
      if (base && path.startsWith(base)) path = path.slice(base.length) || "/";
      if (!path.startsWith("/api/")) return originalFetch(input, init);

      const method = (
        init?.method ?? (typeof input !== "string" && !(input instanceof URL) ? input.method : "GET")
      ).toUpperCase();
      const body = init?.body ? safeJson(init.body) : {};
      const result = await Promise.resolve(handle(path, method, url.searchParams, body));
      return new Response(JSON.stringify(result.body), {
        status: result.status,
        headers: { "content-type": "application/json" },
      });
    } catch {
      return originalFetch(input, init);
    }
  };
}
