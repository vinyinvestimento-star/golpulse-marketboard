import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("Cloudbet Feed adapter", () => {
  it("normalizes soccer events and enabled decimal odds", async () => {
    vi.stubEnv("CLOUDBET_API_KEY", "test-secret");
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ events: [{
      id: 123, name: "Home v Away", status: "TRADING_LIVE",
      home: { name: "Home FC" }, away: { name: "Away FC" },
      competition: { name: "Test League" }, startTime: "2026-12-03T18:00:00Z",
      markets: { "soccer.matchOdds": { submarkets: { "period=ft": { selections: [
        { outcome: "home", params: "", price: 1.8, probability: 0.55, status: "SELECTION_ENABLED", side: "BACK" },
        { outcome: "away", params: "", price: 2.1, probability: 0.45, status: "SELECTION_ENABLED", side: "BACK" },
        { outcome: "draw", params: "", price: 3.2, status: "SELECTION_SUSPENDED", side: "BACK" },
      ] } } } },
    }] }));
    vi.stubGlobal("fetch", fetchMock);
    const { fetchCloudbetFeed } = await import("@/lib/cloudbet.server");
    const result = await fetchCloudbetFeed();
    expect(result.configured).toBe(true);
    expect(result.events).toHaveLength(1);
    expect(result.events[0]?.phase).toBe("AO VIVO");
    expect(result.events[0]?.selections.map((x) => x.price)).toEqual([1.8, 2.1]);
    expect(fetchMock.mock.calls[0]?.[0]).toContain("markets=soccer.matchOdds");
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({ "X-API-Key": "test-secret" });
  });

  it("does not expose or call the feed without a server secret", async () => {
    vi.stubEnv("CLOUDBET_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { fetchCloudbetFeed } = await import("@/lib/cloudbet.server");
    const result = await fetchCloudbetFeed();
    expect(result.configured).toBe(false);
    expect(result.events).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps unsupported event states out of pre-live and live classifications", async () => {
    vi.stubEnv("CLOUDBET_API_KEY", "test-secret");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ events: [{
      id: 456, status: "SUSPENDED", home: { name: "A" }, away: { name: "B" }, markets: {},
    }] })));
    const { fetchCloudbetFeed } = await import("@/lib/cloudbet.server");
    const result = await fetchCloudbetFeed();
    expect(result.events[0]?.phase).toBe("INDISPONÍVEL");
  });
});
