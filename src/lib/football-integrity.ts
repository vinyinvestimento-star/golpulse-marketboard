import type { LiveMatch } from "./markets.functions";

export const MIN_SIGNAL_SCORE = 70;
export const MAX_DATA_AGE_MS = 120_000;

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
  if (match?.integrity?.state === "stale") reasons.push(...match.integrity.reasons);
  return [...new Set(reasons)];
}
