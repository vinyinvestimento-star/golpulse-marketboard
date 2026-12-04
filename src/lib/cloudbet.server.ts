import { RequestWork } from "./request-work.server";
import { matchEvent, parseEventOdds, type CbEvent, type MatchOdds, type OddsRequestMatch, type OddsResult } from "./cloudbet";

const BASE = "https://sports-api.cloudbet.com/pub/v2/odds";
const MAX_PER_MINUTE = 120; // per instance; Cloudbet allows more per key
const MAX_EVENTS = 15;
const health: OddsResult["health"] = { requests: 0, cacheHits: 0, failures: 0, remaining: null, state: "unconfigured" };
const cache = new Map<string, { at: number; value: unknown }>();
const work = new RequestWork<unknown>();
let calls: number[] = [];
let cooldownUntil = 0;

class CloudbetError extends Error { constructor(public status: number) { super(`HTTP ${status}`); } }

async function get<T>(path: string, ttl: number, key: string): Promise<{ value: T; at: number }> {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < ttl) { health.cacheHits++; return hit as { value: T; at: number }; }
  return work.run(path, async () => {
    const now = Date.now();
    calls = calls.filter((t) => now - t < 60_000);
    if (now < cooldownUntil || calls.length >= MAX_PER_MINUTE) { health.state = "limited"; throw new CloudbetError(429); }
    calls.push(now); health.requests++;
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await fetch(`${BASE}${path}`, { headers: { "X-API-Key": key, Accept: "application/json" }, signal: AbortSignal.timeout(6000) });
        const rem = res.headers.get("x-ratelimit-remaining");
        if (rem !== null && Number.isFinite(Number(rem))) health.remaining = Number(rem);
        if (!res.ok) { await res.body?.cancel(); throw new CloudbetError(res.status); }
        const entry = { value: (await res.json()) as unknown, at: Date.now() };
        cache.set(path, entry); health.state = "online";
        return entry;
      } catch (error) {
        health.failures++;
        const status = error instanceof CloudbetError ? error.status : 503;
        // Never log the key or provider bodies.
        console.warn("cloudbet", { path: path.split("?")[0], status, attempt: attempt + 1 });
        if (status === 429) { cooldownUntil = Date.now() + 60_000; health.state = "limited"; throw error; }
        if (attempt >= 1 || (status >= 400 && status < 500)) { health.state = "offline"; throw error; }
        await new Promise((r) => setTimeout(r, 400 + Math.floor(Math.random() * 200)));
      }
    }
  }) as Promise<{ value: T; at: number }>;
}

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export async function fetchCloudbetOdds(matches: OddsRequestMatch[]): Promise<OddsResult> {
  const key = process.env["CLOUDBET_API_KEY"];
  const odds: Record<string, MatchOdds | null> = {};
  if (!key) return { configured: false, error: "Cloudbet não configurada", fetchedAt: Date.now(), odds, health };
  try {
    const days = [...new Set(matches.flatMap((m) => [day(m.kickoff), day(m.kickoff + 3 * 3_600_000)]))].slice(0, 3);
    const lists = await Promise.all(days.map((d) => get<{ competitions?: { events?: CbEvent[] }[] }>(`/fixtures?sport=soccer&date=${d}`, 5 * 60_000, key)));
    const events = lists.flatMap((l) => (l.value.competitions ?? []).flatMap((c) => c.events ?? []))
      .filter((e) => e.status === "TRADING" || e.status === "TRADING_LIVE");
    const pairs = matches.map((m) => [m, matchEvent(m, events)] as const);
    let budget = MAX_EVENTS;
    await Promise.all(pairs.map(async ([m, ev]) => {
      if (!ev) { odds[m.id] = null; return; }
      if (budget-- <= 0) return;
      try {
        const r = await get<CbEvent>(`/events/${ev.id}`, ev.status === "TRADING_LIVE" ? 30_000 : 120_000, key);
        odds[m.id] = parseEventOdds(r.value, r.at);
      } catch { /* left out: card shows unavailable */ }
    }));
    return { configured: true, fetchedAt: Date.now(), odds, health: { ...health } };
  } catch (error) {
    const limited = error instanceof CloudbetError && error.status === 429;
    return { configured: true, error: limited ? "Limite de consultas da Cloudbet; tentando de novo em 1 min" : "Cloudbet indisponível no momento", fetchedAt: Date.now(), odds, health: { ...health } };
  }
}
