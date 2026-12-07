import { fetchMultiApiLiveScores } from "./football-live.server";
import type { LiveScores, Market, MatchStats } from "./markets.functions";

const STAT_TYPES = { 14: "possession", 3: "shots", 4: "shotsOnTarget", 43: "attacks", 44: "dangerousAttacks", 6: "corners" } as const;

export function parseMatchStats(rows: { type: number; home: string; away: string }[]): MatchStats | null {
  const out: Partial<MatchStats> = {};
  for (const r of rows) {
    const key = STAT_TYPES[r.type as keyof typeof STAT_TYPES];
    if (key) out[key] = [parseFloat(r.home) || 0, parseFloat(r.away) || 0];
  }
  if (!out.possession && !out.dangerousAttacks && !out.shots) return null;
  const z: [number, number] = [0, 0];
  return { possession: out.possession ?? z, shots: out.shots ?? z, shotsOnTarget: out.shotsOnTarget ?? z, attacks: out.attacks ?? z, dangerousAttacks: out.dangerousAttacks ?? z, corners: out.corners ?? z };
}

export async function fetchLiveScores(): Promise<LiveScores> {
  return fetchMultiApiLiveScores();
}
