import { queryOptions } from "@tanstack/react-query";
import { getOddsLeagues, getPreliveOdds } from "./prelive-odds.functions";
import { ODDS_CACHE_MS } from "./prelive-odds";

export const oddsLeaguesQuery = queryOptions({ queryKey: ["odds", "leagues"], queryFn: () => getOddsLeagues(), staleTime: 6 * 60 * 60_000 });
export const preliveOddsQuery = (league: string) => queryOptions({ queryKey: ["odds", "prelive", league], queryFn: () => getPreliveOdds({ data: { league } }), staleTime: ODDS_CACHE_MS, retry: false });