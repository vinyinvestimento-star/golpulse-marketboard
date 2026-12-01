import { describe, expect, it } from "vitest";
import { dataConflicts, isFresh, reconcileSources, sameFixture, signalBlockReasons } from "@/lib/football-integrity";
import { analyzeLive } from "@/lib/scoring";
import type { LiveMatch, Market, MatchStats } from "@/lib/markets.functions";

const now = 1_800_000_000_000;
const match = (changes: Partial<LiveMatch> = {}): LiveMatch => ({ id: "1", league: "Liga", home: "Alpha FC", away: "Beta FC", homeScore: 1, awayScore: 0, kickoff: now - 1_800_000, status: 1, minute: "30′", elapsed: 30, observedAt: now, source: "isports", ...changes });
const stats: MatchStats = { possession: [60, 40], shots: [8, 4], shotsOnTarget: [4, 2], attacks: [50, 30], dangerousAttacks: [30, 10], corners: [3, 1] };
const market: Market = { id: "m", question: "Alpha FC vs Beta FC", slug: "m", outcomes: ["Yes", "No"], prices: [0.6, 0.4], liquidity: 200_000, volume24h: 100_000, volume: 100_000, spread: 0, date: null, gameStart: null, tokenIds: [] };

describe("football safety rules", () => {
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
  it("blocks conflicting score data without changing the analytical score", () => {
    const matches = reconcileSources([match()], [match({ id: "af:2", source: "api-football", awayScore: 1 })], now);
    const analysis = analyzeLive(market, matches[0], now);
    expect(analysis.score).toBe(100);
    expect(analysis.verdict).toBe("Bloqueado");
    expect(analysis.signalEligible).toBe(false);
  });
  it("detects minutes diverging by more than 3", () => {
    expect(dataConflicts(match(), match({ elapsed: 33 }))).toEqual([]);
    expect(dataConflicts(match(), match({ elapsed: 34 }))).not.toHaveLength(0);
  });
  it("cross-checks available statistics", () => {
    expect(dataConflicts(match({ stats }), match({ stats: { ...stats, shotsOnTarget: [7, 2] } }))).not.toHaveLength(0);
  });
  it("deduplicates independent providers and keeps the primary source", () => {
    const matches = reconcileSources([match()], [match({ id: "af:2", source: "api-football" })], now);
    expect(matches).toHaveLength(1);
    expect(matches[0]?.source).toBe("isports");
    expect(matches[0]?.integrity?.state).toBe("verified");
  });
  it("uses fresh fallback instead of stale primary and preserves the primary ID", () => {
    const matches = reconcileSources([match({ observedAt: now - 130_000 })], [match({ id: "af:2", source: "api-football", homeScore: 2 })], now);
    expect(matches).toHaveLength(1);
    expect(matches[0]?.source).toBe("api-football");
    expect(matches[0]?.id).toBe("1");
    expect(matches[0]?.homeScore).toBe(2);
    expect(signalBlockReasons(90, matches[0], now)).toEqual([]);
  });
  it("does not merge senior, youth and women's fixtures", () => {
    expect(sameFixture(match(), match({ home: "Alpha FC U21" }))).toBe(false);
    expect(sameFixture(match(), match({ home: "Alpha FC (Women)" }))).toBe(false);
  });
  it("blocks a stalled provider clock", () => {
    expect(signalBlockReasons(90, match({ integrity: { state: "stale", reasons: ["clock"], sources: ["isports"] } }), now)).not.toHaveLength(0);
  });
});