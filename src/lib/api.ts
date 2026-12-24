/** Route-handler helpers. */
import { NextResponse } from "next/server";
import { getAuthUser, type AuthUser } from "@/lib/auth/session";
import { getDb, now } from "@/lib/db";

export function ok(data: unknown, init?: ResponseInit): NextResponse {
  return NextResponse.json({ ok: true, data }, init);
}

export function fail(message: string, status = 400, extra?: Record<string, unknown>): NextResponse {
  return NextResponse.json({ ok: false, error: message, ...extra }, { status });
}

export async function requireAuth(): Promise<AuthUser | null> {
  return getAuthUser();
}

/**
 * Fixed-window rate limiter backed by the database.
 * Returns true when the request is allowed.
 */
export function rateLimit(key: string, max: number, windowMs: number): boolean {
  try {
    const db = getDb();
    const row = db
      .prepare("SELECT count, window_start FROM rate_limits WHERE key = ?")
      .get(key) as { count: number; window_start: number } | undefined;
    const t = now();
    if (!row || t - row.window_start > windowMs) {
      db.prepare(
        "INSERT INTO rate_limits (key, count, window_start) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = 1, window_start = ?"
      ).run(key, t, t);
      return true;
    }
    if (row.count >= max) return false;
    db.prepare("UPDATE rate_limits SET count = count + 1 WHERE key = ?").run(key);
    return true;
  } catch {
    return true; // fail open on storage issues
  }
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return "local";
}
