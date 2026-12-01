import { fetchMultiApiLiveScores } from "./football-live.server";
import type { LiveScores, Market, MatchStats } from "./markets.functions";

function parseArr(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === "string") {
    try {
      const a = JSON.parse(v);
      return Array.isArray(a) ? a.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

const MARKET_PAGE_SIZE = 50;
let marketCache: { at: number; value: Market[] } | undefined;
let marketsInFlight: Promise<Market[]> | undefined;

async function fetchAllMarketPages(): Promise<Market[]> {
  const raw = new Map<string, Record<string, unknown>>();
  let cursor: string | null = null;
  do {
    const after = cursor ? `&after_cursor=${encodeURIComponent(cursor)}` : "";
    const res = await fetch(
      `https://gamma-api.polymarket.com/events/keyset?closed=false&active=true&live=true&tag_id=100350&limit=${MARKET_PAGE_SIZE}&order=id&ascending=true${after}`,
    );
    if (!res.ok) throw new Error(`Polymarket ${res.status}`);
    const page = (await res.json()) as { events: { markets?: Record<string, unknown>[] }[]; next_cursor?: string | null };
    for (const event of page.events) {
      for (const m of event.markets ?? []) {
        if (m["closed"] === true || m["active"] === false) continue;
        raw.set(String(m["id"]), m);
      }
    }
    const nextCursor = page.next_cursor ?? null;
    if (nextCursor && nextCursor === cursor) throw new Error("Polymarket: paginação não avançou");
    cursor = nextCursor;
  } while (cursor);
  return [...raw.values()].map((m) => ({
    id: String(m["id"]),
    question: String(m["question"] ?? ""),
    slug: String(m["slug"] ?? ""),
    outcomes: parseArr(m["outcomes"]),
    prices: parseArr(m["outcomePrices"]).map(Number),
    spread: Number(m["spread"] ?? 0),
    volume24h: Number(m["volume24hr"] ?? 0),
    volume: Number(m["volumeNum"] ?? m["volume"] ?? 0),
    liquidity: Number(m["liquidityNum"] ?? m["liquidity"] ?? 0),
    date: (m["gameStartTime"] as string) ?? (m["endDate"] as string) ?? null,
    gameStart: (m["gameStartTime"] as string) ?? null,
    tokenIds: parseArr(m["clobTokenIds"]),
  }));
}

export async function fetchPolymarketMarkets(): Promise<Market[]> {
  if (marketCache && Date.now() - marketCache.at < 60000) return marketCache.value;
  if (marketsInFlight) return marketsInFlight;
  marketsInFlight = fetchAllMarketPages().then((value) => {
    marketCache = { at: Date.now(), value };
    return value;
  });
  try {
    return await marketsInFlight;
  } finally {
    marketsInFlight = undefined;
  }
}

// iSports /football/stats type codes
const STAT_TYPES = { 14: "possession", 3: "shots", 4: "shotsOnTarget", 43: "attacks", 44: "dangerousAttacks", 6: "corners" } as const;

export function parseMatchStats(rows: { type: number; home: string; away: string }[]): MatchStats | null {
  const out: Partial<MatchStats> = {};
  for (const r of rows) {
    const key = STAT_TYPES[r.type as keyof typeof STAT_TYPES];
    if (key) out[key] = [parseFloat(r.home) || 0, parseFloat(r.away) || 0];
  }
  if (!out.possession && !out.dangerousAttacks && !out.shots) return null;
  const z: [number, number] = [0, 0];
  return { possession: out.possession ?? z, shots: out.shots ?? z, shotsOnTarget: out.shotsOnTarget ?? z, attacks: out.attacks ?? z, dangerousAttacks: out.dangerousAttacks ?? z, corners: out.corners ?? z };
}

export async function fetchLiveScores(): Promise<LiveScores> {
  return fetchMultiApiLiveScores();
}
