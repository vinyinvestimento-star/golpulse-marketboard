import { z } from "zod";
import type { LiveMatch, MatchStats } from "./markets.functions";
import { FootballTransport, ProviderError } from "./football-transport.server";

export const isportsTransport = new FootballTransport("isports", "iSports · principal", 8);
export const footballTransport = new FootballTransport("api-football", "API-Football · alternativa", 6);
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
  const json = await isportsTransport.json(`http://api.isportsapi.com/sport/football/${path}?api_key=${encodeURIComponent(key)}`);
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

const fMatch = z.object({
  fixture: z.object({ id: z.number(), timestamp: z.number().positive(), status: z.object({ short: z.string(), elapsed: z.number().nullable(), extra: z.number().nullable().optional() }) }),
  league: z.object({ name: z.string() }),
  teams: z.object({ home: z.object({ id: z.number(), name: z.string().min(1) }), away: z.object({ id: z.number(), name: z.string().min(1) }) }),
  goals: z.object({ home: score, away: score }),
});
const F_PHASE: Record<string, number> = { "1H": 1, HT: 2, "2H": 3, ET: 4, BT: 4 };
export function normalizeFootball(rows: unknown[], at: number): LiveMatch[] {
  return rows.flatMap((raw): LiveMatch[] => {
    const p = fMatch.safeParse(raw);
    if (!p.success) return [];
    const d = p.data, status = F_PHASE[d.fixture.status.short];
    if (!status) return [];
    const elapsed = d.fixture.status.elapsed;
    return [{ id: `af:${d.fixture.id}`, league: d.league.name, home: d.teams.home.name, away: d.teams.away.name,
      homeScore: d.goals.home, awayScore: d.goals.away, kickoff: d.fixture.timestamp * 1000,
      homeTeamId: d.teams.home.id, awayTeamId: d.teams.away.id,
      status, minute: elapsed !== null ? `${elapsed}′ · ${PHASE[status] ?? ""}` : PHASE[status] ?? "",
      ...(elapsed !== null ? { elapsed } : {}), source: "api-football", observedAt: at }];
  });
}

export async function footballJson(path: string): Promise<unknown[]> {
  const key = process.env["UDC_API_FOOTBALL_API_KEY"], lovableKey = process.env["LOVABLE_API_KEY"];
  if (!key || !lovableKey) throw new ProviderError(401);
  const json = await footballTransport.json(`https://connector-gateway.lovable.dev/udc_api_football/${path}`, {
    Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": key,
  });
  const envelope = z.object({ errors: z.union([z.array(z.unknown()), z.record(z.string(), z.unknown())]), response: z.array(z.unknown()) }).parse(json);
  const errors = Object.keys(envelope.errors);
  if (errors.length) {
    const message = JSON.stringify(envelope.errors);
    if (/suspend/i.test(message)) throw new ProviderError(403, 0, "Conta API-Football suspensa; reative-a no provedor");
    throw new ProviderError(/rate|limit|requests/i.test(message) ? 429 : 422);
  }
  return envelope.response;
}

const F_STAT: Record<string, number> = { "Ball Possession": 14, "Total Shots": 3, "Shots on Goal": 4, "Corner Kicks": 6, "Attacks": 43, "Dangerous Attacks": 44 };
export function normalizeFootballStats(rows: unknown[], homeTeamId?: number, awayTeamId?: number): { stats: MatchStats; keys: (keyof MatchStats)[] } | null {
  const p = z.array(z.object({ team: z.object({ id: z.number() }), statistics: z.array(z.object({ type: z.string(), value: z.union([z.number(), z.string(), z.null()]) })) })).safeParse(rows);
  const h = homeTeamId === undefined ? p.data?.[0] : p.data?.find((row) => row.team.id === homeTeamId);
  const a = awayTeamId === undefined ? p.data?.[1] : p.data?.find((row) => row.team.id === awayTeamId);
  if (!p.success || !h || !a) return null;
  return normalizeStats(h.statistics.flatMap((stat) => {
    const other = a.statistics.find((s) => s.type === stat.type);
    const type = F_STAT[stat.type];
    return type !== undefined && stat.value !== null && other?.value !== null && other?.value !== undefined ? [{ type, home: stat.value, away: other.value }] : [];
  }));
}

// Bounded rotating coverage: at most two statistics requests per refresh, never fan out over all games.
let statsCursor = 0;
const footballStats = new Map<string, { at: number; stats: MatchStats; keys: (keyof MatchStats)[] }>();
export async function readFootball(): Promise<LiveMatch[] | null> {
  if (!process.env["UDC_API_FOOTBALL_API_KEY"] || !process.env["LOVABLE_API_KEY"]) { footballTransport.health.state = "unconfigured"; return null; }
  const live = await footballTransport.read("fixtures", () => footballJson("fixtures?live=all"));
  const matches = normalizeFootball(live.value, live.at);
  const due = matches.filter((m) => !footballStats.has(m.id) || Date.now() - (footballStats.get(m.id)?.at ?? 0) >= 60_000);
  for (let i = 0; i < Math.min(2, due.length); i++) {
    const match = due[(statsCursor + i) % due.length];
    if (!match) continue;
    const result = await footballTransport.read(`stats:${match.id}`, () => footballJson(`fixtures/statistics?fixture=${encodeURIComponent(match.id.slice(3))}`)).catch(() => null);
     const normalized = result ? normalizeFootballStats(result.value, match.homeTeamId, match.awayTeamId) : null;
    if (result && normalized) footballStats.set(match.id, { at: result.at, ...normalized });
  }
  statsCursor += 2;
  const active = new Set(matches.map((m) => m.id));
  for (const id of footballStats.keys()) if (!active.has(id)) footballStats.delete(id);
  return matches.map((m) => {
    const s = footballStats.get(m.id);
    return s && Date.now() - s.at <= 120_000 ? { ...m, stats: s.stats, statKeys: s.keys, statsObservedAt: s.at } : m;
  });
}