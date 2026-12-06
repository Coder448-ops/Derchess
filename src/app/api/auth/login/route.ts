import { NextRequest, NextResponse } from "next/server";
import { authenticate, markLoggedIn } from "@/lib/auth/users";
import { setSessionCookie, sessionCookieOptions, SESSION_COOKIE } from "@/lib/auth/session";
import { fail, rateLimit, clientIp } from "@/lib/api";
import { getDb, now } from "@/lib/db";

export async function POST(req: NextRequest): Promise<NextResponse> {
  const ip = clientIp(req);
  if (!rateLimit(`login:${ip}`, 20, 60_000)) {
    return fail("Too many attempts. Try again in a minute.", 429);
  }
  let body: { email?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return fail("Invalid request body.");
  }
  if (!body.email || !body.password) return fail("Email and password are required.");
  const res = authenticate(body.email, body.password);
  if ("error" in res) {
    getDb()
      .prepare("INSERT INTO audit_log (user_id, action, detail, ip, created_at) VALUES (NULL, 'login_fail', ?, ?, ?)")
      .run(body.email, ip, now());
    return fail(res.error, 401);
  }
  markLoggedIn(res.id);
  const resp = NextResponse.json({ ok: true, data: { id: res.id } });
  resp.cookies.set(SESSION_COOKIE, setSessionCookie(res.id), sessionCookieOptions());
  return resp;
}
