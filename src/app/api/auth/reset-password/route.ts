import { NextRequest, NextResponse } from "next/server";
import { resetPassword } from "@/lib/auth/users";
import { fail, rateLimit, clientIp } from "@/lib/api";

export async function POST(req: NextRequest): Promise<NextResponse> {
  const ip = clientIp(req);
  if (!rateLimit(`reset:${ip}`, 10, 60_000)) return fail("Too many attempts.", 429);
  let body: { token?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return fail("Invalid request body.");
  }
  if (!body.token || !body.password) return fail("Token and password required.");
  const okr = resetPassword(body.token, body.password);
  if (!okr) return fail("Invalid or expired reset link.", 400);
  return NextResponse.json({ ok: true, data: { reset: true } });
}
