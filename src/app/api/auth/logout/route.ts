import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/session";

export async function POST(): Promise<NextResponse> {
  const resp = NextResponse.json({ ok: true, data: { loggedOut: true } });
  resp.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  return resp;
}
