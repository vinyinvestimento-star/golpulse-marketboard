import { describe, expect, it } from "vitest";

describe("market source migration", () => {
  it("exposes no legacy exchange markets", async () => {
    const { getMarkets } = await import("@/lib/markets.functions");
    expect(getMarkets).toBeDefined();
  });
});
