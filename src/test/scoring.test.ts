import { describe, expect, it } from "vitest";
import { simulateEntry } from "@/lib/scoring";

describe("simulateEntry", () => {
  it("$10 at 40¢ buys 25 shares, profit $15, loss $10", () => {
    const s = simulateEntry(10, 0.4)!;
    expect(s.shares).toBeCloseTo(25);
    expect(s.profit).toBeCloseTo(15);
    expect(s.loss).toBe(10);
    expect(s.odd).toBeCloseTo(2.5);
  });
  it("rejects zero stake or invalid price", () => {
    expect(simulateEntry(0, 0.5)).toBeNull();
    expect(simulateEntry(10, 1)).toBeNull();
  });
});
