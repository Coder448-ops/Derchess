import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SCHEMA_SQL } from "./schema";

const DATA_DIR = process.env.DER_CHESS_DATA_DIR || path.join(process.cwd(), "data");

function resolveDbPath(): string {
  if (process.env.DATABASE_PATH) return process.env.DATABASE_PATH;
  if (process.env.NODE_ENV === "test") return ":memory:";
  const preferred = path.join(DATA_DIR, "derchess.db");
  try {
    fs.mkdirSync(path.dirname(preferred), { recursive: true });
    fs.accessSync(path.dirname(preferred), fs.constants.W_OK);
    return preferred;
  } catch {
    // read-only filesystem (e.g. serverless) — use the temp dir
    return path.join(os.tmpdir(), "derchess.db");
  }
}

const DB_PATH = resolveDbPath();

let db: DatabaseSync | null = null;
let migrated = false;

export function getDb(): DatabaseSync {
  if (db) return db;
  if (DB_PATH !== ":memory:") {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  }
  db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA busy_timeout = 5000;");
  db.exec("PRAGMA foreign_keys = ON;");
  if (!migrated) {
    db.exec(SCHEMA_SQL);
    // forward migration for databases created before session_version existed
    try {
      db.exec("ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0");
    } catch {
      /* column already present */
    }
    migrated = true;
  }
  return db;
}

/** Run a function inside a transaction (supports nesting via savepoints). */
let txDepth = 0;
export function tx<T>(fn: () => T): T {
  const d = getDb();
  const isOuter = txDepth === 0;
  const sp = `sp_${txDepth}`;
  if (isOuter) d.exec("BEGIN IMMEDIATE");
  else d.exec(`SAVEPOINT ${sp}`);
  txDepth++;
  try {
    const out = fn();
    txDepth--;
    if (isOuter) d.exec("COMMIT");
    else d.exec(`RELEASE ${sp}`);
    return out;
  } catch (err) {
    txDepth--;
    if (isOuter) d.exec("ROLLBACK");
    else d.exec(`ROLLBACK TO ${sp}`);
    throw err;
  }
}

export function now(): number {
  return Date.now();
}

export function newId(prefix = ""): string {
  const rand = crypto.randomUUID().replace(/-/g, "").slice(0, 20);
  return prefix ? `${prefix}_${rand}` : rand;
}

/** Convert SQLite row (bigint-safe) to plain JSON object. */
export function row<T = Record<string, unknown>>(r: unknown): T {
  return r as T;
}
