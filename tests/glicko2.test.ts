import { describe, it, expect } from "vitest";
import { glicko2Update } from "@/lib/rating/glicko2";

describe("glicko2", () => {
  it("raises rating after a win vs equal opponent", () => {
    const before = { rating: 1500, rd: 200, volatility: 0.06 };
    const after = glicko2Update(before, [
      { score: 1, opponent: { rating: 1500, rd: 200, volatility: 0.06 } },
    ]);
    expect(after.rating).toBeGreaterThan(1500);
    expect(after.rd).toBeLessThan(200);
  });

  it("lowers rating after a loss", () => {
    const before = { rating: 1500, rd: 200, volatility: 0.06 };
    const after = glicko2Update(before, [
      { score: 0, opponent: { rating: 1500, rd: 200, volatility: 0.06 } },
    ]);
    expect(after.rating).toBeLessThan(1500);
  });

  it("draw vs equal leaves rating nearly unchanged", () => {
    const before = { rating: 1500, rd: 200, volatility: 0.06 };
    const after = glicko2Update(before, [
      { score: 0.5, opponent: { rating: 1500, rd: 200, volatility: 0.06 } },
    ]);
    expect(Math.abs(after.rating - 1500)).toBeLessThan(1);
  });

  it("beating a much stronger opponent gains more than beating an equal one", () => {
    const base = { rating: 1500, rd: 200, volatility: 0.06 };
    const vsEqual = glicko2Update(base, [
      { score: 1, opponent: { rating: 1500, rd: 200, volatility: 0.06 } },
    ]);
    const vsStrong = glicko2Update(base, [
      { score: 1, opponent: { rating: 1800, rd: 200, volatility: 0.06 } },
    ]);
    expect(vsStrong.rating - 1500).toBeGreaterThan(vsEqual.rating - 1500);
  });
});
