import type { LiveMatch, MatchStats } from "./markets.functions";

// Preserve youth, women and reserve suffixes; market-search normalization is too permissive for identity.
const identity = (name: string) => name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

export const MIN_SIGNAL_SCORE = 70;
export const MAX_DATA_AGE_MS = 120_000;
export const MINUTE_TOLERANCE = 3;
const STAT_TOLERANCE: Record<keyof MatchStats, number> = {
  possession: 8, shots: 3, shotsOnTarget: 2, attacks: 15, dangerousAttacks: 10, corners: 2,
};

// Conservative identity: both full normalized names and a nearby kickoff are required.
export function sameFixture(a: LiveMatch, b: LiveMatch): boolean {
  return identity(a.home) !== "" && identity(a.away) !== "" && identity(a.home) === identity(b.home)
    && identity(a.away) === identity(b.away) && a.kickoff > 0 && b.kickoff > 0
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
      if (sa[key].some((value, index) => Math.abs(value - (sb[key][index] ?? value)) > STAT_TOLERANCE[key])) reasons.push(`Estatística divergente: ${key}`);
    }
  }
  return reasons;
}

export function isFresh(match: LiveMatch, now = Date.now()): boolean {
  return match.integrity?.state !== "stale" && match.observedAt !== undefined
    && now - match.observedAt <= MAX_DATA_AGE_MS && match.observedAt <= now + 5_000
    && (!match.stats || (match.statsObservedAt !== undefined
      && now - match.statsObservedAt <= MAX_DATA_AGE_MS && match.statsObservedAt <= now + 5_000));
}

export function signalBlockReasons(score: number, match?: LiveMatch, now = Date.now()): string[] {
  const reasons: string[] = [];
  if (!Number.isFinite(score) || score < MIN_SIGNAL_SCORE) reasons.push("Score abaixo do mínimo 70");
  if (!match || !isFresh(match, now)) reasons.push("Dados atrasados ou sem atualização confirmada");
  if (match?.integrity?.state === "conflict" || match?.integrity?.state === "stale") reasons.push(...match.integrity.reasons);
  return [...new Set(reasons)];
}

export function reconcileSources(primary: LiveMatch[], secondary: LiveMatch[], now = Date.now()): LiveMatch[] {
  const unique: LiveMatch[] = [];
  for (const match of [...primary, ...secondary]) {
    const index = unique.findIndex((other) => sameFixture(match, other) || (match.source === other.source && match.id === other.id));
    if (index < 0) unique.push({ ...match });
    else {
      const existing = unique[index];
      if (existing && !isFresh(existing, now) && isFresh(match, now)) unique[index] = { ...match, id: existing.id };
    }
  }
  return unique.map((match) => {
    const peers = (match.source === "isports" ? secondary : primary).filter((other) => sameFixture(match, other));
    const peer = peers[0];
    const reasons = [...(match.integrity?.reasons ?? [])];
    if (peers.length > 1) reasons.push("Identidade da partida ambígua");
    const fresh = isFresh(match, now);
    if (!fresh) reasons.push("Dados recebidos há mais de 120 segundos ou estatísticas atrasadas");
    if (peer && fresh && isFresh(peer, now)) reasons.push(...dataConflicts(match, peer));
    return { ...match, integrity: {
      state: !fresh ? "stale" : reasons.length ? "conflict" : peer && isFresh(peer, now) ? "verified" : "single",
      reasons: [...new Set(reasons)],
      sources: peer ? [match.source ?? "isports", peer.source ?? "sportmonks"] : [match.source ?? "isports"],
    } };
  });
}
