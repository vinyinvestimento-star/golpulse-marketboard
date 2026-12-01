import { generateResponse, GatewayError, PaymentRequiredError, RateLimitError } from "@lovable.dev/ai-gateway";
import { analyzeLive } from "./scoring";
import { findLiveMatch } from "./live";
import { fetchLiveScores, fetchPolymarketMarkets } from "./markets.server";
import type { Diagnosis, DiagnosisResponse } from "./diagnosis.types";

const INSTRUCTIONS = `Você é um analista que avalia a QUALIDADE DE EXECUÇÃO de uma possível entrada num mercado da Polymarket de um jogo de futebol ao vivo.
- Avalie liquidez, spread, volume, preço/odd, momento, placar e estatísticas do jogo (posse, chutes, ataques perigosos, escanteios) quando houver. Use só os dados fornecidos; não invente estatísticas, notícias ou escalações.
- Não diga para apostar nem garanta resultado; o parecer é informativo.
- "quality": Boa, Regular ou Fraca. "opinion": 2–3 frases. "risks": 2–4 riscos concretos e curtos. "limits": 1 frase sobre o que os dados não cobrem.
- Escreva em português.`;

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["quality", "opinion", "risks", "limits"],
  properties: {
    quality: { type: "string", enum: ["Boa", "Regular", "Fraca"] },
    opinion: { type: "string" },
    risks: { type: "array", items: { type: "string" } },
    limits: { type: "string" },
  },
};

export async function diagnoseMarket(marketId: string): Promise<DiagnosisResponse> {
  const [markets, live] = await Promise.all([fetchPolymarketMarkets(), fetchLiveScores()]);
  const market = markets.find((m) => m.id === marketId);
  if (!market) return { ok: false, error: "Mercado não encontrado ou já fechado." };
  const match = findLiveMatch(market, live.matches, Date.now());
  if (!match) return { ok: false, error: "Esta partida não está mais ao vivo." };
  const a = analyzeLive(market, match);
  if (!a.signalEligible) return { ok: false, error: `Sinal bloqueado: ${a.blockReasons.join(" · ")}` };
  const snapshot = {
    partida: { campeonato: match.league, mandante: match.home, visitante: match.away, placar: `${match.homeScore}-${match.awayScore}`, momento: match.minute, estatisticas_mandante_visitante: match.stats ?? "indisponíveis" },
    mercado: { titulo: market.question, resultados: market.outcomes, precos: market.prices, spread: market.spread, volume_24h_usd: market.volume24h, liquidez_usd: market.liquidity },
    bot: { score: a.score, veredito: a.verdict, lado: a.side, escolha: a.pick, preco_escolha: a.pickPrice, criterios: a.criteria },
  };
  try {
    const res = await generateResponse({
      model: "openai/gpt-6-astra",
      instructions: INSTRUCTIONS,
      input: [{ role: "user", content: `Dados atuais:\n${JSON.stringify(snapshot)}` }],
      text: { format: { type: "json_schema", name: "diagnostico", schema, strict: true } },
      reasoning: { effort: "low" },
    });
    let text = "";
    for (const item of res.output ?? []) {
      if (item.type === "message") for (const c of item.content) if (c.type === "output_text") text += c.text;
    }
    if (!text) return { ok: false, error: "A IA não produziu um diagnóstico." };
    return { ok: true, diagnosis: JSON.parse(text) as Diagnosis };
  } catch (e) {
    if (e instanceof PaymentRequiredError) return { ok: false, error: "Créditos de IA esgotados." };
    if (e instanceof RateLimitError) return { ok: false, error: "Muitas solicitações; tente em instantes." };
    if (e instanceof GatewayError) console.error("diagnosis", e.code, e.ids);
    else console.error("diagnosis", e);
    return { ok: false, error: "Não foi possível gerar o diagnóstico agora." };
  }
}
