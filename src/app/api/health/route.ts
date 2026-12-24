import { NextResponse } from "next/server";

/** Liveness probe for Render health checks and the keep-alive cron. */
export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  return NextResponse.json({ ok: true, service: "derchess", ts: Date.now() });
}
