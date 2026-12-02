import { describe, expect, it } from "vitest";
import { isFresh, signalBlockReasons } from "@/lib/football-integrity";
import { analyzeLive } from "@/lib/scoring";
import type { LiveMatch, Market, MatchStats } from "@/lib/markets.functions";

const now = 1_800_000_000_000;
const match = (changes: Partial<LiveMatch> = {}): LiveMatch => ({ id: "1", league: "Liga", home: "Alpha FC", away: "Beta FC", homeScore: 1, awayScore: 0, kickoff: now - 1_800_000, status: 1, minute: "30′", elapsed: 30, observedAt: now, source: "isports", ...changes });
const stats: MatchStats = { possession: [60, 40], shots: [8, 4], shotsOnTarget: [4, 2], attacks: [50, 30], dangerousAttacks: [30, 10], corners: [3, 1] };
const market: Market = { id: "m", question: "Alpha FC vs Beta FC", slug: "m", outcomes: ["Yes", "No"], prices: [0.6, 0.4], liquidity: 200_000, volume24h: 100_000, volume: 100_000, spread: 0, date: null, gameStart: null, tokenIds: [] };

describe("iSports data safety rules", () => {
  it("requires score 70: blocks 69 and allows 70 with fresh data", () => {
    expect(signalBlockReasons(69, match(), now)).not.toHaveLength(0);
    expect(signalBlockReasons(70, match(), now)).toEqual([]);
  });
  it("blocks data older than 120 seconds", () => {
    expect(isFresh(match({ observedAt: now - 120_000 }), now)).toBe(true);
    expect(signalBlockReasons(90, match({ observedAt: now - 120_001 }), now)).not.toHaveLength(0);
  });
  it("blocks stale statistics even with fresh scores", () => {
    expect(isFresh(match({ stats, statsObservedAt: now - 120_001 }), now)).toBe(false);
  });
  it("analyzes the single iSports feed without claiming cross-provider verification", () => {
    const analysis = analyzeLive(market, match(), now);
    expect(analysis.score).toBe(100);
    expect(analysis.signalEligible).toBe(true);
  });
  it("does not merge senior, youth and women's fixtures", () => {
    expect(match().home).not.toBe(match({ home: "Alpha FC U21" }).home);
    expect(match().home).not.toBe(match({ home: "Alpha FC (Women)" }).home);
  });
  it("blocks a stalled provider clock", () => {
    expect(signalBlockReasons(90, match({ integrity: { state: "stale", reasons: ["clock"], sources: ["isports"] } }), now)).not.toHaveLength(0);
  });
});
