import { createServerFn } from "@tanstack/react-start";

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
};

export type LiveScores = { configured: boolean; error?: string; matches: LiveMatch[] };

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

export const getMarkets = createServerFn({ method: "GET" }).handler(async (): Promise<Market[]> => {
  const res = await fetch(
    "https://gamma-api.polymarket.com/markets?closed=false&active=true&tag_id=100350&limit=100&order=volume24hr&ascending=false",
  );
  if (!res.ok) throw new Error(`Polymarket ${res.status}`);
  const raw = (await res.json()) as Record<string, unknown>[];
  return raw.map((m) => ({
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
});

let cache: { at: number; value: { configured: boolean; matches: LiveMatch[] } } | undefined;

export const getLiveScores = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ configured: boolean; error?: string; matches: LiveMatch[] }> => {
    const key = process.env["ISPORTS_API_KEY"];
    if (!key) return { configured: false, matches: [] };
    if (cache && Date.now() - cache.at < 60000) return cache.value;
    try {
      const res = await fetch(
        `http://api.isportsapi.com/sport/football/livescores?api_key=${encodeURIComponent(key)}`,
      );
      const json = (await res.json()) as { code?: number; message?: string; data?: Record<string, unknown>[] };
      if (json.code !== 0 && cache) return cache.value;
      if (json.code !== 0) return { configured: true, error: json.message ?? "Erro iSports", matches: [] };
      const matches = (json.data ?? [])
        .filter((d) => {
          const s = Number(d["status"]);
          return s >= 1 && s <= 4;
        })
        .map((d) => ({
          id: String(d["matchId"]),
          league: String(d["leagueName"] ?? ""),
          home: String(d["homeName"] ?? ""),
          away: String(d["awayName"] ?? ""),
          homeScore: Number(d["homeScore"] ?? 0),
          awayScore: Number(d["awayScore"] ?? 0),
          status: Number(d["status"]),
          kickoff: Number(d["matchTime"] ?? 0) * 1000,
          minute: ({ 1: "1º tempo", 2: "Intervalo", 3: "2º tempo", 4: "Prorrogação" } as Record<number, string>)[Number(d["status"])] ?? "",
        }));
      const value = { configured: true, matches };
      cache = { at: Date.now(), value };
      return value;
    } catch (e) {
      return { configured: true, error: e instanceof Error ? e.message : "Falha", matches: [] };
    }
  },
);
