import { createServerFn } from "@tanstack/react-start";
import { fetchLiveScores, fetchPolymarketMarkets } from "./markets.server";

export type Market = {
  id: string;
  question: string;
  slug: string;
  outcomes: string[];
  prices: number[];
  spread: number;
  volume24h: number;
  volume: number;
  liquidity: number;
  date: string | null;
  gameStart: string | null;
  tokenIds: string[];
};

export type LiveMatch = {
  id: string;
  league: string;
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
  status: number;
  minute: string;
  kickoff: number;
  stats?: MatchStats;
  elapsed?: number;
  source?: "isports" | "api-football";
  homeTeamId?: number;
  awayTeamId?: number;
  observedAt?: number;
  statsObservedAt?: number;
  statKeys?: (keyof MatchStats)[];
  integrity?: { state: "verified" | "single" | "conflict" | "stale"; reasons: string[]; sources: string[] };
};

/** Pairs are [home, away]; possession in %. */
export type MatchStats = {
  possession: [number, number];
  shots: [number, number];
  shotsOnTarget: [number, number];
  attacks: [number, number];
  dangerousAttacks: [number, number];
  corners: [number, number];
};

export type ApiHealth = {
  id: "isports" | "api-football";
  name: string;
  state: "online" | "degraded" | "offline" | "unconfigured" | "limited";
  lastSuccess: number | null;
  latencyMs: number | null;
  requests: number;
  retries: number;
  failures: number;
  cacheHits: number;
  remaining: number | null;
  detail: string;
};
export type LiveScores = { configured: boolean; error?: string; matches: LiveMatch[]; providers?: ApiHealth[]; fetchedAt?: number; fallbackActive?: boolean };

export const getMarkets = createServerFn({ method: "GET" }).handler(
  async (): Promise<Market[]> => fetchPolymarketMarkets(),
);

export const getLiveScores = createServerFn({ method: "GET" }).handler(
  async (): Promise<LiveScores> => fetchLiveScores(),
);
