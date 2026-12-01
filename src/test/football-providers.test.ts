import { describe, expect, it } from "vitest";
import { normalizeFootball, normalizeFootballStats, normalizeISports, normalizeStats } from "@/lib/football-providers.server";

describe("provider normalization", () => {
  it("normalizes iSports live score and explicit minute, rejecting non-live and invalid rows", () => {
    const row = { matchId: 1, leagueName: "Liga", homeName: "Alpha", awayName: "Beta", homeScore: "2", awayScore: 0, status: 3, matchTime: 1_800_000_000, minute: 65 };
    const matches = normalizeISports([row, { ...row, status: -1 }, { ...row, homeScore: -1 }], 123);
    expect(matches).toHaveLength(1);
    expect(matches[0]?.elapsed).toBe(65);
    expect(matches[0]?.homeScore).toBe(2);
    expect(matches[0]?.observedAt).toBe(123);
  });
  it("does not invent a provider minute", () => {
    const rows = normalizeISports([{ matchId: 1, leagueName: "Liga", homeName: "Alpha", awayName: "Beta", homeScore: 0, awayScore: 0, status: 1, matchTime: 1_800_000_000 }], 123);
    expect(rows[0]?.elapsed).toBeUndefined();
  });
  it("normalizes API-Football independently", () => {
    const matches = normalizeFootball([{ fixture: { id: 2, timestamp: 1_800_000_000, status: { short: "2H", elapsed: 65 } }, league: { name: "Liga" }, teams: { home: { id: 10, name: "Alpha" }, away: { id: 20, name: "Beta" } }, goals: { home: 2, away: 0 } }], 123);
    expect(matches[0]?.source).toBe("api-football");
    expect(matches[0]?.status).toBe(3);
    expect(matches[0]?.elapsed).toBe(65);
  });
  it("rejects invalid statistics instead of treating missing values as measurements", () => {
    const result = normalizeStats([{ type: 14, home: "101%", away: 0 }, { type: 3, home: 5, away: 2 }, { type: 4, home: "bad", away: 0 }]);
    expect(result?.keys).toEqual(["shots"]);
    expect(result?.stats.shots).toEqual([5, 2]);
  });
  it("orders stats by team ID even when the provider returns away first", () => {
    const rows = [{ team: { id: 20 }, statistics: [{ type: "Ball Possession", value: "40%" }] }, { team: { id: 10 }, statistics: [{ type: "Ball Possession", value: "60%" }] }];
    expect(normalizeFootballStats(rows, 10, 20)?.stats.possession).toEqual([60, 40]);
  });
});