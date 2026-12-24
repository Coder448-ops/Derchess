import { NextRequest, NextResponse } from "next/server";
import { setResetToken } from "@/lib/auth/users";
import { fail, rateLimit, clientIp } from "@/lib/api";

export async function POST(req: NextRequest): Promise<NextResponse> {
  const ip = clientIp(req);
  if (!rateLimit(`forgot:${ip}`, 5, 60_000)) return fail("Too many attempts.", 429);
  let body: { email?: string };
  try {
    body = await req.json();
  } catch {
    return fail("Invalid request body.");
  }
  if (!body.email) return fail("Email required.");
  const token = setResetToken(body.email);
  // Always return success (no account enumeration). In development the link
  // is returned so the flow can be completed without SMTP.
  const dev = process.env.NODE_ENV !== "production";
  return NextResponse.json({
    ok: true,
    data: {
      message: "If that email exists, a reset link has been sent.",
      ...(dev && token ? { resetUrl: `/reset-password?token=${token}` } : {}),
    },
  });
}
