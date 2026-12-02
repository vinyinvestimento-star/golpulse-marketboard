import { describe, expect, it } from "vitest";
import { normalizeISports, normalizeSportmonks, normalizeStats } from "@/lib/football-providers.server";

describe("provider normalization", () => {
  it("normalizes iSports live score and explicit minute, rejecting non-live and invalid rows", () => {
    const row = { matchId: 1, leagueName: "Liga", homeName: "Alpha", awayName: "Beta", homeScore: "2", awayScore: 0, status: 3, matchTime: 1_800_000_000, minute: 65 };
    const matches = normalizeISports([row, { ...row, status: -1 }, { ...row, homeScore: -1 }], 123);
    expect(matches).toHaveLength(1);
    expect(matches[0]?.elapsed).toBe(65);
    expect(matches[0]?.homeScore).toBe(2);
    expect(matches[0]?.observedAt).toBe(123);
    expect(matches[0]?.source).toBe("isports");
  });
  it("does not invent a provider minute", () => {
    const rows = normalizeISports([{ matchId: 1, leagueName: "Liga", homeName: "Alpha", awayName: "Beta", homeScore: 0, awayScore: 0, status: 1, matchTime: 1_800_000_000 }], 123);
    expect(rows[0]?.elapsed).toBeUndefined();
  });
  it("normalizes Sportmonks live fixtures and scores", () => {
    const rows = normalizeSportmonks([{
      id: 2, starting_at_timestamp: 1_800_000_000, league: { name: "Liga" },
      participants: [
        { name: "Beta", meta: { location: "away" } },
        { name: "Alpha", meta: { location: "home" } },
      ],
      scores: [
        { description: "CURRENT", score: { goals: 1, participant: "home" } },
        { description: "CURRENT", score: { goals: 0, participant: "away" } },
      ],
      state: { name: "2nd Half", developer_name: "2nd_half" },
      time: { minute: 65 },
    }], 123);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ source: "sportmonks", home: "Alpha", away: "Beta", homeScore: 1, awayScore: 0, status: 3, elapsed: 65, observedAt: 123 });
  });
  it("rejects non-live Sportmonks states and fixtures without both teams", () => {
    const rows = normalizeSportmonks([
      { id: 1, starting_at_timestamp: 1_800_000_000, participants: [{ name: "A" }, { name: "B" }], state: { developer_name: "FT" } },
      { id: 2, starting_at_timestamp: 1_800_000_000, participants: [{ name: "A" }], state: { developer_name: "1st_half" } },
    ], 123);
    expect(rows).toHaveLength(0);
  });
  it("rejects invalid statistics instead of treating missing values as measurements", () => {
    const result = normalizeStats([{ type: 14, home: "101%", away: 0 }, { type: 3, home: 5, away: 2 }, { type: 4, home: "bad", away: 0 }]);
    expect(result?.keys).toEqual(["shots"]);
    expect(result?.stats.shots).toEqual([5, 2]);
  });
});
