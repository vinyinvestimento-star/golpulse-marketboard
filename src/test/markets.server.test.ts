import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start/server", () => {
  const request = new Request("https://app.test/radar");
  return { getRequest: () => request };
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

const rawMarket = (id: number) => ({
  id: String(id), question: `Market ${id}`, slug: `market-${id}`,
  outcomes: '["Yes","No"]', outcomePrices: '["0.6","0.4"]',
});

describe("complete football market retrieval", () => {
  it("includes a live fixture market beyond the first 100 and first page", async () => {
    const first = Array.from({ length: 100 }, (_, i) => rawMarket(i));
    const fixture = { ...rawMarket(100), question: "FC Universitatea Cluj vs. Sepsi OSK: O/U 2.5" };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ events: [{ markets: first }], next_cursor: "page-2" }))
      .mockResolvedValueOnce(Response.json({ events: [{ markets: [fixture] }] }));
    vi.stubGlobal("fetch", fetchMock);
    const { fetchPolymarketMarkets } = await import("@/lib/markets.server");
    const markets = await fetchPolymarketMarkets();
    expect(markets).toHaveLength(101);
    expect(markets.find((m) => m.id === "100")?.question).toBe(fixture.question);
    expect(fetchMock.mock.calls[1]?.[0]).toContain("after_cursor=page-2");
    expect(fetchMock.mock.calls[0]?.[0]).toContain("live=true");
  });

  it("deduplicates markets repeated between pages", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(Response.json({ events: [{ markets: Array.from({ length: 100 }, (_, i) => rawMarket(i)) }], next_cursor: "page-2" }))
      .mockResolvedValueOnce(Response.json({ events: [{ markets: [rawMarket(99), rawMarket(100)] }], next_cursor: null })));
    const { fetchPolymarketMarkets } = await import("@/lib/markets.server");
    const markets = await fetchPolymarketMarkets();
    expect(markets).toHaveLength(101);
    expect(markets.filter((m) => m.id === "99")).toHaveLength(1);
  });

  it("shares simultaneous requests and reuses the completed cache", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ events: [{ markets: [rawMarket(1)] }], next_cursor: null }));
    vi.stubGlobal("fetch", fetchMock);
    const { fetchPolymarketMarkets } = await import("@/lib/markets.server");
    const [first, second] = await Promise.all([fetchPolymarketMarkets(), fetchPolymarketMarkets()]);
    expect(first).toEqual(second);
    expect(await fetchPolymarketMarkets()).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("excludes closed and inactive markets without hiding open markets", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ events: [{ markets: [
      rawMarket(1), { ...rawMarket(2), closed: true }, { ...rawMarket(3), active: false },
    ] }] })));
    const { fetchPolymarketMarkets } = await import("@/lib/markets.server");
    expect((await fetchPolymarketMarkets()).map((m) => m.id)).toEqual(["1"]);
  });
});