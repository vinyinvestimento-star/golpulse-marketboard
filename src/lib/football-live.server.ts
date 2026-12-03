import type { LiveMatch, LiveScores } from "./markets.functions";
import { isFresh, reconcileSources, sameFixture } from "./football-integrity";
import { readISports, readSportmonks, isportsTransport, sportmonksTransport } from "./football-providers.server";
import { RequestWork } from "./request-work.server";

let cache: { at: number; value: LiveScores } | undefined;
const liveWork = new RequestWork<LiveScores>();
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

export function retainUncoveredMatches(matches: LiveMatch[], cached: LiveMatch[] | undefined): LiveMatch[] {
  const retained = (cached ?? [])
    .filter((old) => !matches.some((match) => sameFixture(match, old)))
    .map((match) => ({ ...match, integrity: {
      state: "stale" as const,
      reasons: ["iSports indisponível; dados retidos e sinais bloqueados"],
      sources: match.integrity?.sources ?? [match.source ?? "isports"],
    } }));
  return [...matches, ...retained];
}

async function refresh(): Promise<LiveScores> {
  const results = await Promise.allSettled([readISports(), readSportmonks()]);
  const primary = results[0]?.status === "fulfilled" ? results[0].value : null;
  const secondary = results[1]?.status === "fulfilled" ? results[1].value : null;
  const providers = [{ ...isportsTransport.health }, { ...sportmonksTransport.health }];
  let matches = reconcileSources((primary ?? []).map(checkClock), (secondary ?? []).map(checkClock));

  // A limited Sportmonks plan must not make cached iSports fixtures disappear during an outage.
  if (primary === null) matches = retainUncoveredMatches(matches, cache?.value.matches);

  // Retain primary IDs across outages so selection, history and market deduplication stay stable.
  matches = matches.map((match) => {
    const known = identities.find((old) => sameFixture(match, old));
    return known ? { ...match, id: known.id } : match;
  });
  identities = [...matches, ...identities.filter((old) => !matches.some((match) => sameFixture(match, old)))]
    .filter((match) => Date.now() - match.kickoff < 24 * 60 * 60_000).slice(0, 1000);
  const activeClocks = new Set([...(primary ?? []), ...(secondary ?? [])].map((match) => `${match.source}:${match.id}`));
  for (const key of clockHistory.keys()) if (!activeClocks.has(key)) clockHistory.delete(key);

  const configured = providers.some((provider) => provider.state !== "unconfigured");
  const fallbackActive = matches.some((match) => match.source === "sportmonks" && isFresh(match));
  const value: LiveScores = {
    configured, matches, providers, fetchedAt: Date.now(), fallbackActive,
    ...(primary === null && !fallbackActive && configured
      ? { error: "iSports indisponível; dados retidos e sinais bloqueados quando a Sportmonks não cobre a partida." }
      : {}),
  };
  console.info("football_refresh", {
    matches: matches.length,
    conflicts: matches.filter((match) => match.integrity?.state === "conflict").length,
    fallbackActive,
    sources: providers.map((provider) => ({ id: provider.id, state: provider.state, requests: provider.requests })),
  });
  cache = { at: Date.now(), value };
  return value;
}

export async function fetchMultiApiLiveScores(): Promise<LiveScores> {
  if (cache && Date.now() - cache.at < 60_000) {
    return { ...cache.value, providers: [{ ...isportsTransport.health }, { ...sportmonksTransport.health }] };
  }
  return liveWork.run("live", refresh);
}
