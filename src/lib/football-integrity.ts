import type { LiveMatch, MatchStats } from "./markets.functions";
import { norm } from "./live";

export const MIN_SIGNAL_SCORE = 70;
export const MAX_DATA_AGE_MS = 120_000;
export const MINUTE_TOLERANCE = 3;
const STAT_TOLERANCE: Record<keyof MatchStats, number> = {
  possession: 8, shots: 3, shotsOnTarget: 2, attacks: 15, dangerousAttacks: 10, corners: 2,
};

// Conservative identity: both full normalized names and a nearby kickoff are required.
export function sameFixture(a: LiveMatch, b: LiveMatch): boolean {
  return norm(a.home) !== "" && norm(a.away) !== "" && norm(a.home) === norm(b.home)
    && norm(a.away) === norm(b.away) && a.kickoff > 0 && b.kickoff > 0
    && Math.abs(a.kickoff - b.kickoff) <= 20 * 60_000;
}

export function dataConflicts(a: LiveMatch, b: LiveMatch): string[] {
  const reasons: string[] = [];
  if (a.homeScore !== b.homeScore || a.awayScore !== b.awayScore) reasons.push("Placar divergente entre as fontes");
  if (a.status !== b.status) reasons.push("Período da partida divergente");
  if (a.elapsed !== undefined && b.elapsed !== undefined && Math.abs(a.elapsed - b.elapsed) > MINUTE_TOLERANCE) reasons.push("Minuto divergente (mais de 3 minutos)");
  const sa = a.stats, sb = b.stats;
  if (sa && sb) {
    for (const key of a.statKeys ?? Object.keys(sa) as (keyof MatchStats)[]) {
      if (b.statKeys && !b.statKeys.includes(key)) continue;
      if (sa[key].some((v, i) => Math.abs(v - (sb[key][i] ?? v)) > STAT_TOLERANCE[key])) reasons.push(`Estatística divergente: ${key}`);
    }
  }
  return reasons;
}

export function isFresh(match: LiveMatch, now = Date.now()): boolean {
  return match.observedAt !== undefined && now - match.observedAt <= MAX_DATA_AGE_MS
    && match.observedAt <= now + 5_000 && (!match.stats || (match.statsObservedAt !== undefined && now - match.statsObservedAt <= MAX_DATA_AGE_MS));
}

export function signalBlockReasons(score: number, match?: LiveMatch, now = Date.now()): string[] {
  const reasons: string[] = [];
  if (score < MIN_SIGNAL_SCORE) reasons.push("Score abaixo do mínimo 70");
  if (!match || !isFresh(match, now)) reasons.push("Dados atrasados ou sem atualização confirmada");
  if (match?.integrity?.state === "conflict" || match?.integrity?.state === "stale") reasons.push(...match.integrity.reasons);
  return [...new Set(reasons)];
}

export function reconcileSources(primary: LiveMatch[], secondary: LiveMatch[], now = Date.now()): LiveMatch[] {
  const unique: LiveMatch[] = [];
  for (const match of [...primary, ...secondary]) {
    const duplicate = unique.find((other) => sameFixture(match, other) || (match.source === other.source && match.id === other.id));
    if (!duplicate) unique.push({ ...match });
    else {
      const reasons = dataConflicts(duplicate, match);
      if (reasons.length) duplicate.integrity = { state: "conflict", reasons, sources: [duplicate.source ?? "isports", match.source ?? "api-football"] };
    }
  }
  return unique.map((match) => {
    const peers = (match.source === "api-football" ? primary : secondary).filter((other) => sameFixture(match, other));
    const peer = peers[0];
    const reasons = [...(match.integrity?.reasons ?? [])];
    if (peers.length > 1) reasons.push("Identidade da partida ambígua");
    if (!isFresh(match, now)) reasons.push("Dados recebidos há mais de 120 segundos ou estatísticas atrasadas");
    if (peer && isFresh(peer, now)) reasons.push(...dataConflicts(match, peer));
    const fresh = isFresh(match, now);
    return { ...match, integrity: {
      state: !fresh ? "stale" : reasons.length ? "conflict" : peer && isFresh(peer, now) ? "verified" : "single",
      reasons: [...new Set(reasons)], sources: peer ? [match.source ?? "isports", peer.source ?? "api-football"] : [match.source ?? "isports"],
    } };
  });
}