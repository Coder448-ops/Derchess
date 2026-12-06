import { describe, it, expect } from "vitest";
import { Chess } from "chess.js";
import { OPENINGS, matchOpening, openingsList } from "@/lib/openings/book";

describe("opening book", () => {
  it("is non-trivial; shared ECO codes belong to the same opening family", () => {
    expect(OPENINGS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(OPENINGS.map((o) => o.eco)).size).toBeGreaterThanOrEqual(40);
    const byEco = new Map<string, Set<string>>();
    for (const o of OPENINGS) {
      byEco.set(o.eco, (byEco.get(o.eco) ?? new Set()).add(o.family));
    }
    for (const [eco, families] of byEco) {
      expect(families.size, `ECO ${eco} spans families: ${[...families].join(", ")}`).toBe(1);
    }
  });

  it("every entry has a name and non-empty SAN moves", () => {
    for (const o of OPENINGS) {
      expect(o.name.length).toBeGreaterThan(2);
      expect(o.moves.length).toBeGreaterThan(0);
      expect(o.family.length).toBeGreaterThan(2);
    }
  });

  it("SAN moves are legal from the start position", () => {
    for (const o of OPENINGS) {
      const c = new Chess();
      for (const san of o.moves) {
        const m = c.move(san);
        expect(m, `${o.eco} move ${san}`).toBeTruthy();
      }
    }
  });

  it("ECO codes look like A00–E99", () => {
    for (const o of OPENINGS) {
      expect(o.eco).toMatch(/^[A-E]\d{2}$/);
    }
  });

  it("matchOpening identifies a known line", () => {
    const m = matchOpening(["e4", "e5", "Nf3", "Nc6", "Bb5"]);
    expect(m.eco).toBe("C60");
    expect(m.name).toBeTruthy();
  });

  it("openingsList exposes book entries", () => {
    const list = openingsList();
    expect(list.length).toBeGreaterThanOrEqual(30);
    expect(list[0]).toHaveProperty("eco");
  });
});
