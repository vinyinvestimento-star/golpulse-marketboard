import type { LiveMatch, LiveScores } from "./markets.functions";
import { isFresh } from "./football-integrity";
import { readISports, isportsTransport } from "./football-providers.server";
import { RequestWork } from "./request-work.server";

let cache: { at: number; value: LiveScores } | undefined;
const liveWork = new RequestWork<LiveScores>();
const identities: LiveMatch[] = [];
const clockHistory = new Map<string, { elapsed: number; changedAt: number }>();

function checkClock(match: LiveMatch): LiveMatch {
  if (match.elapsed === undefined || match.status === 2) return match;
  const key = `${match.source}:${match.id}`;
  const previous = clockHistory.get(key);
  if (!previous || previous.elapsed !== match.elapsed) {
    clockHistory.set(key, { elapsed: match.elapsed, changedAt: Date.now() }); return match;
  }
  if (Date.now() - previous.changedAt < 180_000) return match;
  return { ...match, integrity: { state: "stale", reasons: ["Minuto sem avançar por mais de 180 segundos"], sources: ["isports"] } };
}

async function refresh(): Promise<LiveScores> {
  let primary: LiveMatch[] | null = null;
  try { primary = await readISports(); } catch (error) { console.error("iSports refresh", error); }
  let matches = (primary ?? []).map(checkClock).map((match) => {
    const known = identities.find((old) => old.id === match.id);
    return known ? { ...match, id: known.id } : match;
  });
  if (primary === null) {
    matches = (cache?.value.matches ?? []).map((match) => ({ ...match, integrity: { state: "stale", reasons: ["iSports indisponível; dados retidos e sinais bloqueados"], sources: ["isports"] } }));
  }
  for (const match of matches) {
    const index = identities.findIndex((old) => old.id === match.id);
    if (index >= 0) identities[index] = match; else identities.push(match);
  }
  while (identities.length > 1000) identities.shift();
  const activeClocks = new Set((primary ?? []).map((m) => `${m.source}:${m.id}`));
  for (const key of clockHistory.keys()) if (!activeClocks.has(key)) clockHistory.delete(key);
  const configured = isportsTransport.health.state !== "unconfigured";
  const value: LiveScores = { configured, matches, providers: [{ ...isportsTransport.health }], fetchedAt: Date.now(), fallbackActive: false,
    ...(primary === null && configured ? { error: "iSports indisponível; dados retidos e sinais bloqueados." } : {}) };
  console.info("football_refresh", { matches: matches.length, stale: matches.filter((m) => !isFresh(m)).length, source: "isports" });
  cache = { at: Date.now(), value };
  return value;
}

export async function fetchMultiApiLiveScores(): Promise<LiveScores> {
  if (cache && Date.now() - cache.at < 60_000) return { ...cache.value, providers: [{ ...isportsTransport.health }] };
  return liveWork.run("live", refresh);
}
