import { NextRequest, NextResponse } from "next/server";
import { requireAuth, fail, rateLimit } from "@/lib/api";
import { ruleBasedCoach, type CoachRequest, type CoachResult } from "@/lib/coach";

/**
 * AI coach: takes engine analysis produced client-side by Stockfish
 * (never invents evaluations) and produces structured natural-language
 * feedback. If an LLM endpoint is configured (LLM_API_URL + LLM_API_KEY),
 * it is used for the prose; otherwise a deterministic rule-based
 * explanation is generated from the same real engine data.
 */
async function llmEnhanced(
  base: CoachResult,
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

  const base = ruleBasedCoach(body);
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
