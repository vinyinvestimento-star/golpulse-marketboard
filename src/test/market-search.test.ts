import { describe, expect, it } from "vitest";
import { findBestLiveMarket } from "@/lib/market-search";
import type { LiveMatch, Market } from "@/lib/markets.functions";

const now = Date.parse("2026-11-26T01:30:00Z");
const live: LiveMatch[] = [{
  id: "live-1", league: "Copa Argentina", home: "Boca Juniors", away: "Independiente Rivadavia",
  homeScore: 2, awayScore: 0, status: 3, minute: "2º tempo", kickoff: Date.parse("2026-11-25T23:00:00Z"),
}];

function market(id: string, question: string, volume24h = 1000): Market {
  return {
    id, question, slug: id, outcomes: ["Yes", "No"], prices: [0.6, 0.4], spread: 0.01,
    volume24h, volume: 5000, liquidity: 30000, date: "2026-11-25 23:00:00+00",
    gameStart: "2026-11-25 23:00:00+00", tokenIds: [],
  };
}

const markets = [
  market("ou", "CA Boca Juniors vs. CS Independiente Rivadavia: O/U 2.5", 4000),
  market("winner", "Will CA Boca Juniors win on 2026-11-25?", 2000),
];

describe("live market selection for summaries", () => {
  it("finds a market from the two team names", () => {
    expect(findBestLiveMarket("Boca Juniors x Independiente Rivadavia", markets, live, now)?.match.id).toBe("live-1");
  });

  it("selects the requested market title instead of another market for the same match", () => {
    expect(findBestLiveMarket("Will CA Boca Juniors win on 2026-11-25?", markets, live, now)?.market.id).toBe("winner");
  });

  it("does not select a market when no matching match is live", () => {
    expect(findBestLiveMarket("Palmeiras x Flamengo", markets, live, now)).toBeNull();
  });
});
