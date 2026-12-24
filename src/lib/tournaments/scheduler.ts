/**
 * Tournament lifecycle: registration, start, pairing, scoring, finish.
 * All results are computed backend-side.
 */
import { getDb, newId, now, tx } from "@/lib/db";
import { createGame } from "@/lib/chess/service";
import { notify } from "@/lib/social";
import {
  arenaPairings,
  buchholz,
  knockoutPairings,
  roundRobinPairings,
  swissPair,
  type Pairing,
} from "./pairing";

export interface TournamentRow {
  id: string;
  slug: string;
  name: string;
  format: "arena" | "swiss" | "roundrobin" | "knockout";
  status: string;
  time_control: string;
  tc_base_ms: number;
  tc_inc_ms: number;
  rated: number;
  max_players: number;
  rounds: number;
  starts_at: number;
  ends_at: number;
  created_by: string;
  current_round: number;
  tie_break: string;
}

export function getTournament(idOrSlug: string): TournamentRow | undefined {
  return getDb()
    .prepare("SELECT * FROM tournaments WHERE id = ? OR slug = ?")
    .get(idOrSlug, idOrSlug) as TournamentRow | undefined;
}

export function registerPlayer(tournamentId: string, userId: string): { ok: boolean; error?: string } {
  const t = getTournament(tournamentId);
  if (!t) return { ok: false, error: "Tournament not found." };
  if (t.status === "finished") return { ok: false, error: "Tournament is over." };
  if (t.status === "running" && t.format !== "arena") {
    return { ok: false, error: "Registration closed — tournament already started." };
  }
  const db = getDb();
  const count = (
    db
      .prepare(
        "SELECT COUNT(*) AS c FROM tournament_players WHERE tournament_id = ? AND withdrawn = 0"
      )
      .get(t.id) as { c: number }
  ).c;
  if (count >= t.max_players) return { ok: false, error: "Tournament is full." };
  try {
    db.prepare(
      "INSERT INTO tournament_players (tournament_id, user_id, joined_at) VALUES (?, ?, ?)"
    ).run(t.id, userId, now());
  } catch {
    return { ok: false, error: "You are already registered." };
  }
  return { ok: true };
}

export function withdrawPlayer(tournamentId: string, userId: string): { ok: boolean; error?: string } {
  const t = getTournament(tournamentId);
  if (!t) return { ok: false, error: "Tournament not found." };
  if (t.status === "running") return { ok: false, error: "Cannot withdraw after start." };
  getDb()
    .prepare(
      "UPDATE tournament_players SET withdrawn = 1 WHERE tournament_id = ? AND user_id = ?"
    )
    .run(t.id, userId);
  return { ok: true };
}

function playersOf(tournamentId: string): Array<{
  user_id: string;
  score: number;
  opponents: string[];
  busy: boolean;
  withdrawn: number;
  eliminated: number;
}> {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT user_id, score, withdrawn, eliminated FROM tournament_players WHERE tournament_id = ? AND withdrawn = 0"
    )
    .all(tournamentId) as Array<{ user_id: string; score: number; withdrawn: number; eliminated: number }>;
  return rows.map((r) => {
    const rounds = db
      .prepare("SELECT pairing FROM tournament_rounds WHERE tournament_id = ?")
      .all(tournamentId) as Array<{ pairing: string }>;
    const opponents: string[] = [];
    for (const round of rounds) {
      try {
        const pairs = JSON.parse(round.pairing) as Pairing[];
        for (const p of pairs) {
          if (p.white === r.user_id) opponents.push(p.black);
          else if (p.black === r.user_id) opponents.push(p.white);
        }
      } catch {
        /* skip malformed */
      }
    }
    const busy =
      (
        db
          .prepare(
            `SELECT COUNT(*) AS c FROM games
             WHERE tournament_id = ? AND status = 'playing' AND (white_id = ? OR black_id = ?)`
          )
          .get(tournamentId, r.user_id, r.user_id) as { c: number }
      ).c > 0;
    return { ...r, opponents, busy };
  });
}

function pairAndCreateGames(tournamentId: string, pairs: Pairing[], t: TournamentRow): void {
  const db = getDb();
  const existing = db
    .prepare("SELECT round, pairing FROM tournament_rounds WHERE tournament_id = ? AND round = ?")
    .get(tournamentId, t.current_round) as { pairing: string } | undefined;
  const withGameIds = pairs.map((p) => ({
    ...p,
    gameId: createGame({
      type: "tournament",
      timeControl: t.time_control,
      rated: Boolean(t.rated),
      whiteId: p.white,
      blackId: p.black,
      tournamentId: t.id,
    }),
  }));
  if (existing) {
    db.prepare("UPDATE tournament_rounds SET pairing = ? WHERE tournament_id = ? AND round = ?").run(
      JSON.stringify(withGameIds),
      tournamentId,
      t.current_round
    );
  } else {
    db.prepare(
      "INSERT INTO tournament_rounds (tournament_id, round, pairing, created_at) VALUES (?, ?, ?, ?)"
    ).run(tournamentId, t.current_round, JSON.stringify(withGameIds), now());
  }
}

function applyResultToPlayers(
  tournamentId: string,
  whiteId: string | null,
  blackId: string | null,
  result: string,
  t: TournamentRow
): void {
  const db = getDb();
  if (!whiteId || !blackId) return;
  const whiteScore = result === "1-0" ? 1 : result === "0-1" ? 0 : 0.5;
  const blackScore = 1 - whiteScore;
  tx(() => {
    db.prepare(
      `UPDATE tournament_players SET
        score = score + ?,
        wins = wins + ?, draws = draws + ?, losses = losses + ?
       WHERE tournament_id = ? AND user_id = ?`
    ).run(whiteScore, whiteScore === 1 ? 1 : 0, whiteScore === 0.5 ? 1 : 0, whiteScore === 0 ? 1 : 0, tournamentId, whiteId);
    db.prepare(
      `UPDATE tournament_players SET
        score = score + ?,
        wins = wins + ?, draws = draws + ?, losses = losses + ?
       WHERE tournament_id = ? AND user_id = ?`
    ).run(blackScore, blackScore === 1 ? 1 : 0, blackScore === 0.5 ? 1 : 0, blackScore === 0 ? 1 : 0, tournamentId, blackId);
    // arena scoring: win=2? Chess.com arena: win=2, draw=1, loss=0 — use standard points field.
    if (t.format === "arena") {
      const pts = whiteScore === 1 ? 2 : whiteScore === 0.5 ? 1 : 0;
      const ptsB = blackScore === 1 ? 2 : blackScore === 0.5 ? 1 : 0;
      db.prepare(
        "UPDATE tournament_players SET score = score - ? + ? WHERE tournament_id = ? AND user_id = ?"
      ).run(whiteScore, pts, tournamentId, whiteId);
      db.prepare(
        "UPDATE tournament_players SET score = score - ? + ? WHERE tournament_id = ? AND user_id = ?"
      ).run(blackScore, ptsB, tournamentId, blackId);
    }
  });
}

/** Observe a finished tournament game and update standings. */
export function onTournamentGameFinished(gameId: string): void {
  const db = getDb();
  const g = db
    .prepare("SELECT id, tournament_id, white_id, black_id, result, status FROM games WHERE id = ?")
    .get(gameId) as
    | {
        id: string;
        tournament_id: string | null;
        white_id: string | null;
        black_id: string | null;
        result: string | null;
        status: string;
      }
    | undefined;
  if (!g || !g.tournament_id || g.status !== "finished" || !g.result || g.result === "*") return;
  const t = getTournament(g.tournament_id);
  if (!t) return;
  applyResultToPlayers(t.id, g.white_id, g.black_id, g.result, t);
}

export interface Standing {
  rank: number;
  username: string;
  displayName: string;
  score: number;
  wins: number;
  draws: number;
  losses: number;
  buchholz: number;
  eliminated: boolean;
}

export function standings(tournamentId: string): Standing[] {
  const db = getDb();
  const t = getTournament(tournamentId);
  if (!t) return [];
  const rows = db
    .prepare(
      `SELECT tp.*, p.username, p.display_name
       FROM tournament_players tp JOIN profiles p ON p.user_id = tp.user_id
       WHERE tp.tournament_id = ? AND tp.withdrawn = 0`
    )
    .all(tournamentId) as Array<Record<string, unknown>>;
  const scores = new Map<string, number>();
  for (const r of rows) scores.set(r.user_id as string, r.score as number);

  const out = rows.map((r) => {
    const opponents: string[] = [];
    const rounds = db
      .prepare("SELECT pairing FROM tournament_rounds WHERE tournament_id = ?")
      .all(tournamentId) as Array<{ pairing: string }>;
    for (const round of rounds) {
      try {
        const pairs = JSON.parse(round.pairing) as Pairing[];
        for (const p of pairs) {
          if (p.white === r.user_id) opponents.push(p.black);
          else if (p.black === r.user_id) opponents.push(p.white);
        }
      } catch {
        /* ignore */
      }
    }
    return {
      rank: 0,
      username: r.username as string,
      displayName: r.display_name as string,
      score: r.score as number,
      wins: r.wins as number,
      draws: r.draws as number,
      losses: r.losses as number,
      buchholz: buchholz(opponents, scores),
      eliminated: Boolean(r.eliminated),
    };
  });
  out.sort(
    (a, b) =>
      b.score - a.score ||
      b.buchholz - a.buchholz ||
      b.wins - a.wins ||
      a.username.localeCompare(b.username)
  );
  out.forEach((r, i) => (r.rank = i + 1));
  return out;
}

function finishTournament(t: TournamentRow): void {
  const db = getDb();
  tx(() => {
    db.prepare(
      "UPDATE tournaments SET status = 'finished', finished_at = ?, current_round = ? WHERE id = ?"
    ).run(now(), t.current_round, t.id);
    db.prepare(
      "UPDATE tournament_players SET eliminated = 1 WHERE tournament_id = ? AND eliminated = 0"
    ).run(t.id);
  });
  const table = standings(t.id);
  const players = db
    .prepare("SELECT user_id FROM tournament_players WHERE tournament_id = ?")
    .all(t.id) as Array<{ user_id: string }>;
  for (const p of players) {
    notify(
      p.user_id,
      "tournament",
      `Tournament finished: ${t.name}`,
      table[0] ? `Winner: ${table[0].username} (${table[0].score} pts)` : null,
      `/tournaments/${t.slug}`
    );
  }
  // achievements re-check for participants
  try {
    const { checkAchievements } = require("@/lib/achievements") as typeof import("@/lib/achievements");
    for (const p of players) checkAchievements(p.user_id);
  } catch {
    /* ignore */
  }
}

/**
 * Advance tournament state. Called on a timer (with no args) and after
 * relevant game finishes (with a specific tournament id).
 */
export function runTournamentTick(onlyId?: string): void {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM tournaments WHERE status IN ('scheduled', 'running')
       ${onlyId ? "AND id = ?" : ""}`
    )
    .all(...(onlyId ? [onlyId] : [])) as unknown as TournamentRow[];

  const at = now();
  for (const t of rows) {
    try {
      if (t.status === "scheduled" && at >= t.starts_at) {
        tx(() => {
          db.prepare(
            "UPDATE tournaments SET status = 'running', started_at = ?, current_round = 1 WHERE id = ?"
          ).run(at, t.id);
        });
        t.status = "running";
        t.current_round = 1;
        seedInitialPairings(t);
      }
      if (t.status === "running") {
        if (t.format === "arena") {
          arenaTick(t);
        } else if (t.format === "swiss") {
          swissTick(t);
        } else if (t.format === "roundrobin") {
          roundRobinTick(t);
        } else if (t.format === "knockout") {
          knockoutTick(t);
        }
        if (at >= t.ends_at) finishTournament(t);
      }
    } catch (err) {
      console.error("[tournament]", t.id, err);
    }
  }
}

function seedInitialPairings(t: TournamentRow): void {
  if (t.format === "swiss" || t.format === "knockout" || t.format === "roundrobin") {
    const players = playersOf(t.id).map((p) => p.user_id);
    if (t.format === "roundrobin") {
      const rounds = roundRobinPairings(players);
      const db = getDb();
      tx(() => {
        rounds.forEach((pairs, i) => {
          db.prepare(
            "INSERT OR IGNORE INTO tournament_rounds (tournament_id, round, pairing, created_at) VALUES (?, ?, ?, ?)"
          ).run(t.id, i + 1, JSON.stringify(pairs.map((p) => ({ ...p, gameId: null }))), now());
        });
      });
      // create games for round 1
      pairAndCreateGames(t.id, rounds[0] ?? [], t);
    } else if (t.format === "knockout") {
      const seeds = players; // registration order as seeds
      pairAndCreateGames(t.id, knockoutPairings(seeds), t);
    } else {
      pairAndCreateGames(t.id, swissPair(players.map((uid) => ({ userId: uid, score: 0, opponents: [] })), 1), t);
    }
  }
  // arena pairs lazily on tick
}

function arenaTick(t: TournamentRow): void {
  const players = playersOf(t.id).map((p) => ({
    userId: p.user_id,
    score: p.score,
    busy: p.busy,
    opponents: p.opponents,
  }));
  if (players.length < 2) return;
  const pairs = arenaPairings(players, 5);
  if (pairs.length === 0) return;
  const db = getDb();
  const existing = db
    .prepare("SELECT pairing FROM tournament_rounds WHERE tournament_id = ? AND round = ?")
    .get(t.id, t.current_round) as { pairing: string } | undefined;
  const withGames = pairs.map((p) => ({
    ...p,
    gameId: createGame({
      type: "tournament",
      timeControl: t.time_control,
      rated: Boolean(t.rated),
      whiteId: p.white,
      blackId: p.black,
      tournamentId: t.id,
    }),
  }));
  const all = existing ? [...(JSON.parse(existing.pairing) as unknown[]), ...withGames] : withGames;
  if (existing) {
    db.prepare("UPDATE tournament_rounds SET pairing = ? WHERE tournament_id = ? AND round = ?").run(
      JSON.stringify(all),
      t.id,
      t.current_round
    );
  } else {
    db.prepare(
      "INSERT INTO tournament_rounds (tournament_id, round, pairing, created_at) VALUES (?, ?, ?, ?)"
    ).run(t.id, t.current_round, JSON.stringify(all), now());
  }
}

function allRoundGamesDone(t: TournamentRow): boolean {
  const pending = getDb()
    .prepare(
      `SELECT COUNT(*) AS c FROM games
       WHERE tournament_id = ? AND status IN ('playing', 'queued')`
    )
    .get(t.id) as { c: number };
  return pending.c === 0;
}

function swissTick(t: TournamentRow): void {
  if (!allRoundGamesDone(t)) return;
  if (t.current_round >= t.rounds) {
    finishTournament(t);
    return;
  }
  const players = playersOf(t.id).map((p) => ({ userId: p.user_id, score: p.score, opponents: p.opponents }));
  const nextRound = t.current_round + 1;
  getDb()
    .prepare("UPDATE tournaments SET current_round = ? WHERE id = ?")
    .run(nextRound, t.id);
  const t2 = { ...t, current_round: nextRound };
  pairAndCreateGames(t.id, swissPair(players, nextRound), t2);
}

function roundRobinTick(t: TournamentRow): void {
  if (!allRoundGamesDone(t)) return;
  const db = getDb();
  const next = db
    .prepare(
      "SELECT round FROM tournament_rounds WHERE tournament_id = ? AND round > ? AND pairing LIKE '%\"gameId\":null%' ORDER BY round LIMIT 1"
    )
    .get(t.id, t.current_round) as { round: number } | undefined;
  // find a round with unplayed pairings (gameId null)
  const rounds = db
    .prepare("SELECT round, pairing FROM tournament_rounds WHERE tournament_id = ? ORDER BY round")
    .all(t.id) as Array<{ round: number; pairing: string }>;
  for (const r of rounds) {
    const pairs = JSON.parse(r.pairing) as Array<Pairing & { gameId: string | null }>;
    const unplayed = pairs.filter((p) => !p.gameId);
    if (unplayed.length > 0) {
      db.prepare("UPDATE tournaments SET current_round = ? WHERE id = ?").run(r.round, t.id);
      pairAndCreateGames(t.id, unplayed, { ...t, current_round: r.round });
      return;
    }
  }
  void next;
  if (rounds.every((r) => (JSON.parse(r.pairing) as unknown[]).length >= 0)) {
    // all rounds played
    const allGames = db
      .prepare("SELECT COUNT(*) AS c FROM games WHERE tournament_id = ? AND status = 'playing'")
      .get(t.id) as { c: number };
    if (allGames.c === 0) finishTournament(t);
  }
}

function knockoutTick(t: TournamentRow): void {
  if (!allRoundGamesDone(t)) return;
  const db = getDb();
  const rounds = db
    .prepare("SELECT round, pairing FROM tournament_rounds WHERE tournament_id = ? ORDER BY round")
    .all(t.id) as Array<{ round: number; pairing: string }>;
  const last = rounds[rounds.length - 1];
  if (!last) return;
  const pairs = JSON.parse(last.pairing) as Array<Pairing & { gameId: string | null }>;
  // winners of last round
  const winners: string[] = [];
  for (const p of pairs) {
    if (!p.gameId) continue;
    const g = db
      .prepare("SELECT winner, white_id, black_id, status FROM games WHERE id = ?")
      .get(p.gameId) as { winner: string | null; white_id: string; black_id: string; status: string } | undefined;
    if (!g || g.status !== "finished") return; // still playing
    if (g.winner === "w") winners.push(g.white_id);
    else if (g.winner === "b") winners.push(g.black_id);
  }
  if (winners.length <= 1) {
    finishTournament(t);
    return;
  }
  const nextRound = last.round + 1;
  db.prepare("UPDATE tournaments SET current_round = ? WHERE id = ?").run(nextRound, t.id);
  pairAndCreateGames(t.id, knockoutPairings(winners), { ...t, current_round: nextRound });
}
