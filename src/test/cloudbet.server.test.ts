import { describe, expect, it } from "vitest";
import { parseEventOdds, priceLine, type CbEvent } from "../lib/cloudbet";

describe("Cloudbet odds parser", () => {
  it("calculates fair odds and margin from decimal prices", () => {
    const result = priceLine([{ label: "Casa", price: 2 }, { label: "Fora", price: 2 }]);
    expect(result?.margin).toBe(0);
    expect(result?.picks[0]?.fair).toBe(2);
    expect(result?.picks[0]?.ev).toBe(0);
  });

  it("parses enabled 1X2 and totals selections from Cloudbet event", () => {
    const event: CbEvent = {
      id: 123, name: "Time A v Time B", status: "TRADING",
      markets: {
        "soccer.match_odds": { submarkets: { "period=ft": { selections: [
          { outcome: "home", params: "", price: 2, status: "SELECTION_ENABLED" },
          { outcome: "draw", params: "", price: 3.2, status: "SELECTION_ENABLED" },
          { outcome: "away", params: "", price: 4, status: "SELECTION_ENABLED" },
          { outcome: "home", params: "", price: 1.5, status: "SELECTION_DISABLED" },
        ] } } },
        "soccer.total_goals": { submarkets: { "period=ft": { selections: [
          { outcome: "over", params: "total=2.5", price: 1.9, status: "SELECTION_ENABLED" },
          { outcome: "under", params: "total=2.5", price: 1.9, status: "SELECTION_ENABLED" },
        ] } } },
      },
    };
    const result = parseEventOdds(event, 1000);
    expect(result.eventId).toBe(123);
    expect(result.lines.map((line) => line.key)).toEqual(["1x2", "goals"]);
    expect(result.lines[0]?.picks).toHaveLength(3);
    expect(result.lines[1]?.picks).toHaveLength(2);
  });
});
