import { NextRequest, NextResponse } from "next/server";
import { verifyEmailByToken } from "@/lib/auth/users";
import { fail } from "@/lib/api";

export async function POST(req: NextRequest): Promise<NextResponse> {
  let body: { token?: string };
  try {
    body = await req.json();
  } catch {
    return fail("Invalid request body.");
  }
  if (!body.token) return fail("Token required.");
  const okv = verifyEmailByToken(body.token);
  if (!okv) return fail("Invalid or expired verification link.", 400);
  return NextResponse.json({ ok: true, data: { verified: true } });
}
