import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { SCHEMA_SQL } from "./schema";

const DATA_DIR = process.env.DER_CHESS_DATA_DIR || path.join(process.cwd(), "data");
const DB_PATH =
  process.env.DATABASE_PATH ||
  (process.env.NODE_ENV === "test" ? ":memory:" : path.join(DATA_DIR, "derchess.db"));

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
