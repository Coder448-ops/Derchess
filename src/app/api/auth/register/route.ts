import { NextRequest, NextResponse } from "next/server";
import { createUser } from "@/lib/auth/users";
import { setSessionCookie, sessionCookieOptions, SESSION_COOKIE } from "@/lib/auth/session";
import { fail, rateLimit, clientIp } from "@/lib/api";
import { getDb, now } from "@/lib/db";
import { randomToken } from "@/lib/auth/crypto";

export async function POST(req: NextRequest): Promise<NextResponse> {
  const ip = clientIp(req);
  if (!rateLimit(`register:${ip}`, 10, 60_000)) {
    return fail("Too many attempts. Try again in a minute.", 429);
  }
  let body: { email?: string; password?: string; username?: string };
  try {
    body = await req.json();
  } catch {
    return fail("Invalid request body.");
  }
  const { email, password, username } = body;
  if (!email || !password || !username) {
    return fail("Email, password and username are required.");
  }
  const res = createUser(email, password, username);
  if (res.error) return fail(res.error);

  // Email verification token (delivered when SMTP is configured; otherwise
  // surfaced in dev via the verify link returned in dev mode).
  const token = randomToken();
  getDb()
    .prepare("UPDATE users SET verify_token = ? WHERE id = ?")
    .run(token, res.id!);

  const dev = process.env.NODE_ENV !== "production";
  const resp = NextResponse.json({
    ok: true,
    data: {
      id: res.id,
      ...(dev ? { verifyUrl: `/verify-email?token=${token}` } : {}),
    },
  });
  resp.cookies.set(SESSION_COOKIE, setSessionCookie(res.id!), sessionCookieOptions());
  // audit
  getDb()
    .prepare("INSERT INTO audit_log (user_id, action, detail, ip, created_at) VALUES (?, 'register', NULL, ?, ?)")
    .run(res.id!, ip, now());
  return resp;
}
