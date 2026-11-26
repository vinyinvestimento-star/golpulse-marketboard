import { findLiveMatch, norm } from "./live";
import type { LiveMatch, Market } from "./markets.functions";

export type LiveMarketSelection = { market: Market; match: LiveMatch };

/** Finds the best currently live market for a team, fixture, or market title. */
export function findBestLiveMarket(
  query: string,
  markets: Market[],
  liveMatches: LiveMatch[],
  now: number = Date.now(),
): LiveMarketSelection | null {
  const normalizedQuery = norm(query);
  const queryTokens = [...new Set(normalizedQuery.split(" ").filter(Boolean))];
  if (!queryTokens.length) return null;

  let best: (LiveMarketSelection & { rank: number }) | null = null;
  for (const market of markets) {
    const match = findLiveMatch(market, liveMatches, now);
    if (!match) continue;

    const haystack = new Set(norm(`${market.question} ${match.home} ${match.away} ${match.league}`).split(" ").filter(Boolean));
    const overlap = queryTokens.filter((token) => haystack.has(token)).length;
    if (overlap < Math.min(2, queryTokens.length)) continue;

    const exactTitle = normalizedQuery.length > 2 && norm(market.question).includes(normalizedQuery) ? 2 : 0;
    const rank = overlap / queryTokens.length + exactTitle;
    if (
      !best ||
      rank > best.rank ||
      (rank === best.rank && market.volume24h > best.market.volume24h)
    ) {
      best = { market, match, rank };
    }
  }
  return best ? { market: best.market, match: best.match } : null;
}
