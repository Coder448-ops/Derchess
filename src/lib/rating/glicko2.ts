/**
 * Glicko-2 rating system (Glickman, 2001), implemented server-side.
 * Ratings and RD are stored on the Glicko-1 display scale (1500 ± 350);
 * internally they are converted to Glicko-2 scale (divide by 173.7178).
 */

const SCALE = 173.7178;
const TAU = 0.5;
const EPSILON = 1e-6;

export interface PlayerRating {
  /** Glicko-1 scale mean (≈1500 default). */
  rating: number;
  /** Glicko-1 scale rating deviation (≈350 default). */
  rd: number;
  volatility: number;
}

export interface GameResult {
  /** 1 = win, 0.5 = draw, 0 = loss (from the player's perspective). */
  score: number;
  opponent: PlayerRating;
}

function g(rd: number): number {
  return 1 / Math.sqrt(1 + (3 * rd * rd) / (Math.PI * Math.PI));
}

function E(mu: number, muOpp: number, rdOpp: number): number {
  return 1 / (1 + Math.exp(-g(rdOpp) * (mu - muOpp)));
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

const toInternal = (rd: number) => clamp(rd, 30, 350) / SCALE;

/** Sum of g*(s-E) and combined v for a result set (Glicko-2 units). */
function aggregate(
  mu: number,
  results: GameResult[]
): { sum: number; v: number } {
  let vInv = 0;
  let sum = 0;
  for (const r of results) {
    const muO = (r.opponent.rating - 1500) / SCALE;
    const rdO = toInternal(r.opponent.rd);
    const gg = g(rdO);
    const e = E(mu, muO, rdO);
    vInv += gg * gg * e * (1 - e);
    sum += gg * (r.score - e);
  }
  vInv = Math.max(vInv, EPSILON);
  return { sum, v: 1 / vInv };
}

function newVolatility(sigma: number, delta: number, v: number, rd: number): number {
  const a = Math.log(sigma * sigma);
  const f = (x: number): number => {
    const ex = Math.exp(x);
    const num = ex * (delta * delta - rd * rd - v - ex);
    const den = 2 * Math.pow(rd * rd + v + ex, 2);
    return num / den - (x - a) / (TAU * TAU);
  };
  let A = a;
  let B: number;
  if (delta * delta > rd * rd + v) {
    B = Math.log(delta * delta - rd * rd - v);
  } else {
    let k = 1;
    while (f(a - k * TAU) < 0 && k < 100) k++;
    B = a - k * TAU;
  }
  let fA = f(A);
  let fB = f(B);
  let iterations = 0;
  while (Math.abs(B - A) > EPSILON && iterations < 100) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC <= 0) {
      A = C;
      fA = fC;
    } else {
      B = C;
      fB = fC;
    }
    iterations++;
  }
  return clamp(Math.exp(A / 2), 0.02, 1.0);
}

/**
 * Update a player's rating after one or more results in a single period.
 * All `results` must be from the same rating period.
 */
export function glicko2Update(player: PlayerRating, results: GameResult[]): PlayerRating {
  if (results.length === 0) return { ...player };
  const mu = (player.rating - 1500) / SCALE;
  const rd = toInternal(player.rd);
  const sigma = clamp(player.volatility, 0.02, 1.0);

  const { sum, v } = aggregate(mu, results);
  const delta = sum * v;
  const newSigma = newVolatility(sigma, delta, v, rd);

  const rdStar2 = rd * rd + newSigma * newSigma;
  const rdPrime = 1 / Math.sqrt(1 / rdStar2 + 1 / v);
  const muPrime = mu + rdPrime * rdPrime * sum;

  return {
    rating: Math.round((1500 + SCALE * muPrime) * 100) / 100,
    rd: clamp(Math.round(SCALE * rdPrime * 100) / 100, 30, 350),
    volatility: newSigma,
  };
}

/** Update both players of a single game. */
export function projectRatings(
  white: PlayerRating,
  black: PlayerRating,
  whiteScore: number
): { white: PlayerRating; black: PlayerRating } {
  return {
    white: glicko2Update(white, [{ score: whiteScore, opponent: black }]),
    black: glicko2Update(black, [{ score: 1 - whiteScore, opponent: white }]),
  };
}

/** Expected score of `me` against `opp` (Glicko-2). */
export function expectedScore(me: PlayerRating, opp: PlayerRating): number {
  const mu = (me.rating - 1500) / SCALE;
  const muO = (opp.rating - 1500) / SCALE;
  return E(mu, muO, toInternal(opp.rd));
}

export const RATING_CATEGORIES = ["bullet", "blitz", "rapid", "daily", "puzzle"] as const;
export type RatingCategory = (typeof RATING_CATEGORIES)[number];

/** Map a time-control string to its rating category. */
export function categoryForTimeControl(tc: string): RatingCategory {
  if (tc === "daily") return "daily";
  const base = parseInt(tc.split("+")[0] || "5", 10);
  if (base <= 2) return "bullet";
  if (base <= 5) return "blitz";
  return "rapid";
}
