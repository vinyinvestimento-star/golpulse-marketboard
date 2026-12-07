import { z } from "zod";

export const ODDS_CACHE_MS = 15 * 60_000;
export const leagueSchema = z.object({ key: z.string().regex(/^soccer_[a-z0-9_]+$/), title: z.string(), active: z.boolean(), has_outrights: z.boolean() });
export type OddsLeague = z.infer<typeof leagueSchema>;
export const oddsEventSchema = z.object({
  id: z.string(), sport_key: z.string(), commence_time: z.string().datetime(), home_team: z.string(), away_team: z.string(),
  bookmakers: z.array(z.object({ key: z.string(), title: z.string(), last_update: z.string().datetime(), markets: z.array(z.object({
    key: z.string(), last_update: z.string().datetime().optional(),
    outcomes: z.array(z.object({ name: z.string(), price: z.number().finite().gt(1) })),
  })) })),
});
export type OddsEvent = z.infer<typeof oddsEventSchema>;
export type OddsResponse<T> = { data: T[]; fetchedAt: number | null; cached: boolean; stale: boolean; remaining: number | null; error?: string };

/** Only scheduled events with actual, complete three-way prices are displayed. */
export function upcomingOdds(events: OddsEvent[], now: number): OddsEvent[] {
  const unique = new Map<string, OddsEvent>();
  for (const event of events) {
    if (Date.parse(event.commence_time) <= now || event.home_team === event.away_team) continue;
    const bookmakers = event.bookmakers.map((book) => ({ ...book, markets: book.markets.filter((market) =>
      market.key === "h2h" && market.outcomes.length === 3 &&
      [event.home_team, event.away_team, "Draw"].every((name) => market.outcomes.some((pick) => pick.name === name)),
    ) })).filter((book) => book.markets.length > 0);
    if (bookmakers.length) unique.set(event.id, { ...event, bookmakers });
  }
  return [...unique.values()].sort((a, b) => Date.parse(a.commence_time) - Date.parse(b.commence_time));
}