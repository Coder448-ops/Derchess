/** User registration, lookup, settings. */
import { getDb, newId, now, tx } from "@/lib/db";
import { hashPassword, verifyPassword, randomToken } from "./crypto";

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  email_verified: number;
  is_admin: number;
  status: string;
  verify_token: string | null;
}

const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateUsername(u: string): string | null {
  if (!USERNAME_RE.test(u)) {
    return "Username must be 3–20 characters (letters, numbers, underscore).";
  }
  const taken = ["derchess", "admin", "system", "support", "official", "chess", "stockfish"].includes(
    u.toLowerCase()
  );
  if (taken) return "That username is reserved.";
  return null;
}

export function validateEmail(e: string): string | null {
  if (!EMAIL_RE.test(e)) return "Enter a valid email address.";
  return null;
}

export function validatePassword(p: string): string | null {
  if (p.length < 8) return "Password must be at least 8 characters.";
  if (p.length > 200) return "Password is too long.";
  return null;
}

export function createUser(
  email: string,
  password: string,
  username: string
): { id: string; error?: undefined } | { id?: undefined; error: string } {
  const db = getDb();
  const err =
    validateEmail(email) || validateUsername(username) || validatePassword(password);
  if (err) return { error: err };
  const lower = email.toLowerCase();
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(lower);
  if (existing) return { error: "An account with that email already exists." };
  const existingUser = db
    .prepare("SELECT user_id FROM profiles WHERE lower(username) = lower(?)")
    .get(username);
  if (existingUser) return { error: "That username is taken." };

  const id = newId("u");
  const token = randomToken();
  const ts = now();
  try {
    tx(() => {
      db.prepare(
        `INSERT INTO users (id, email, password_hash, email_verified, verify_token, created_at)
         VALUES (?, ?, ?, 0, ?, ?)`
      ).run(id, lower, hashPassword(password), token, ts);
      db.prepare(
        `INSERT INTO profiles (user_id, username, display_name, avatar_seed, joined_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(id, username, username, username.toLowerCase(), ts);
      db.prepare(`INSERT INTO user_settings (user_id) VALUES (?)`).run(id);
      for (const cat of ["bullet", "blitz", "rapid", "daily", "puzzle"]) {
        db.prepare(
          `INSERT INTO ratings (user_id, category, rating, rd, volatility, updated_at)
           VALUES (?, ?, 1200, 350, 0.06, ?)`
        ).run(id, cat, ts);
      }
    });
  } catch (e) {
    const msg = String(e);
    if (msg.includes("UNIQUE")) return { error: "That username or email is taken." };
    throw e;
  }
  return { id, error: undefined };
}

export function authenticate(email: string, password: string): UserRow | { error: string } {
  const db = getDb();
  const u = db
    .prepare("SELECT * FROM users WHERE email = ?")
    .get(email.toLowerCase()) as UserRow | undefined;
  if (!u) return { error: "Invalid email or password." };
  if (u.status === "deleted") return { error: "Invalid email or password." };
  if (u.status === "suspended") return { error: "This account is suspended." };
  if (!verifyPassword(password, u.password_hash)) {
    return { error: "Invalid email or password." };
  }
  return u;
}

export function markLoggedIn(uid: string): void {
  getDb()
    .prepare("UPDATE users SET last_login_at = ? WHERE id = ?")
    .run(now(), uid);
}

export function setVerifyToken(uid: string, token: string): void {
  getDb().prepare("UPDATE users SET verify_token = ? WHERE id = ?").run(token, uid);
}

export function verifyEmailByToken(token: string): boolean {
  const db = getDb();
  const u = db
    .prepare("SELECT id FROM users WHERE verify_token = ?")
    .get(token) as { id: string } | undefined;
  if (!u) return false;
  db.prepare(
    "UPDATE users SET email_verified = 1, verify_token = NULL WHERE id = ?"
  ).run(u.id);
  return true;
}

export function setResetToken(email: string): string | null {
  const db = getDb();
  const u = db
    .prepare("SELECT id FROM users WHERE email = ?")
    .get(email.toLowerCase()) as { id: string } | undefined;
  if (!u) return null;
  const token = randomToken();
  db.prepare(
    "UPDATE users SET reset_token = ?, reset_expires = ? WHERE id = ?"
  ).run(token, Date.now() + 3600_000, u.id);
  return token;
}

export function resetPassword(token: string, password: string): boolean {
  const db = getDb();
  const err = validatePassword(password);
  if (err) return false;
  const u = db
    .prepare("SELECT id FROM users WHERE reset_token = ? AND reset_expires > ?")
    .get(token, now()) as { id: string } | undefined;
  if (!u) return false;
  // bump session_version so any stolen/outstanding session tokens die too
  db.prepare(
    "UPDATE users SET password_hash = ?, reset_token = NULL, reset_expires = NULL, session_version = session_version + 1 WHERE id = ?"
  ).run(hashPassword(password), u.id);
  return true;
}

export function getSettings(userId: string): Record<string, unknown> {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM user_settings WHERE user_id = ?")
    .get(userId) as Record<string, unknown> | undefined;
  if (row) return row;
  db.prepare("INSERT INTO user_settings (user_id) VALUES (?)").run(userId);
  return db.prepare("SELECT * FROM user_settings WHERE user_id = ?").get(userId) as Record<
    string,
    unknown
  >;
}

export function updateSettings(userId: string, patch: Record<string, unknown>): void {
  const allowed = [
    "board_theme",
    "piece_set",
    "sound_enabled",
    "animation_enabled",
    "coordinates",
    "confirm_moves",
    "move_style",
    "language",
    "theme",
  ];
  const sets: string[] = [];
  const vals: unknown[] = [];
  for (const key of allowed) {
    if (key in patch) {
      sets.push(`${key} = ?`);
      vals.push(typeof patch[key] === "boolean" ? (patch[key] ? 1 : 0) : patch[key]);
    }
  }
  if (!sets.length) return;
  vals.push(userId);
  getDb()
    .prepare(`UPDATE user_settings SET ${sets.join(", ")} WHERE user_id = ?`)
    .run(...(vals as never[]));
}
