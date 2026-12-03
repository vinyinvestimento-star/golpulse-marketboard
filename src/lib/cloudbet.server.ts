import { RequestWork } from "./request-work.server";

const API_BASE = "https://sports-api.cloudbet.com/pub/v2/odds";
const SOCCER_MARKETS = [
  "soccer.matchOdds",
  "soccer.asianHandicap",
  "soccer.totalGoals",
] as const;
const CACHE_MS = 15_000;

export type CloudbetSelection = {
  outcome: string;
  params: string;
  price: number;
  probability: number | null;
  status: string;
  side: string;
  marketKey: string;
  submarketKey: string;
};
export type CloudbetEvent = {
  id: string;
  name: string;
  competition: string;
  home: string;
  away: string;
  status: string;
  phase: "PRE-LIVE" | "AO VIVO" | "ENCERRADO" | "INDISPONÍVEL";
  startTime: string | null;
  selections: CloudbetSelection[];
  source: "cloudbet";
};
export type CloudbetFeed = {
  configured: boolean;
  updatedAt: number | null;
  events: CloudbetEvent[];
  error?: string;
};

const work = new RequestWork<CloudbetEvent[]>();
let cache: { at: number; events: CloudbetEvent[] } | undefined;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}
function string(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}
function finite(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
function eventRows(payload: unknown): unknown[] {
  const root = record(payload);
  if (Array.isArray(root["events"])) return root["events"];
  const data = record(root["data"]);
  return Array.isArray(data["events"]) ? data["events"] : [];
}
function selectionsFor(event: Record<string, unknown>): CloudbetSelection[] {
  const markets = record(event["markets"]);
  const result: CloudbetSelection[] = [];
  for (const [marketKey, marketValue] of Object.entries(markets)) {
    const submarkets = record(record(marketValue)["submarkets"]);
    for (const [submarketKey, submarketValue] of Object.entries(submarkets)) {
      const rows = record(submarketValue)["selections"];
      if (!Array.isArray(rows)) continue;
      for (const raw of rows) {
        const selection = record(raw);
        const price = finite(selection["price"]);
        if (price === null || price <= 1 || selection["status"] !== "SELECTION_ENABLED") continue;
        result.push({
          outcome: string(selection["outcome"]),
          params: string(selection["params"]),
          price,
          probability: finite(selection["probability"]),
          status: string(selection["status"]),
          side: string(selection["side"]),
          marketKey,
          submarketKey,
        });
      }
    }
  }
  return result;
}
function normalizeEvent(raw: unknown): CloudbetEvent | null {
  const event = record(raw);
  const id = string(event["id"]);
  const home = string(record(event["home"])["name"]);
  const away = string(record(event["away"])["name"]);
  if (!id || !home || !away) return null;
  const status = string(event["status"]);
  const phase = status === "TRADING_LIVE" ? "AO VIVO"
    : status === "TRADING" ? "PRE-LIVE"
    : /SETTLED|FINISHED|CLOSED/i.test(status) ? "ENCERRADO" : "INDISPONÍVEL";
  const competition = string(record(event["competition"])["name"]);
  return {
    id, name: string(event["name"]) || `${home} x ${away}`,
    competition, home, away, status, phase,
    startTime: string(event["startTime"]) || null,
    selections: selectionsFor(event), source: "cloudbet",
  };
}

async function fetchEvents(apiKey: string): Promise<CloudbetEvent[]> {
  const params = new URLSearchParams({ sport: "soccer" });
  for (const market of SOCCER_MARKETS) params.append("markets", market);
  const response = await fetch(`${API_BASE}/events?${params.toString()}`, {
    headers: { "X-API-Key": apiKey, Accept: "application/json", "Content-Type": "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Cloudbet Feed respondeu HTTP ${response.status}`);
  const payload: unknown = await response.json();
  return eventRows(payload).map(normalizeEvent).filter((event): event is CloudbetEvent => event !== null);
}

/** Server-only Cloudbet odds feed. API keys never leave the server. */
export async function fetchCloudbetFeed(): Promise<CloudbetFeed> {
  const apiKey = process.env["CLOUDBET_API_KEY"];
  if (!apiKey) return { configured: false, updatedAt: null, events: [], error: "Configure CLOUDBET_API_KEY nos Secrets do servidor." };
  if (cache && Date.now() - cache.at < CACHE_MS) {
    return { configured: true, updatedAt: cache.at, events: cache.events };
  }
  try {
    const events = await work.run("cloudbet-soccer-events", () => fetchEvents(apiKey));
    cache = { at: Date.now(), events };
    return { configured: true, updatedAt: cache.at, events };
  } catch (error) {
    return {
      configured: true, updatedAt: null, events: [],
      error: error instanceof Error ? error.message : "Falha ao consultar o feed da Cloudbet.",
    };
  }
}
