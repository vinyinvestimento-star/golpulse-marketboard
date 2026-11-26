import { describe, expect, it } from "vitest";

import { findLiveMatch, norm, parseKickoff } from "@/lib/live";
import type { LiveMatch } from "@/lib/markets.functions";

const at = (h: number, mi = 0) => Date.UTC(2026, 10, 26, h, mi);
const now = at(1, 30);

const live: LiveMatch[] = [
  { id: "1", league: "Argentine Division 1", home: "Boca Juniors", away: "Independiente Rivadavia", homeScore: 2, awayScore: 0, status: 3, minute: "2º tempo", kickoff: at(0, 0) },
  { id: "2", league: "Primera Division Liga MX", home: "Toluca", away: "Atlas FC", homeScore: 0, awayScore: 0, status: 1, minute: "1º tempo", kickoff: at(1, 0) },
  { id: "3", league: "Liga Pro Ecuador", home: "Barcelona SC (ECU)", away: "Independiente del Valle", homeScore: 1, awayScore: 1, status: 3, minute: "2º tempo", kickoff: at(0, 30) },
  { id: "4", league: "Brazil Serie A", home: "Atletico Mineiro", away: "Corinthians Paulista (SP)", homeScore: 1, awayScore: 1, status: 1, minute: "1º tempo", kickoff: at(23, 0) - 86400000 },
];

const market = (question: string, gameStart: string | null = null) => ({ question, gameStart });

describe("live-only filter", () => {
  it("keeps a market naming both teams of a live match", () => {
    const m = market("CA Boca Juniors vs. CS Independiente Rivadavia: O/U 2.5", "2026-11-26 00:00:00+00");
    expect(findLiveMatch(m, live, now)?.id).toBe("1");
  });

  it("keeps a single-team market whose kickoff already passed", () => {
    const m = market("Will Deportivo Toluca FC win on 2026-11-25?", "2026-11-26 01:00:00+00");
    expect(findLiveMatch(m, live, now)?.id).toBe("2");
  });

  it("keeps a market whose team name is written differently than in iSports", () => {
    const m = market("Will CA Mineiro win on 2026-11-25?", "2026-11-25 23:00:00+00");
    expect(findLiveMatch(m, live, now)?.id).toBe("4");
  });

  it("drops a single-team market whose kickoff is still ahead", () => {
    const m = market("Will Atlas FC win on 2026-11-26?", "2026-11-26 18:00:00+00");
    expect(findLiveMatch(m, live, now)).toBeNull();
  });

  it("drops season-long markets even when the team is playing live", () => {
    const m = market("Will Boca Juniors win the 2026-27 UEFA Champions League Championship?");
    expect(findLiveMatch(m, live, now)).toBeNull();
  });

  it("drops markets whose teams are not playing live", () => {
    const m = market("Will Liverpool win the 2026-27 English Premier League Championship?");
    expect(findLiveMatch(m, live, now)).toBeNull();
  });

  it("does not bind a market to a live match that only shares one word", () => {
    const m = market("Independiente Santa Fe vs. Once Caldas: O/U 2.5", "2026-11-26 01:00:00+00");
    expect(findLiveMatch(m, live, now)).toBeNull();
  });

  it("reads kickoff times with and without a timezone offset", () => {
    expect(parseKickoff("2026-11-26 01:00:00+00")).toBe(at(1, 0));
    expect(parseKickoff("2026-11-26T01:00:00Z")).toBe(at(1, 0));
    expect(parseKickoff("2026-11-26 01:00:00-03")).toBe(at(4, 0));
    expect(parseKickoff(null)).toBeNull();
  });

  it("ignores team suffixes when comparing names", () => {
    expect(norm("SC Corinthians Paulista")).toBe("corinthians paulista");
    expect(norm("CA Mineiro")).toBe("mineiro");
  });
});
