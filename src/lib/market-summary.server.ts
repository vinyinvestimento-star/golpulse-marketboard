import { analyze } from "./scoring";
import { findBestLiveMarket } from "./market-search";
import { fetchLiveScores, fetchPolymarketMarkets } from "./markets.server";
import { createResponsesCall } from "./ai/responses.server";
import type { MarketSummaryResponse } from "./market-summary.types";

const INSTRUCTIONS = `Você resume factualmente o contexto de uma partida de futebol ao vivo e os dados de um mercado da Polymarket.
Regras obrigatórias:
- Nunca recomende, sugira ou indique apostas, entradas, BACK, LAY, lado favorito ou decisão financeira.
- Use somente os dados fornecidos. Não invente notícias, escalações, lesões, clima, estatísticas ou acontecimentos.
- Não trate preços do mercado ou o score interno como probabilidades garantidas nem como recomendação.
- Explique que o score interno resume liquidez, volume, spread e preço, sem avaliar o resultado esportivo.
- Escreva em português, com no máximo 220 palavras e três títulos: "Contexto do jogo", "Dados do mercado" e "Limitações".
- Se algum dado estiver ausente ou desatualizado, diga isso sem suprir a lacuna com suposições.
- Termine exatamente com: "Resumo informativo; não é recomendação de aposta."`;

export async function summarizeLiveMarketContext(
  request: Request,
  query: string,
  apiKey: string,
): Promise<MarketSummaryResponse> {
  const [markets, live] = await Promise.all([fetchPolymarketMarkets(), fetchLiveScores()]);
  if (!live.configured) return { ok: false, error: "Os placares ao vivo não estão configurados." };
  if (!live.matches.length) {
    return { ok: false, error: live.error ?? "Não há partidas ao vivo para resumir agora." };
  }

  const selected = findBestLiveMarket(query, markets, live.matches);
  if (!selected) {
    return { ok: false, error: "Não encontrei essa partida ou mercado entre os jogos ao vivo. Tente informar os dois times ou o título do mercado." };
  }

  const { market, match } = selected;
  const analysis = analyze(market);
  const snapshot = {
    consulta_informada: query,
    partida: {
      campeonato: match.league,
      mandante: match.home,
      visitante: match.away,
      placar: `${match.homeScore} a ${match.awayScore}`,
      momento: match.minute,
      inicio_timestamp_ms: match.kickoff,
    },
    mercado: {
      titulo: market.question,
      resultados: market.outcomes,
      precos: market.prices,
      spread: market.spread,
      volume_24h_usd: market.volume24h,
      volume_total_usd: market.volume,
      liquidez_usd: market.liquidity,
      inicio: market.gameStart,
      score_interno_de_qualidade_do_mercado: analysis.score,
    },
  };

  const { result } = createResponsesCall(
    request,
    { baseURL: "https://ai.gateway.lovable.dev/v1", apiKey, model: "openai/gpt-6-astra" },
    [{ role: "user", content: `Resuma este retrato atual da partida e do mercado, seguindo todas as restrições:\n${JSON.stringify(snapshot)}` }],
    INSTRUCTIONS,
  );
  const summary = (await result.text).trim();
  if (!summary) return { ok: false, error: "A IA concluiu a solicitação sem produzir um resumo." };

  return {
    ok: true,
    summary,
    market: { question: market.question, slug: market.slug },
    match: {
      home: match.home,
      away: match.away,
      homeScore: match.homeScore,
      awayScore: match.awayScore,
      minute: match.minute,
    },
  };
}
