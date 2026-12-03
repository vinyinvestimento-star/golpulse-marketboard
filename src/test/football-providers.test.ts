import { afterEach, describe, expect, it, vi } from "vitest";
import { normalizeISports, normalizeSportmonks, normalizeStats, readSportmonks } from "@/lib/football-providers.server";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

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
  it("normalizes Sportmonks live fixtures, halftime and scores", () => {
    const rows = normalizeSportmonks([{
      id: 2, starting_at_timestamp: 1_800_000_000, league: { name: "Liga" },
      participants: [{ name: "Beta", meta: { location: "away" } }, { name: "Alpha", meta: { location: "home" } }],
      scores: [{ description: "CURRENT", score: { goals: 1, participant: "home" } }, { description: "CURRENT", score: { goals: 0, participant: "away" } }],
      state: { name: "2nd Half", developer_name: "2ND_HALF" }, time: { minute: 65 },
    }, {
      id: 3, starting_at: "2027-01-15 20:00:00",
      participants: [{ name: "Alpha", meta: { location: "home" } }, { name: "Beta", meta: { location: "away" } }],
      scores: [{ description: "CURRENT", score: { goals: 0, participant: "home" } }, { description: "CURRENT", score: { goals: 0, participant: "away" } }],
      state: { developer_name: "HT" },
    }], 123);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ source: "sportmonks", home: "Alpha", away: "Beta", homeScore: 1, awayScore: 0, status: 3, elapsed: 65, observedAt: 123 });
    expect(rows[1]).toMatchObject({ status: 2, kickoff: Date.parse("2027-01-15T20:00:00Z") });
  });
  it("rejects non-live Sportmonks states, missing teams and unconfirmed scores", () => {
    const base = { starting_at_timestamp: 1_800_000_000, state: { developer_name: "1ST_HALF" } };
    const rows = normalizeSportmonks([
      { ...base, id: 1, participants: [{ name: "A" }, { name: "B" }], state: { developer_name: "FT" } },
      { ...base, id: 2, participants: [{ name: "A" }] },
      { ...base, id: 3, participants: [{ name: "A" }, { name: "B" }] },
    ], 123);
    expect(rows).toHaveLength(0);
  });
  it("rejects invalid statistics instead of treating missing values as measurements", () => {
    const result = normalizeStats([{ type: 14, home: "101%", away: 0 }, { type: 3, home: 5, away: 2 }, { type: 4, home: "bad", away: 0 }]);
    expect(result?.keys).toEqual(["shots"]);
    expect(result?.stats.shots).toEqual([5, 2]);
  });
  it("calls Sportmonks only through the authenticated server connector", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-gateway-key");
    vi.stubEnv("UDC_SPORTMONKS_API_KEY", "test-connection-key");
    const request = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [], rate_limit: { remaining: 179 } }), { status: 200 }));
    vi.stubGlobal("fetch", request);
    await expect(readSportmonks()).resolves.toEqual([]);
    expect(String(request.mock.calls[0]?.[0])).toContain("connector-gateway.lovable.dev/udc_sportmonks/football/livescores/inplay");
    expect(request.mock.calls[0]?.[1]?.headers).toMatchObject({ Authorization: "Bearer test-gateway-key", "X-Connection-Api-Key": "test-connection-key" });
  });
});
