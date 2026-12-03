import { describe, expect, it } from "vitest";
import { retainUncoveredMatches } from "@/lib/football-live.server";
import { signalBlockReasons } from "@/lib/football-integrity";
import type { LiveMatch } from "@/lib/markets.functions";

const now = 1_800_000_000_000;
const match = (changes: Partial<LiveMatch> = {}): LiveMatch => ({
  id: "1", league: "Liga", home: "Alpha FC", away: "Beta FC", homeScore: 1, awayScore: 0,
  kickoff: now - 1_800_000, status: 1, minute: "30′", elapsed: 30, observedAt: now, source: "isports", ...changes,
});

describe("limited fallback coverage", () => {
  it("retains uncovered iSports fixtures as blocked and does not duplicate a Sportmonks fallback", () => {
    const fallback = match({ id: "sm:2", source: "sportmonks", integrity: { state: "single", reasons: [], sources: ["sportmonks"] } });
    const uncovered = match({ id: "3", home: "Gamma FC", away: "Delta FC" });
    const result = retainUncoveredMatches([fallback], [match(), uncovered]);
    expect(result).toHaveLength(2);
    expect(result[0]?.id).toBe("sm:2");
    expect(result[1]?.id).toBe("3");
    expect(result[1]?.integrity?.state).toBe("stale");
    expect(signalBlockReasons(90, result[1], now)).not.toHaveLength(0);
  });
});
