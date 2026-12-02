import { z } from "zod";
import type { LiveMatch, MatchStats } from "./markets.functions";
import { FootballTransport, ProviderError } from "./football-transport.server";

export const isportsTransport = new FootballTransport("isports", "iSports", 8);
const score = z.coerce.number().int().nonnegative();
const iMatch = z.object({ matchId: z.union([z.string(), z.number()]), leagueName: z.string(), homeName: z.string().min(1), awayName: z.string().min(1), homeScore: score, awayScore: score, status: z.coerce.number().int(), matchTime: z.coerce.number().positive() }).passthrough();
const statRow = z.object({ type: z.coerce.number(), home: z.union([z.string(), z.number()]), away: z.union([z.string(), z.number()]) });
const STAT_TYPES: Record<number, keyof MatchStats> = { 14: "possession", 3: "shots", 4: "shotsOnTarget", 43: "attacks", 44: "dangerousAttacks", 6: "corners" };

export function normalizeStats(rows: { type: number; home: string | number; away: string | number }[]): { stats: MatchStats; keys: (keyof MatchStats)[] } | null {
  const stats: MatchStats = { possession: [0, 0], shots: [0, 0], shotsOnTarget: [0, 0], attacks: [0, 0], dangerousAttacks: [0, 0], corners: [0, 0] };
  const keys: (keyof MatchStats)[] = [];
  for (const row of rows) {
    const key = STAT_TYPES[row.type];
    const home = parseFloat(String(row.home)), away = parseFloat(String(row.away));
    if (!key || !Number.isFinite(home) || !Number.isFinite(away) || home < 0 || away < 0 || (key === "possession" && (home > 100 || away > 100))) continue;
    stats[key] = [home, away]; keys.push(key);
  }
  return keys.length ? { stats, keys } : null;
}

const PHASE: Record<number, string> = { 1: "1º tempo", 2: "Intervalo", 3: "2º tempo", 4: "Prorrogação" };
export function normalizeISports(rows: unknown[], at: number): LiveMatch[] {
  return rows.flatMap((raw): LiveMatch[] => {
    const parsed = iMatch.safeParse(raw);
    if (!parsed.success) return [];
    const d = parsed.data;
    if (d.status < 1 || d.status > 4) return [];
    const minuteRaw = d["minute"] ?? d["elapsed"];
    const elapsed = minuteRaw !== null && minuteRaw !== undefined && minuteRaw !== "" ? Number(minuteRaw) : NaN;
    const hasMinute = Number.isFinite(elapsed) && elapsed >= 0 && elapsed <= 150;
    return [{ id: String(d.matchId), league: d.leagueName, home: d.homeName, away: d.awayName, homeScore: d.homeScore, awayScore: d.awayScore,
      status: d.status, kickoff: d.matchTime * 1000, minute: hasMinute ? `${elapsed}′ · ${PHASE[d.status] ?? ""}` : PHASE[d.status] ?? "",
      ...(hasMinute ? { elapsed } : {}), source: "isports", observedAt: at }];
  });
}

async function isportsJson(path: string): Promise<unknown> {
  const key = process.env["ISPORTS_API_KEY"];
  if (!key) throw new ProviderError(401);
  const json = await isportsTransport.json(`https://api.isportsapi.com/sport/football/${path}?api_key=${encodeURIComponent(key)}`);
  const envelope = z.object({ code: z.number(), data: z.array(z.unknown()).optional() }).parse(json);
  if (envelope.code !== 0) throw new ProviderError(envelope.code === 1007 || envelope.code === 1008 ? 429 : 502);
  return envelope.data ?? [];
}

export async function readISports(): Promise<LiveMatch[] | null> {
  if (!process.env["ISPORTS_API_KEY"]) { isportsTransport.health.state = "unconfigured"; return null; }
  const [live, stats] = await Promise.all([
    isportsTransport.read("livescores", () => isportsJson("livescores")),
    isportsTransport.read("stats", () => isportsJson("stats")).catch(() => null),
  ]);
  const matches = normalizeISports(live.value as unknown[], live.at);
  const byId = new Map<string, { stats: MatchStats; keys: (keyof MatchStats)[] }>();
  for (const raw of stats?.value as unknown[] ?? []) {
    const parsed = z.object({ matchId: z.union([z.string(), z.number()]), stats: z.array(statRow) }).safeParse(raw);
    if (!parsed.success) continue;
    const value = normalizeStats(parsed.data.stats);
    if (value) byId.set(String(parsed.data.matchId), value);
  }
  if (!stats) { isportsTransport.health.state = "degraded"; isportsTransport.health.detail = "Placares disponíveis; estatísticas indisponíveis"; }
  return matches.map((match) => {
    const s = byId.get(match.id);
    return s && stats ? { ...match, stats: s.stats, statKeys: s.keys, statsObservedAt: stats.at } : match;
  });
}
