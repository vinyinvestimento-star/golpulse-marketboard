import { z } from "zod";
import type { LiveMatch, MatchStats } from "./markets.functions";
import { FootballTransport, ProviderError } from "./football-transport.server";

export const isportsTransport = new FootballTransport("isports", "iSports · principal", 8);
export const sportmonksTransport = new FootballTransport("sportmonks", "Sportmonks · reserva", 8);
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
    // Only an explicit provider minute is accepted, never guessed from wall-clock time.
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


const smPhase: Record<string, number> = { "1st half": 1, "first half": 1, "half time": 2, halftime: 2, "2nd half": 3, "second half": 3, "extra time": 4, penalties: 4 };
export function normalizeSportmonks(rows: unknown[], at: number): LiveMatch[] {
  return rows.flatMap((raw): LiveMatch[] => {
    const p = z.object({ id: z.union([z.number(), z.string()]), starting_at_timestamp: z.number().optional(), starting_at: z.string().optional(),
      league: z.object({ name: z.string() }).optional(),
      participants: z.array(z.object({ name: z.string(), meta: z.object({ location: z.string().optional() }).optional() })).optional(),
      scores: z.array(z.object({ description: z.string().optional(), score: z.object({ goals: z.number(), participant: z.string() }) })).optional(),
      state: z.object({ name: z.string().optional(), developer_name: z.string().optional() }).optional(),
      time: z.object({ minute: z.number().nullable().optional() }).optional() }).passthrough().safeParse(raw);
    if (!p.success) return [];
    const d = p.data;
    const home = d.participants?.find(x => x.meta?.location === "home") ?? d.participants?.[0];
    const away = d.participants?.find(x => x.meta?.location === "away") ?? d.participants?.[1];
    if (!home?.name || !away?.name) return [];
    const phase = (d.state?.developer_name ?? d.state?.name ?? "").toLowerCase().replace(/[_-]+/g, " ");
    const status = smPhase[phase];
    if (!status) return [];
    const current = d.scores?.filter(x => !x.description || x.description.toUpperCase() === "CURRENT") ?? [];
    const kickoff = d.starting_at_timestamp ? d.starting_at_timestamp * 1000 : d.starting_at ? Date.parse(d.starting_at + (d.starting_at.endsWith("Z") ? "" : "Z")) : NaN;
    if (!Number.isFinite(kickoff)) return [];
    const elapsed = d.time?.minute ?? undefined;
    return [{ id: "sm:" + d.id, league: d.league?.name ?? "Competição não informada", home: home.name, away: away.name,
      homeScore: current.find(x => x.score.participant.toLowerCase() === "home")?.score.goals ?? 0,
      awayScore: current.find(x => x.score.participant.toLowerCase() === "away")?.score.goals ?? 0,
      status, kickoff, minute: elapsed != null ? elapsed + "′" : d.state?.name ?? "",
      ...(elapsed != null ? { elapsed } : {}), source: "sportmonks", observedAt: at }];
  });
}
export async function readSportmonks(): Promise<LiveMatch[] | null> {
  const token = process.env["SPORTMONKS_API_TOKEN"];
  if (!token) { sportmonksTransport.health.state = "unconfigured"; return null; }
  const result = await sportmonksTransport.read("livescores/inplay", async () => {
    const json = await sportmonksTransport.json("https://api.sportmonks.com/v3/football/livescores/inplay?include=participants;scores;state", { Authorization: token, Accept: "application/json" });
    const envelope = z.object({ data: z.array(z.unknown()).optional() }).parse(json);
    return envelope.data ?? [];
  });
  return normalizeSportmonks(result.value as unknown[], result.at);
}
