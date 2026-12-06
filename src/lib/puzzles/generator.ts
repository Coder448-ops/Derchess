/**
 * Puzzle generator: discovers tactical positions from seeded random play +
 * constructed motifs, validates them with the tactical search, and emits
 * puzzle records. Deterministic for a given seed.
 */
import { Chess } from "chess.js";
import { searchPosition, findMateIn1, isPlayable, MATE_SCORE, type RootMoveScore } from "./search";

export interface PuzzleSolutionLine {
  first: string; // uci
  rest: string[]; // uci
}

export interface GeneratedPuzzle {
  fen: string;
  solution: string[]; // main line UCI
  alternatives: PuzzleSolutionLine[];
  theme: string;
  themes: string[];
  difficulty: "beginner" | "intermediate" | "advanced";
  rating: number;
  explanation: string;
}

/** Deterministic RNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const OPENING_MOVES = [
  ["e4"],
  ["d4"],
  ["e4", "e5"],
  ["e4", "c5"],
  ["e4", "e6"],
  ["e4", "c6"],
  ["d4", "d5"],
  ["d4", "Nf6"],
  ["c4"],
  ["e4", "e5", "Nf3", "Nc6"],
  ["e4", "e5", "Nf3", "Nc6", "Bb5"],
  ["e4", "c5", "Nf3"],
  ["d4", "d5", "c4"],
  ["e4", "d5"],
  ["e4", "Nf6"],
];

function playRandomGame(rand: () => number, maxPlies: number): string[] {
  const c = new Chess();
  const prefix = OPENING_MOVES[Math.floor(rand() * OPENING_MOVES.length)];
  const sans: string[] = [];
  try {
    for (const m of prefix) {
      c.move(m);
      sans.push(m);
    }
  } catch {
    /* skip bad prefix */
  }
  let plies = sans.length;
  while (plies < maxPlies && !c.isGameOver()) {
    const moves = c.moves({ verbose: true });
    if (moves.length === 0) break;
    // Prefer captures slightly to create tactics; otherwise random.
    const captures = moves.filter((m) => m.captured);
    let pick;
    if (captures.length && rand() < 0.35) {
      pick = captures[Math.floor(rand() * captures.length)];
    } else {
      pick = moves[Math.floor(rand() * moves.length)];
    }
    c.move({ from: pick.from, to: pick.to, promotion: pick.promotion ?? "q" });
    sans.push(pick.san);
    plies++;
  }
  return sans;
}

/** Constructed motif positions (validated later by search). */
const CONSTRUCTED: string[] = [
  // Back-rank mate-in-1 family
  "6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1", // Re8#
  "6k1/5ppp/8/8/8/2R5/5PPP/6K1 w - - 0 1", // Rc8#
  "5rk1/5ppp/8/8/8/8/5PPP/2R3K1 w - - 0 1", // Rc8#
  "r5k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1", // Re8# (vs rook)
  "6k1/4R1pp/8/8/8/8/5PPP/6K1 w - - 0 1", // Re7#?? no — search validates
  "1k6/1pp5/8/8/8/8/1PPP3K/1R6 w - - 0 1", // Rb8#
  // Queen mate patterns
  "7k/6pp/8/8/8/8/6PP/6QK w - - 0 1", // Qa7?/Qg8? search finds
  "6k1/6pp/8/8/8/8/1Q3PPP/6K1 w - - 0 1",
  // Smothered-ish
  "6rk/6pp/8/8/8/8/5PPP/2Q3K1 w - - 0 1",
  // Fork family: knight fork setups
  "4r1k1/5ppp/8/8/8/3N4/5PPP/6K1 w - - 0 1", // Nf4?/Ne5? attack rook+?
  "2r3k1/5ppp/8/8/8/3N4/5PPP/6K1 w - - 0 1",
  "r5k1/5ppp/8/8/8/5N2/5PPP/6K1 w - - 0 1",
  // Skewer / pin family
  "1k6/8/8/8/8/8/1PP1q3/K2R3R w - - 0 1",
  "1k6/8/8/8/8/8/1PP5/K1R1q3 w - - 0 1",
  // Hanging pieces
  "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 0 1",
  "rnbqkb1r/pppp1ppp/5n2/4p3/4P3/2N5/PPPP1PPP/R1BQKBNR b KQkq - 0 1",
  "r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 0 1",
  // Endgame tactics
  "8/5k2/8/8/8/2K5/3P4/8 w - - 0 1",
  "8/8/4k3/8/8/2K5/3P4/8 w - - 0 1",
  "6k1/8/8/8/8/8/5PPP/6K1 w - - 0 1",
  // Queen + rook battery
  "6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1",
  "1k6/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1",
  // Double check / discovery
  "4k3/8/8/8/8/8/3N4/4K2r w - - 0 1",
  "r3k3/8/8/8/8/8/3N4/4K2r w - - 0 1",
  // Knight fork: check + loose queen
  "4q1k1/5p1p/8/8/4N3/8/8/7K w - - 0 1",
  "4r1k1/5ppp/8/8/4N3/8/8/7K w - - 0 1",
  // Promotion tactics
  "8/4P3/k7/8/8/8/6K1/8 w - - 0 1",
  "8/2k1P3/8/8/8/8/6K1/8 w - - 0 1",
];

function classify(
  fen: string,
  best: RootMoveScore,
  allRoots: RootMoveScore[]
): { theme: string; themes: string[]; explanation: string } {
  const c = new Chess(fen);
  const sans = best.pv.map((u) => {
    try {
      const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.slice(4) || undefined });
      const san = m.san;
      c.undo();
      return san;
    } catch {
      return u;
    }
  });
  const themes: string[] = [];
  let theme = "tactic";
  const isMate = best.score >= MATE_SCORE - 1000;
  const firstUci = best.uci;
  const firstSan = best.san;

  if (isMate) {
    theme = "checkmate";
    themes.push("checkmate", "mate");
    // back rank heuristic: mating piece is rook/queen landing on opponent back rank
    const mover = c.get(firstUci.slice(0, 2) as never);
    const toRank = firstUci.charCodeAt(3);
    const isBackRank = toRank === 56 || toRank === 49; // rank 8 or rank 1 ascii
    if ((mover?.type === "r" || mover?.type === "q") && isBackRank) {
      themes.push("backRank");
      theme = "backRank";
    }
  } else {
    const gain = best.score;
    // fork: first move gives check and attacks multiple pieces, or wins big material
    const verbose = c.moves({ verbose: true }).find((m) => m.from === firstUci.slice(0, 2) && m.to === firstUci.slice(2, 4));
    if (verbose?.piece === "n" && gain >= 250) {
      theme = "fork";
      themes.push("fork");
    } else if (gain >= 450 && firstSan.includes("+")) {
      theme = "skewer";
      themes.push("skewer", "discoveredAttack");
    } else if (gain >= 500) {
      theme = "material";
      themes.push("capture");
    } else if (gain >= 200) {
      theme = "material";
      themes.push("hanging");
    } else {
      theme = "tactic";
      themes.push("tactic");
    }
  }

  // endgame label
  const pieces = c.board().flat().filter(Boolean).length;
  if (pieces <= 10) themes.push("endgame");

  const explanation = buildExplanation(theme, sans, isMate, best.score);
  return { theme, themes: [...new Set(themes)], explanation };
}

function buildExplanation(
  theme: string,
  sans: string[],
  isMate: boolean,
  score: number
): string {
  const line = sans.join(" ");
  if (isMate) {
    return `The forcing line ${line} ends in checkmate — look for checks that take away the king's escape squares.`;
  }
  switch (theme) {
    case "fork":
      return `The knight jump ${sans[0]} forks two valuable targets; after the king steps aside, the loose piece falls (${line}).`;
    case "skewer":
      return `${sans[0]} skewers through to a more valuable piece — the check forces the king away and you win material.`;
    case "backRank":
      return `The rook or queen delivers mate on the back rank with ${sans[0]} — the pawns take away the king's flight squares.`;
    case "material":
      return `A concrete tactical sequence wins material: ${line}. Count the captures before committing.`;
    default:
      return `Best play is ${line} (evaluated about ${(score / 100).toFixed(1)} pawns for the side to move).`;
  }
}

export interface GenerateOptions {
  seed?: number;
  targetCount?: number;
  maxCandidates?: number;
}

export function generatePuzzles(opts: GenerateOptions = {}): GeneratedPuzzle[] {
  const seed = opts.seed ?? 42;
  const target = opts.targetCount ?? 200;
  const maxCandidates = opts.maxCandidates ?? 1200;
  const rand = rng(seed);
  const out: GeneratedPuzzle[] = [];
  const seenFens = new Set<string>();

  const consider = (fen: string): void => {
    if (out.length >= target) return;
    if (!isPlayable(fen)) return;
    if (seenFens.has(fen)) return;

    // Fast path: mate in 1
    const mate1 = findMateIn1(fen);
    if (mate1) {
      const full = searchPosition(fen, 3, 150);
      if (full && full.best.score >= MATE_SCORE - 1000) {
        emit(fen, full);
        seenFens.add(fen);
        return;
      }
    }
    // Depth-2 screen (static leaves), then depth-3 confirm with quiescence.
    const shallow = searchPosition(fen, 2, 130, false);
    if (!shallow) return;
    if (shallow.best.score < 160) return;
    const full = searchPosition(fen, 3, 150);
    if (!full || full.best.score < 170) return;
    if (full.best.score >= MATE_SCORE - 1000 && full.best.pv.length > 5) return;
    emit(fen, full);
    seenFens.add(fen);
  };

  const emit = (fen: string, full: ReturnType<typeof searchPosition>): void => {
    if (!full) return;
    const best = full.best;
    if (best.pv.length === 0 || best.pv.length > 8) return;
    const { theme, themes, explanation } = classify(fen, best, full.rootMoves);
    // alternatives: root moves that score nearly as well as best
    const threshold = best.score >= MATE_SCORE - 1000 ? MATE_SCORE - 1000 : best.score - 40;
    const alts: PuzzleSolutionLine[] = full.rootMoves
      .filter((r) => r.score >= threshold)
      .slice(0, 5)
      .map((r) => ({ first: r.uci, rest: r.pv.slice(1) }));
    if (alts.length === 0) return;

    const isMate = best.score >= MATE_SCORE - 1000;
    const base = isMate
      ? best.pv.length <= 2
        ? 1250 + Math.floor(rand() * 200)
        : 1550 + Math.floor(rand() * 250)
      : 950 + Math.min(700, Math.round(best.score * 1.1)) + Math.floor(rand() * 120);
    const rating = Math.max(800, Math.min(2400, base));
    const difficulty =
      rating < 1300 ? "beginner" : rating < 1700 ? "intermediate" : "advanced";

    out.push({
      fen,
      solution: best.pv,
      alternatives: alts,
      theme,
      themes,
      difficulty,
      rating,
      explanation,
    });
  };

  // 1) constructed motifs
  for (const fen of CONSTRUCTED) {
    if (out.length >= target) break;
    consider(fen);
  }

  // 2) positions from seeded random opening play
  let candidates = 0;
  while (out.length < target && candidates < maxCandidates) {
    const sans = playRandomGame(rand, 10 + Math.floor(rand() * 20));
    candidates++;
    if (sans.length < 8) continue;
    const c = new Chess();
    try {
      for (const s of sans) c.move(s);
    } catch {
      continue;
    }
    // consider the final position and a few earlier ones
    const fens: string[] = [c.fen()];
    const undoCount = Math.min(sans.length - 4, 6);
    for (let i = 0; i < undoCount; i++) {
      c.undo();
      fens.push(c.fen());
    }
    for (const fen of fens) {
      if (out.length >= target) break;
      consider(fen);
    }
  }

  return out;
}
