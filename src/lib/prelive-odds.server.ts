import { z } from "zod";
import { RequestWork } from "./request-work.server";
import { leagueSchema, oddsEventSchema, upcomingOdds, ODDS_CACHE_MS, type OddsLeague, type OddsEvent, type OddsResponse } from "./prelive-odds";

const GATEWAY = "https://connector-gateway.lovable.dev/udc_the_odds_api";
type Stored = { data: unknown[]; fetchedAt: number; remaining: number | null };
const cache = new Map<string, Stored>();
const work = new RequestWork<OddsResponse<unknown>>();
let cooldownUntil = 0;

async function read<T>(path: string, ttl: number, parse: (body: unknown) => T[]): Promise<OddsResponse<T>> {
  const saved = cache.get(path);
  const now = Date.now();
  if (saved && now - saved.fetchedAt < ttl) return { ...saved, data: saved.data as T[], cached: true, stale: false };
  return work.run(path, async () => {
    const fallback = (error: string): OddsResponse<unknown> => ({ data: saved?.data ?? [], fetchedAt: saved?.fetchedAt ?? null, remaining: saved?.remaining ?? null, cached: Boolean(saved), stale: Boolean(saved), error });
    const auth = process.env['LOVABLE_API_KEY'];
    const connection = process.env['UDC_THE_ODDS_API_API_KEY'];
    if (!auth || !connection) return fallback("The Odds API não configurada.");
    if (Date.now() < cooldownUntil) return fallback("Limite da The Odds API atingido; aguarde antes de tentar novamente.");
    try {
      const response = await fetch(`${GATEWAY}${path}`, {
        headers: { Authorization: `Bearer ${auth}`, "X-Connection-Api-Key": connection },
        signal: AbortSignal.timeout(12_000), redirect: "manual",
      });
      if (!response.ok) {
        await response.body?.cancel();
        if (response.status === 429) cooldownUntil = Date.now() + 60_000;
        return fallback(response.status === 429 ? "Cota ou limite da The Odds API atingido." : response.status === 401 || response.status === 403 ? "The Odds API recusou a consulta; confira a chave e o plano." : `The Odds API indisponível (HTTP ${response.status}).`);
      }
      const data = parse(await response.json());
      const rawRemaining = response.headers.get("x-requests-remaining");
      const remaining = rawRemaining !== null && Number.isFinite(Number(rawRemaining)) ? Number(rawRemaining) : null;
      const result = { data, fetchedAt: Date.now(), remaining };
      cache.set(path, result);
      return { ...result, cached: false, stale: false };
    } catch {
      return fallback("Não foi possível consultar odds válidas; tente novamente.");
    }
  }) as Promise<OddsResponse<T>>;
}

export async function fetchOddsLeagues(): Promise<OddsResponse<OddsLeague>> {
  return read("/v4/sports/", 6 * 60 * 60_000, (body) => z.array(z.unknown()).parse(body)
    .flatMap((row) => { const parsed = leagueSchema.safeParse(row); return parsed.success && parsed.data.active && !parsed.data.has_outrights ? [parsed.data] : []; }));
}

export async function fetchPreliveOdds(league: string): Promise<OddsResponse<OddsEvent>> {
  const leagues = await fetchOddsLeagues();
  if (!leagues.data.some((item) => item.key === league)) return { data: [], fetchedAt: null, cached: false, stale: false, remaining: null, error: leagues.error ?? "Liga de futebol indisponível." };
  // One market and one region: a fresh request normally costs one provider credit.
  const result = await read(`/v4/sports/${league}/odds/?regions=eu&markets=h2h&oddsFormat=decimal&dateFormat=iso`, ODDS_CACHE_MS, (body) => z.array(oddsEventSchema).parse(body));
  return { ...result, data: upcomingOdds(result.data, Date.now()) };
}