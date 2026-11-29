import { describe, expect, it } from "vitest";
import { analyze as analyze2, dominance, simulateEntry } from "@/lib/scoring";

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


describe("domínio em campo", () => {
  const z: [number, number] = [0, 0];
  const st = (da: [number, number]) => ({ possession: [50, 50] as [number, number], shots: z, shotsOnTarget: z, attacks: z, dangerousAttacks: da, corners: z });
  it("equilibrado vale 0, 80%+ vale 1", () => {
    expect(dominance(st([10, 10]))).toBe(0);
    expect(dominance(st([80, 20]))).toBe(1);
  });
  it("adiciona critério com peso 15 quando há estatísticas", () => {
    const m = { id: "1", question: "q", slug: "s", outcomes: ["Yes", "No"], prices: [0.6, 0.4], spread: 0.01, volume24h: 1000, volume: 1000, liquidity: 1000, date: null, gameStart: null, tokenIds: [] };
    expect(analyze2(m).criteria).toHaveLength(4);
    const c = analyze2(m, st([80, 20])).criteria;
    expect(c.find((x) => x.label === "Domínio em campo")?.weight).toBe(15);
    expect(c.reduce((t, x) => t + x.weight, 0)).toBe(100);
  });
});
