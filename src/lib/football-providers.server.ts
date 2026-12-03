import { z } from "zod";
import type { LiveMatch, MatchStats } from "./markets.functions";
import { FootballTransport, ProviderError } from "./football-transport.server";

export const isportsTransport = new FootballTransport("isports", "iSports · principal", 8);
export const sportmonksTransport = new FootballTransport("sportmonks", "Sportmonks · reserva", 4);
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

const SM_PHASE: Record<string, number> = {
  "1st half": 1, "first half": 1,
  ht: 2, "half time": 2, halftime: 2, break: 2,
  "2nd half": 3, "second half": 3,
  "extra time": 4, penalties: 4, "penalty shootout": 4,
};

const smMatch = z.object({
  id: z.union([z.number(), z.string()]),
  starting_at_timestamp: z.number().nullable().optional(),
  starting_at: z.string().nullable().optional(),
  league: z.object({ name: z.string() }).optional(),
  participants: z.array(z.object({ name: z.string(), meta: z.object({ location: z.string().optional() }).optional() })).optional(),
  scores: z.array(z.object({ description: z.string().optional(), score: z.object({ goals: score, participant: z.string() }) })).optional(),
  state: z.object({ name: z.string().optional(), developer_name: z.string().optional() }).optional(),
  time: z.object({ minute: z.number().int().nonnegative().nullable().optional() }).optional(),
}).passthrough();

export function normalizeSportmonks(rows: unknown[], at: number): LiveMatch[] {
  return rows.flatMap((raw): LiveMatch[] => {
    const parsed = smMatch.safeParse(raw);
    if (!parsed.success) return [];
    const d = parsed.data;
    const home = d.participants?.find((team) => team.meta?.location === "home") ?? d.participants?.[0];
    const away = d.participants?.find((team) => team.meta?.location === "away") ?? d.participants?.[1];
    if (!home?.name || !away?.name || home.name === away.name) return [];
    const phase = (d.state?.developer_name ?? d.state?.name ?? "").toLowerCase().replace(/[_-]+/g, " ").trim();
    const status = SM_PHASE[phase];
    if (!status) return [];
    const current = d.scores?.filter((row) => !row.description || row.description.toUpperCase() === "CURRENT") ?? [];
    const homeScore = current.find((row) => row.score.participant.toLowerCase() === "home")?.score.goals;
    const awayScore = current.find((row) => row.score.participant.toLowerCase() === "away")?.score.goals;
    if (homeScore === undefined || awayScore === undefined) return [];
    const timestamp = d.starting_at_timestamp;
    const startingAt = d.starting_at;
    const kickoff = timestamp ? timestamp * 1000 : startingAt
      ? Date.parse(/(?:z|[+-]\d{2}:?\d{2})$/i.test(startingAt) ? startingAt : `${startingAt}Z`)
      : NaN;
    if (!Number.isFinite(kickoff)) return [];
    const elapsed = d.time?.minute;
    const hasMinute = elapsed !== null && elapsed !== undefined && elapsed <= 150;
    return [{
      id: `sm:${d.id}`, league: d.league?.name ?? "Competição não informada", home: home.name, away: away.name,
      homeScore, awayScore, status, kickoff,
      minute: hasMinute ? `${elapsed}′ · ${PHASE[status] ?? ""}` : PHASE[status] ?? d.state?.name ?? "",
      ...(hasMinute ? { elapsed } : {}), source: "sportmonks", observedAt: at,
    }];
  });
}

const SPORTMONKS_GATEWAY = "https://connector-gateway.lovable.dev/udc_sportmonks/football/livescores/inplay?include=participants%3Bscores%3Bstate";

export async function readSportmonks(): Promise<LiveMatch[] | null> {
  const gatewayKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["UDC_SPORTMONKS_API_KEY"];
  if (!gatewayKey || !connectionKey) {
    sportmonksTransport.health.state = "unconfigured";
    sportmonksTransport.health.detail = "Conexão Sportmonks não configurada";
    return null;
  }
  const result = await sportmonksTransport.read("livescores/inplay", async () => {
    const json = await sportmonksTransport.json(SPORTMONKS_GATEWAY, {
      Authorization: `Bearer ${gatewayKey}`,
      "X-Connection-Api-Key": connectionKey,
      Accept: "application/json",
    });
    const envelope = z.object({
      data: z.array(z.unknown()).optional(),
      rate_limit: z.object({ remaining: z.number().optional() }).optional(),
    }).parse(json);
    if (envelope.rate_limit?.remaining !== undefined) sportmonksTransport.health.remaining = envelope.rate_limit.remaining;
    return envelope.data ?? [];
  });
  return normalizeSportmonks(result.value as unknown[], result.at);
}
