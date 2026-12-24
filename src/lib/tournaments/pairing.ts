/** Tournament pairing algorithms (pure functions — unit tested). */

export interface PlayerRow {
  userId: string;
  score: number;
  opponents: string[]; // already played
}

export interface Pairing {
  white: string;
  black: string;
}

/** Simple Dutch-style Swiss pairing by score groups, avoiding repeat pairings. */
export function swissPair(players: PlayerRow[], round: number): Pairing[] {
  const sorted = [...players].sort((a, b) => b.score - a.score || a.userId.localeCompare(b.userId));
  const paired: Pairing[] = [];
  const bye: string[] = [];
  const used = new Set<string>();

  for (let i = 0; i < sorted.length; i++) {
    if (used.has(sorted[i].userId)) continue;
    const p = sorted[i];
    // find nearest-score opponent not yet played
    let opponent: PlayerRow | null = null;
    for (let j = 0; j < sorted.length; j++) {
      if (i === j) continue;
      const q = sorted[j];
      if (used.has(q.userId)) continue;
      if (p.opponents.includes(q.userId)) continue;
      opponent = q;
      break;
    }
    if (!opponent) {
      // allow rematch only if nobody else is available
      for (let j = 0; j < sorted.length; j++) {
        if (i === j) continue;
        const q = sorted[j];
        if (used.has(q.userId)) continue;
        opponent = q;
        break;
      }
    }
    if (!opponent) {
      bye.push(p.userId);
      used.add(p.userId);
      continue;
    }
    used.add(p.userId);
    used.add(opponent.userId);
    // alternate colors by score parity & round for fairness
    const flip = (sorted.indexOf(p) + round) % 2 === 0;
    if (flip) paired.push({ white: p.userId, black: opponent.userId });
    else paired.push({ white: opponent.userId, black: p.userId });
  }
  return paired;
}

/** Round-robin Berger tables (circle method). Returns rounds of pairings. */
export function roundRobinPairings(playerIds: string[]): Pairing[][] {
  const ids = [...playerIds];
  if (ids.length % 2 === 1) ids.push("__BYE__");
  const n = ids.length;
  const rounds: Pairing[][] = [];
  const arr = [...ids];
  for (let r = 0; r < n - 1; r++) {
    const roundPairs: Pairing[] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      if (a === "__BYE__" || b === "__BYE__") continue;
      // alternate home/away by round
      if ((r + i) % 2 === 0) roundPairs.push({ white: a, black: b });
      else roundPairs.push({ white: b, black: a });
    }
    rounds.push(roundPairs);
    // rotate all but first
    arr.splice(1, 0, arr.pop()!);
  }
  return rounds;
}

/** Knockout bracket seeding: seed 1 vs last, 2 vs second-last, etc. */
export function knockoutPairings(seeds: string[]): Pairing[] {
  const pairs: Pairing[] = [];
  let lo = 0;
  let hi = seeds.length - 1;
  while (lo < hi) {
    pairs.push({ white: seeds[lo], black: seeds[hi] });
    lo++;
    hi--;
  }
  return pairs;
}

/** Arena pairing: match players with similar scores who are not paired yet. */
export function arenaPairings(
  players: Array<{ userId: string; score: number; busy: boolean; opponents: string[] }>,
  maxPairs = 10
): Pairing[] {
  const avail = players
    .filter((p) => !p.busy)
    .sort((a, b) => b.score - a.score);
  const pairs: Pairing[] = [];
  const used = new Set<string>();
  for (let i = 0; i < avail.length && pairs.length < maxPairs; i++) {
    if (used.has(avail[i].userId)) continue;
    for (let j = i + 1; j < avail.length; j++) {
      if (used.has(avail[j].userId)) continue;
      if (avail[i].opponents.includes(avail[j].userId)) continue;
      // small score window (arena): pair nearby scores
      if (Math.abs(avail[i].score - avail[j].score) > 3) continue;
      used.add(avail[i].userId);
      used.add(avail[j].userId);
      const flip = Math.random() < 0.5;
      pairs.push(
        flip
          ? { white: avail[i].userId, black: avail[j].userId }
          : { white: avail[j].userId, black: avail[i].userId }
      );
      break;
    }
  }
  return pairs;
}

/** Buchholz tie-break: sum of opponents' scores. */
export function buchholz(
  opponents: string[],
  scores: Map<string, number>
): number {
  let sum = 0;
  for (const o of opponents) sum += scores.get(o) ?? 0;
  return sum;
}
