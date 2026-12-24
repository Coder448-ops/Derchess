/**
 * Rule-based coach: turns real engine analysis (produced client-side by
 * Stockfish) into structured natural-language feedback. Shared by the
 * server route and the static (GitHub Pages) build.
 */
export interface PlyAnalysis {
  san: string;
  fen?: string;
  evalBefore?: number;
  evalAfter?: number;
  bestMove?: string | null;
  bestUci?: string | null;
  bestSan?: string | null;
  cpLoss?: number;
  cpBefore?: number;
  cpAfter?: number;
  mate?: boolean;
}

export interface CoachRequest {
  pgn?: string;
  timeControl?: string;
  plies?: PlyAnalysis[];
  playerColor?: "w" | "b";
  rating?: number;
}

export interface CoachResult {
  summary: string;
  keyMoments: Array<{ ply: number; san: string; verdict: string; explanation: string; fen: string }>;
  strengths: string[];
  weaknesses: string[];
  plan: string[];
}

export function classifyLoss(
  cpLoss: number,
  isMate: boolean
): "brilliant" | "best" | "good" | "inaccuracy" | "mistake" | "blunder" | null {
  if (isMate) return "blunder";
  if (cpLoss >= 300) return "blunder";
  if (cpLoss >= 150) return "mistake";
  if (cpLoss >= 60) return "inaccuracy";
  return null;
}

/** Accept both server-shaped plies (cpLoss/bestSan) and analysis-page plies. */
function normalizePly(p: PlyAnalysis): Required<Pick<PlyAnalysis, "cpLoss" | "san" | "fen">> & PlyAnalysis {
  const cpLoss =
    typeof p.cpLoss === "number"
      ? Math.max(0, p.cpLoss)
      : typeof p.cpBefore === "number" && typeof p.cpAfter === "number"
        ? Math.max(0, p.cpBefore - Math.min(p.cpBefore, p.cpAfter))
        : 0;
  return { ...p, cpLoss, san: p.san ?? "", fen: p.fen ?? "" };
}

export function ruleBasedCoach(req: CoachRequest): CoachResult {
  const plies = (req.plies ?? []).map(normalizePly);
  const color = req.playerColor ?? "w";
  const myPlies = plies.filter((_, i) => (color === "w" ? i % 2 === 0 : i % 2 === 1));

  const losses = myPlies
    .map((p) => ({ ...p, verdict: classifyLoss(p.cpLoss, Boolean(p.mate)) }))
    .filter((p) => p.verdict && p.verdict !== "best");

  const blunders = losses.filter((l) => l.verdict === "blunder");
  const mistakes = losses.filter((l) => l.verdict === "mistake");
  const inaccuracies = losses.filter((l) => l.verdict === "inaccuracy");

  const avgCpLoss =
    myPlies.length > 0
      ? Math.round(myPlies.reduce((s, p) => s + p.cpLoss, 0) / myPlies.length)
      : 0;
  const accuracy =
    myPlies.length > 0
      ? Math.max(0, Math.min(100, Math.round(100 - avgCpLoss / 3)))
      : 0;

  const rating = req.rating ?? 1200;
  const level = rating < 1300 ? "beginner" : rating < 1700 ? "intermediate" : "advanced";

  const keyMoments = losses.slice(0, 5).map((m) => ({
    ply: plies.indexOf(m) + 1,
    san: m.san,
    verdict: m.verdict!,
    fen: m.fen,
    explanation:
      m.verdict === "blunder"
        ? `${m.san} swings the evaluation sharply (${(m.cpLoss / 100).toFixed(1)} pawns). ${
            m.bestSan ? `The engine preferred ${m.bestSan}.` : ""
          } Before committing, scan for your opponent's checks, captures and threats — especially loose pieces around your king.`
        : m.verdict === "mistake"
          ? `${m.san} gives back ${(m.cpLoss / 100).toFixed(1)} pawns of advantage. ${
              m.bestSan ? `${m.bestSan} kept the tension.` : ""
            } Try to compare at least two candidate moves before playing.`
          : `${m.san} is a slight inaccuracy (${(m.cpLoss / 100).toFixed(1)} pawns). ${
              m.bestSan ? `${m.bestSan} was more precise.` : ""
            } Small inaccuracies compound — look for moves that improve your worst-placed piece.`,
  }));

  const strengths: string[] = [];
  const weaknesses: string[] = [];
  if (accuracy >= 85) strengths.push("Consistent, accurate play — you kept your blunders to a minimum.");
  else if (accuracy >= 70) strengths.push("Solid overall judgement with only occasional slips.");
  else strengths.push("You found some good plans, but accuracy dropped under pressure.");

  if (blunders.length === 0) strengths.push("No outright blunders — good defensive awareness.");
  if (inaccuracies.length > 3) weaknesses.push("Several small inaccuracies — slow down in stable positions and improve piece placement.");
  if (mistakes.length >= 2) weaknesses.push("Tactical oversights (mistakes) — verify that your pieces are defended after each exchange.");
  if (blunders.length >= 1) weaknesses.push("Critical moments: when material or the king is involved, pause for a forced-move scan (checks, captures, threats).");
  if (myPlies.length > 0 && myPlies.length < 10) weaknesses.push("Game ended early — practice converting or defending material endgames.");

  const plan: string[] = [];
  if (blunders.length + mistakes.length >= 2) {
    plan.push("Solve 5–10 tactical puzzles daily (forks, pins, back-rank) to sharpen the forced-move scan.");
    plan.push("After each of your moves, ask: what does my opponent capture or check next?");
  }
  if (inaccuracies.length >= 3) {
    plan.push("Study one opening line deeper so your early moves are principled, not improvised.");
    plan.push("Work through the 'Pawn Structures' and 'King Safety' lessons.");
  }
  if (plan.length === 0) {
    plan.push("You're playing accurately — push forward with harder opponents and deeper endgame study.");
    plan.push("Try the Advanced lessons on calculation to convert your accuracy into wins.");
  }
  plan.push(`Review this game move-by-move in Analysis, focusing on ${keyMoments.length || "your"} key moment(s).`);

  const summary =
    `You scored about ${accuracy}% accuracy in this game (${level} level). ` +
    (blunders.length
      ? `${blunders.length} blunder${blunders.length > 1 ? "s" : ""} and ${mistakes.length} mistake${mistakes.length === 1 ? "" : "s"} decided the outcome. `
      : mistakes.length
        ? `${mistakes.length} mistake${mistakes.length > 1 ? "s" : ""} kept the game close. `
        : "No major errors — well played. ") +
    (keyMoments.length
      ? `The critical moment was move ${Math.ceil(keyMoments[0].ply / 2)}.`
      : "The position stayed balanced throughout.");

  return { summary, keyMoments, strengths, weaknesses, plan };
}
