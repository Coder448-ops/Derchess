import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { SESSION_COOKIE, revokeSessions } from "@/lib/auth/session";
import { verifySessionToken } from "@/lib/auth/crypto";

export async function POST(): Promise<NextResponse> {
  const jar = await cookies();
  const payload = verifySessionToken(jar.get(SESSION_COOKIE)?.value);
  if (payload) revokeSessions(payload.uid); // invalidate server-side, not just the cookie
  const resp = NextResponse.json({ ok: true, data: { loggedOut: true } });
  resp.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  return resp;
}
