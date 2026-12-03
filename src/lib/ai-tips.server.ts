import { generateResponse, GatewayError, PaymentRequiredError, RateLimitError } from "@lovable.dev/ai-gateway";
import { fetchLiveScores } from "./markets.server";
import { fetchCloudbetFeed } from "./cloudbet.server";

type Fixture = { matchId: string; league: string; home: string; away: string; kickoff: number; status: number; homeScore: number; awayScore: number; minute?: number };
type Tip = { matchId: string; phase: "PRE-LIVE" | "AO VIVO"; fixture: string; market: string; direction: string; confidence: number; verdict: "Analisar" | "Observar" | "Sem entrada"; reasoning: string; risks: string[]; missingData: string[] };

const MIN_TIP_CONFIDENCE = 75;
const schema = {
  type: "object", additionalProperties: false, required: ["tips"],
  properties: { tips: { type: "array", items: {
    type: "object", additionalProperties: false,
    required: ["matchId","phase","fixture","market","direction","confidence","verdict","reasoning","risks","missingData"],
    properties: {
      matchId: { type: "string" }, phase: { type: "string", enum: ["PRE-LIVE","AO VIVO"] },
      fixture: { type: "string" }, market: { type: "string" }, direction: { type: "string" },
      confidence: { type: "integer", minimum: 0, maximum: 100 },
      verdict: { type: "string", enum: ["Analisar","Observar","Sem entrada"] },
      reasoning: { type: "string" }, risks: { type: "array", items: { type: "string" } }, missingData: { type: "array", items: { type: "string" } }
    }
  } } }
};

function normalizeTeam(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}
function oddsForFixture(home: string, away: string, events: Awaited<ReturnType<typeof fetchCloudbetFeed>>["events"]) {
  const h = normalizeTeam(home), a = normalizeTeam(away);
  const event = events.find((candidate) =>
    normalizeTeam(candidate.home) === h && normalizeTeam(candidate.away) === a
  );
  return event ? {
    provider: "Cloudbet",
    phase: event.phase,
    eventStatus: event.status,
    startTime: event.startTime,
    selections: event.selections.map(({ marketKey, submarketKey, outcome, params, price, probability, side }) =>
      ({ marketKey, submarketKey, outcome, params, decimalOdds: price, impliedProbability: probability, side })),
  } : null;
}

export async function generateFootballTips(): Promise<{ ok: true; tips: Tip[]; updatedAt: number } | { ok: false; error: string }> {
  const key = process.env["ISPORTS_API_KEY"];
  if (!key) return { ok: false, error: "Configure ISPORTS_API_KEY nos Secrets do servidor." };
  try {
    const now = new Date();
    const date = now.toISOString().slice(0,10);
    const url = `https://api.isportsapi.com/sport/football/schedule/basic?date=${date}&api_key=${encodeURIComponent(key)}`;
    const [scheduleResponse, live, cloudbet] = await Promise.all([
      fetch(url, { signal: AbortSignal.timeout(8000), redirect: "manual" }),
      fetchLiveScores(),
      fetchCloudbetFeed(),
    ]);
    if (!scheduleResponse.ok) return { ok: false, error: `iSports Schedule respondeu HTTP ${scheduleResponse.status}. Verifique se seu plano permite Schedule & Results Basic.` };
    const envelope = await scheduleResponse.json() as { code?: number; data?: unknown[] };
    if (envelope.code !== 0 || !Array.isArray(envelope.data)) return { ok: false, error: "Resposta de calendário da iSports inválida ou sem acesso ao endpoint." };
    const fixtures: Fixture[] = envelope.data.flatMap((raw) => {
      if (!raw || typeof raw !== "object") return [];
      const x = raw as Record<string, unknown>;
      const matchId = String(x["matchId"] ?? "");
      const home = String(x["homeName"] ?? ""), away = String(x["awayName"] ?? "");
      const kickoff = Number(x["matchTime"]) * 1000, status = Number(x["status"]);
      if (!matchId || !home || !away || !Number.isFinite(kickoff) || !Number.isFinite(status)) return [];
      return [{ matchId, league: String(x["leagueName"] ?? "Competição não informada"), home, away, kickoff, status,
        homeScore: Number(x["homeScore"] ?? 0), awayScore: Number(x["awayScore"] ?? 0),
        ...(Number.isFinite(Number(x["minute"])) ? { minute: Number(x["minute"]) } : {}) }];
    }).filter((f) => f.status >= 0 && f.status <= 4 && f.kickoff >= now.getTime() - 2 * 60 * 60_000 && f.kickoff <= now.getTime() + 24 * 60 * 60_000);
    const liveById = new Map(live.matches.map((m) => [m.id, m]));
    const context = fixtures.map((f) => {
      const m = liveById.get(f.matchId);
      return { ...f, phase: f.status === 0 ? "PRE-LIVE" : "AO VIVO",
        liveStats: m?.stats ?? null, observedAt: m?.observedAt ?? null, statsObservedAt: m?.statsObservedAt ?? null,
        cloudbetOdds: oddsForFixture(f.home, f.away, cloudbet.events) };
    });
    if (!context.length) return { ok: true, tips: [], updatedAt: Date.now() };
    const response = await generateResponse({
      model: "openai/gpt-6-astra",
      instructions: `Você é a IA analista do GolPulse. Use iSports para partidas e estatísticas e Cloudbet somente para odds reais recebidas no campo cloudbetOdds. Nunca invente forma recente, escalações, lesões, odds, estatísticas ou probabilidades. Para pré-live, se faltarem dados de desempenho/escalações, não trate odds isoladas como evidência suficiente: retorne "Observar" e confidence no máximo 45. Para ao vivo, se estatísticas estiverem ausentes ou atrasadas, retorne "Sem entrada" e confidence no máximo 40. Só indique mercado concreto quando os dados fornecidos sustentarem a análise. Odds decimais são preços do provedor, não probabilidades garantidas. Score/confidence mede qualidade da evidência, não chance de ganhar. Nunca recomende apostar nem prometa acerto. Português do Brasil. Retorne uma dica por partida, com riscos e dados ausentes. O sistema bloqueia qualquer dica acionável abaixo de ${MIN_TIP_CONFIDENCE}/100.`,
      input: [{ role: "user", content: `Data UTC: ${date}. Partidas iSports e odds Cloudbet (quando disponíveis): ${JSON.stringify(context)}` }],
      text: { format: { type: "json_schema", name: "golpulse_tips", schema, strict: true } },
      reasoning: { effort: "medium" }
    });
    let output = "";
    for (const item of response.output ?? []) if (item.type === "message") for (const c of item.content) if (c.type === "output_text") output += c.text;
    if (!output) return { ok: false, error: "A OpenAI não retornou dicas nesta tentativa." };
    const parsed = JSON.parse(output) as { tips: Tip[] };
    const allowed = new Set(fixtures.map((f) => f.matchId));
    const tips = parsed.tips.filter((t) => allowed.has(t.matchId)).slice(0,60).map((tip) =>
      tip.confidence < MIN_TIP_CONFIDENCE
        ? { ...tip, verdict: "Observar" as const, direction: "Sem sinal acionável" }
        : tip
    );
    return { ok: true, tips, updatedAt: Date.now() };
  } catch (error) {
    if (error instanceof PaymentRequiredError) return { ok: false, error: "Créditos do serviço de IA esgotados." };
    if (error instanceof RateLimitError) return { ok: false, error: "Limite de solicitações da IA atingido. Tente novamente mais tarde." };
    if (error instanceof GatewayError) console.error("golpulse_ai_tips", error.code, error.ids);
    else console.error("golpulse_ai_tips", error instanceof Error ? error.message : "unknown");
    return { ok: false, error: "Não foi possível gerar as dicas. Verifique a conexão iSports e o serviço OpenAI." };
  }
}
