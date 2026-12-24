/** Server-side session helpers for Next.js route handlers & server components. */
import { cookies } from "next/headers";
import { verifySessionToken, createSessionToken } from "./crypto";
import { getDb } from "@/lib/db";

export const SESSION_COOKIE = "dc_session";

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  isAdmin: boolean;
  emailVerified: boolean;
  avatarSeed: string;
  country: string | null;
  title: string | null;
}

export async function getSessionUserId(): Promise<string | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  const payload = verifySessionToken(token);
  return payload?.uid ?? null;
}

export async function getAuthUser(): Promise<AuthUser | null> {
  const uid = await getSessionUserId();
  if (!uid) return null;
  const db = getDb();
  const u = db
    .prepare(
      `SELECT u.id, u.email, u.email_verified, u.is_admin, u.status,
              p.username, p.display_name, p.avatar_seed, p.country, p.title
       FROM users u JOIN profiles p ON p.user_id = u.id
       WHERE u.id = ?`
    )
    .get(uid) as Record<string, unknown> | undefined;
  if (!u || u.status !== "active") return null;
  return {
    id: u.id as string,
    email: u.email as string,
    username: u.username as string,
    displayName: u.display_name as string,
    isAdmin: Boolean(u.is_admin),
    emailVerified: Boolean(u.email_verified),
    avatarSeed: u.avatar_seed as string,
    country: (u.country as string | null) ?? null,
    title: (u.title as string | null) ?? null,
  };
}

/** Sets the session cookie. Must be called from a route handler / server action. */
export function setSessionCookie(uid: string): string {
  const row = getDb()
    .prepare("SELECT session_version FROM users WHERE id = ?")
    .get(uid) as { session_version: number } | undefined;
  return createSessionToken(uid, 30 * 24 * 3600 * 1000, row?.session_version ?? 0);
}

/** Revoke every outstanding session for a user (logout / password reset). */
export function revokeSessions(uid: string): void {
  getDb()
    .prepare("UPDATE users SET session_version = session_version + 1 WHERE id = ?")
    .run(uid);
}

export const SESSION_MAX_AGE_S = 30 * 24 * 3600;

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_S,
  };
}
