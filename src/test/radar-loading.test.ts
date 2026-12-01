import { describe, expect, it } from "vitest";
import { loadRadarSnapshot, type RadarSnapshot } from "@/lib/radar-loading";
import type { LiveMatch, Market } from "@/lib/markets.functions";

const match: LiveMatch = { id: "1", league: "Liga", home: "Alpha FC", away: "Beta FC", homeScore: 1, awayScore: 0, status: 1, minute: "1º tempo", kickoff: Date.now() };
const market: Market = { id: "2", question: "Alpha FC vs. Beta FC", slug: "alpha-beta", outcomes: ["Yes", "No"], prices: [0.6, 0.4], spread: 0.02, volume24h: 1000, volume: 2000, liquidity: 500, date: null, gameStart: new Date(match.kickoff).toISOString(), tokenIds: [] };
const previous: RadarSnapshot = { rows: [{ m: market, lm: match }], live: { configured: true, matches: [match] } };
const disconnected = async (): Promise<never> => { throw new TypeError("Failed to fetch"); };

describe("Radar connection recovery", () => {
  it("keeps the last matches and markets when the market request fails", async () => {
    const result = await loadRadarSnapshot(disconnected, async () => previous.live, previous);
    expect(result.rows[0]?.m.id).toBe("2");
    expect(result.live.matches[0]?.homeScore).toBe(1);
    expect(result.connectionError).toBeDefined();
  });
  it("keeps the last snapshot when the livescore request fails", async () => {
    const result = await loadRadarSnapshot(async () => [market], disconnected, previous);
    expect(result.rows[0]?.m).toEqual(market);
    expect(result.rows[0]?.lm.integrity?.state).toBe("stale");
    expect(result.live.matches[0]?.integrity?.state).toBe("stale");
    expect(result.connectionError).toBeDefined();
  });
  it("returns a recoverable empty state on an initial connection failure", async () => {
    const result = await loadRadarSnapshot(disconnected, disconnected);
    expect(result.rows).toEqual([]);
    expect(result.live.matches).toEqual([]);
    expect(result.connectionError).toBeDefined();
  });
  it("clears the warning and reads fresh scores after reconnection", async () => {
    const result = await loadRadarSnapshot(async () => [market], async () => ({ configured: true, matches: [{ ...match, homeScore: 2 }] }), { ...previous, connectionError: "offline" });
    expect(result.connectionError).toBeUndefined();
    expect(result.rows[0]?.lm.homeScore).toBe(2);
  });
});