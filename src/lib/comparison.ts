import type { BotScoreSnapshot } from "./results.types";

/** Gamma stores Yes/No in English; the Radar displays Sim/Não. */
export function didPickWin(pick: string, resolvedOutcome: string | null): boolean | null {
  if (!resolvedOutcome) return null;
  const canonical = (value: string) => {
    const clean = value.trim().toLocaleLowerCase();
    if (clean === "sim") return "yes";
    if (clean === "não" || clean === "nao") return "no";
    return clean;
  };
  return canonical(pick) === canonical(resolvedOutcome);
}

/** A resolved binary market has exactly one outcome priced at (or very near) $1. */
export function resolvedOutcome(market: {
  closed: boolean;
  outcomes: string[];
  prices: number[];
}): string | null {
  if (!market.closed) return null;
  const winner = market.prices.findIndex((price) => Number.isFinite(price) && price >= 0.99);
  return winner >= 0 ? market.outcomes[winner] ?? null : null;
}

export function comparisonStats(snapshots: BotScoreSnapshot[]) {
  const evaluated = snapshots.filter((snapshot) => snapshot.pick_won !== null);
  const wins = evaluated.filter((snapshot) => snapshot.pick_won === true).length;
  return { evaluated: evaluated.length, wins, losses: evaluated.length - wins };
}
