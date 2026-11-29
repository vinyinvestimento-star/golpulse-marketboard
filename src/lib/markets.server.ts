import type { LiveMatch, LiveScores, Market, MatchStats } from "./markets.functions";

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

let cache: { at: number; value: LiveScores } | undefined;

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

async function fetchStatsMap(key: string): Promise<Map<string, MatchStats>> {
  const map = new Map<string, MatchStats>();
  try {
    const res = await fetch(`http://api.isportsapi.com/sport/football/stats?api_key=${encodeURIComponent(key)}`);
    const json = (await res.json()) as { code?: number; data?: { matchId: string; stats?: { type: number; home: string; away: string }[] }[] };
    if (json.code !== 0) return map;
    for (const d of json.data ?? []) {
      const s = parseMatchStats(d.stats ?? []);
      if (s) map.set(String(d.matchId), s);
    }
  } catch (e) {
    console.error("isports stats", e);
  }
  return map;
}

export async function fetchLiveScores(): Promise<LiveScores> {
  const key = process.env["ISPORTS_API_KEY"];
  if (!key) return { configured: false, matches: [] };
  if (cache && Date.now() - cache.at < 60000) return cache.value;
  try {
    const [res, statsMap] = await Promise.all([
      fetch(`http://api.isportsapi.com/sport/football/livescores?api_key=${encodeURIComponent(key)}`),
      fetchStatsMap(key),
    ]);
    const json = (await res.json()) as { code?: number; message?: string; data?: Record<string, unknown>[] };
    if (json.code !== 0 && cache) return cache.value;
    if (json.code !== 0) return { configured: true, error: json.message ?? "Erro iSports", matches: [] };
    const matches = (json.data ?? [])
      .filter((d) => {
        const s = Number(d["status"]);
        return s >= 1 && s <= 4;
      })
      .map((d): LiveMatch => {
        const stats = statsMap.get(String(d["matchId"]));
        return {
        id: String(d["matchId"]),
        league: String(d["leagueName"] ?? ""),
        home: String(d["homeName"] ?? ""),
        away: String(d["awayName"] ?? ""),
        homeScore: Number(d["homeScore"] ?? 0),
        awayScore: Number(d["awayScore"] ?? 0),
        status: Number(d["status"]),
        kickoff: Number(d["matchTime"] ?? 0) * 1000,
        minute: ({ 1: "1º tempo", 2: "Intervalo", 3: "2º tempo", 4: "Prorrogação" } as Record<number, string>)[Number(d["status"])] ?? "",
        ...(stats ? { stats } : {}),
      };
      });
    const value = { configured: true, matches };
    cache = { at: Date.now(), value };
    return value;
  } catch (e) {
    return { configured: true, error: e instanceof Error ? e.message : "Falha", matches: [] };
  }
}
