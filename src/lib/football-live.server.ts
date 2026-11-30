import type { LiveMatch, LiveScores } from "./markets.functions";
import { isFresh, reconcileSources, sameFixture } from "./football-integrity";
import { readISports, readFootball, isportsTransport, footballTransport } from "./football-providers.server";

let cache: { at: number; value: LiveScores } | undefined;
let inFlight: Promise<LiveScores> | undefined;
let identities: LiveMatch[] = [];
const clockHistory = new Map<string, { elapsed: number; changedAt: number }>();

function checkClock(match: LiveMatch): LiveMatch {
  if (match.elapsed === undefined || match.status === 2) return match;
  const key = `${match.source}:${match.id}`;
  const previous = clockHistory.get(key);
  if (!previous || previous.elapsed !== match.elapsed) {
    clockHistory.set(key, { elapsed: match.elapsed, changedAt: Date.now() }); return match;
  }
  if (Date.now() - previous.changedAt < 180_000) return match;
  return { ...match, integrity: { state: "stale", reasons: ["Minuto sem avançar por mais de 180 segundos"], sources: [match.source ?? "isports"] } };
}

async function refresh(): Promise<LiveScores> {
  const results = await Promise.allSettled([readISports(), readFootball()]);
  const p = results[0], s = results[1];
  const primary = p?.status === "fulfilled" ? p.value : null;
  const secondary = s?.status === "fulfilled" ? s.value : null;
  const providers = [{ ...isportsTransport.health }, { ...footballTransport.health }];
  let matches = reconcileSources((primary ?? []).map(checkClock), (secondary ?? []).map(checkClock));
  // Retain primary IDs across outages so selection, history and market deduplication stay stable.
  matches = matches.map((match) => {
    const known = identities.find((old) => sameFixture(match, old));
    return known ? { ...match, id: known.id } : match;
  });
  if (primary === null && secondary === null) {
    matches = (cache?.value.matches ?? []).map((match) => ({ ...match, integrity: { state: "stale", reasons: ["As duas fontes estão indisponíveis; sinais bloqueados"], sources: match.integrity?.sources ?? [] } }));
  }
  identities = [...matches, ...identities.filter((old) => !matches.some((m) => sameFixture(m, old)))]
    .filter((m) => Date.now() - m.kickoff < 24 * 60 * 60_000).slice(0, 1000);
  const activeClocks = new Set([...(primary ?? []), ...(secondary ?? [])].map((m) => `${m.source}:${m.id}`));
  for (const key of clockHistory.keys()) if (!activeClocks.has(key)) clockHistory.delete(key);
  const configured = providers.some((provider) => provider.state !== "unconfigured");
  const fallbackActive = matches.some((match) => match.source === "api-football" && isFresh(match));
  const value: LiveScores = { configured, matches, providers, fetchedAt: Date.now(), fallbackActive,
    ...(primary === null && secondary === null && configured ? { error: "As duas fontes estão indisponíveis; dados retidos e sinais bloqueados." } : {}) };
  console.info("football_refresh", { matches: matches.length, conflicts: matches.filter((m) => m.integrity?.state === "conflict").length, fallbackActive, sources: providers.map((p) => ({ id: p.id, state: p.state, requests: p.requests })) });
  cache = { at: Date.now(), value };
  return value;
}

export async function fetchMultiApiLiveScores(): Promise<LiveScores> {
  if (cache && Date.now() - cache.at < 60_000) return { ...cache.value, providers: [{ ...isportsTransport.health }, { ...footballTransport.health }] };
  if (inFlight) return inFlight;
  inFlight = refresh();
  try { return await inFlight; } finally { inFlight = undefined; }
}