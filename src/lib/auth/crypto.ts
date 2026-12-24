/** Password hashing & session tokens (node:crypto only — no external deps). */
import crypto from "node:crypto";
import { getDb } from "@/lib/db";

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEYLEN = 64;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: 64 * 1024 * 1024,
  });
  return `scrypt$${SCRYPT_N}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [algo, nStr, saltB64, hashB64] = stored.split("$");
    if (algo !== "scrypt") return false;
    const salt = Buffer.from(saltB64, "base64");
    const expected = Buffer.from(hashB64, "base64");
    const actual = crypto.scryptSync(password, salt, expected.length, {
      N: parseInt(nStr, 10),
      r: SCRYPT_R,
      p: SCRYPT_P,
      maxmem: 64 * 1024 * 1024,
    });
    return crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

function hmac(data: string): string {
  const secret =
    process.env.SESSION_SECRET || "derchess-dev-secret-change-me-in-production-0123456789";
  return crypto.createHmac("sha256", secret).update(data).digest("base64url");
}

export interface SessionPayload {
  uid: string;
  exp: number;
  /** users.session_version at issuance — logout/password-reset bumps it. */
  v?: number;
}

export function createSessionToken(
  uid: string,
  ttlMs = 30 * 24 * 3600 * 1000,
  version = 0
): string {
  const payload: SessionPayload = { uid, exp: Date.now() + ttlMs, v: version };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${hmac(body)}`;
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token) return null;
  const dot = token.lastIndexOf(".");
  if (dot < 0) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = hmac(body);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString()) as SessionPayload;
    if (!payload.uid || typeof payload.exp !== "number") return null;
    if (payload.exp < Date.now()) return null;
    // revocation check: token must match the account's current session version
    // (legacy tokens without `v` are treated as version 0)
    const row = getDb()
      .prepare("SELECT session_version FROM users WHERE id = ? AND status = 'active'")
      .get(payload.uid) as { session_version: number } | undefined;
    if (!row) return null;
    if ((payload.v ?? 0) !== row.session_version) return null;
    return payload;
  } catch {
    return null;
  }
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}
