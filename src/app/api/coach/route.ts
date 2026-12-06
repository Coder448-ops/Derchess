import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail, rateLimit } from "@/lib/api";

/**
 * AI coach: takes engine analysis produced client-side by Stockfish
 * (never invents evaluations) and produces structured natural-language
 * feedback. If an LLM endpoint is configured (LLM_API_URL + LLM_API_KEY),
 * it is used for the prose; otherwise a deterministic rule-based
 * explanation is generated from the same real engine data.
 */
interface PlyAnalysis {
  san: string;
  fen: string;
  evalBefore: number; // centipawns, white POV
  evalAfter: number;
  bestMove: string | null;
  bestSan: string | null;
  cpLoss: number; // centipawns lost vs best (always >= 0)
  mate: boolean;
}

interface CoachRequest {
  pgn?: string;
  timeControl?: string;
  plies?: PlyAnalysis[];
  playerColor?: "w" | "b";
  rating?: number;
}

function classifyLoss(cpLoss: number, isMate: boolean): "brilliant" | "best" | "good" | "inaccuracy" | "mistake" | "blunder" | null {
  if (isMate) return "blunder";
  if (cpLoss >= 300) return "blunder";
  if (cpLoss >= 150) return "mistake";
  if (cpLoss >= 60) return "inaccuracy";
  return null;
}

function openingFromPgn(pgn: string | undefined): string {
  if (!pgn) return "an unknown opening";
  const tags = /\[ECO "([^"]+)"\]/.exec(pgn);
  const event = /\[Event "([^"]+)"\]/.exec(pgn);
  void event;
  if (tags) return `ECO ${tags[1]}`;
  return "an untagged opening";
}

function ruleBased(req: CoachRequest): {
  summary: string;
  keyMoments: Array<{ ply: number; san: string; verdict: string; explanation: string; fen: string }>;
  strengths: string[];
  weaknesses: string[];
  plan: string[];
} {
  const plies = req.plies ?? [];
  const color = req.playerColor ?? "w";
  const myPlies = plies.filter((_, i) => (color === "w" ? i % 2 === 0 : i % 2 === 1));

  const losses = myPlies
    .map((p) => ({ ...p, verdict: classifyLoss(p.cpLoss, p.mate) }))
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

  const keyMoments = losses.slice(0, 5).map((m, i) => ({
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

  const summary = `You scored about ${accuracy}% accuracy in this game (${level} level). ` +
    (blunders.length
      ? `${blunders.length} blunder${blunders.length > 1 ? "s" : ""} and ${mistakes.length} mistake${mistakes.length === 1 ? "" : "s"} decided the outcome. `
      : mistakes.length
        ? `${mistakes.length} mistake${mistakes.length > 1 ? "s" : ""} kept the game close. `
        : "No major errors — well played. ") +
    (keyMoments.length
      ? `The critical moment was move ${Math.ceil(keyMoments[0].ply / 2)}.`
      : "The position stayed balanced throughout.");

  void openingFromPgn;
  return { summary, keyMoments, strengths, weaknesses, plan };
}

async function llmEnhanced(
  base: ReturnType<typeof ruleBased>,
  req: CoachRequest
): Promise<string | null> {
  const url = process.env.LLM_API_URL;
  const key = process.env.LLM_API_KEY;
  if (!url || !key) return null;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: process.env.LLM_MODEL || "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content:
              "You are a chess coach. You receive REAL engine analysis (centipawn losses, best moves). " +
              "Never invent evaluations or alter the numbers. Explain in clear, encouraging language at the player's level.",
          },
          {
            role: "user",
            content: JSON.stringify({
              playerRating: req.rating,
              playerColor: req.playerColor,
              draftAnalysis: base,
            }),
          },
        ],
        max_tokens: 900,
      }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return json.choices?.[0]?.message?.content ?? null;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const user = await requireAuth();
  if (!user) return fail("Not signed in.", 401);
  if (!rateLimit(`coach:${user.id}`, 20, 60_000)) return fail("Slow down.", 429);
  let body: CoachRequest;
  try {
    body = await req.json();
  } catch {
    return fail("Invalid request body.");
  }
  if (!body.plies || !Array.isArray(body.plies) || body.plies.length === 0) {
    return fail("Provide engine analysis (plies[]) — run analysis first.");
  }

  const base = ruleBased(body);
  const llm = await llmEnhanced(base, body);
  return NextResponse.json({
    ok: true,
    data: {
      ...base,
      prose: llm,
      engineSource: "stockfish-client",
      llmUsed: Boolean(llm),
    },
  });
}
