import { analyzeLive } from "./scoring";
import { findLiveMatch } from "./live";
import { fetchLiveScores, fetchPolymarketMarkets } from "./markets.server";
import { fetchCompletedMatches } from "./results.server";
import { escapeTelegramHtml } from "./alerts";

export type TelegramUpdate = {
  update_id: number;
  message?: {
    text?: string | undefined;
    chat: { id: number };
    from?: { username?: string | undefined } | undefined;
  } | undefined;
  edited_message?: {
    text?: string | undefined;
    chat: { id: number };
    from?: { username?: string | undefined } | undefined;
  } | undefined;
};

export type TelegramAlert = {
  market_id: string;
  question: string;
  home_name: string;
  away_name: string;
  live_home_score: number;
  live_away_score: number;
  score: number;
  verdict: string;
  side: string;
  pick: string;
  pick_price: number;
};

export async function sendTelegramMessage(chatId: number, text: string): Promise<void> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const telegramKey = process.env["TELEGRAM_API_KEY"];
  if (!lovableKey || !telegramKey) throw new Error("Telegram não configurado");
  const response = await fetch("https://connector-gateway.lovable.dev/telegram/sendMessage", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": telegramKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true }),
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`Telegram ${response.status}: ${body}`);
  const parsed = JSON.parse(body) as { ok?: boolean; description?: string };
  if (parsed.ok === false) throw new Error(`Telegram: ${parsed.description ?? "falha ao enviar"}`);
}

export function formatStrongAlerts(alerts: TelegramAlert[]): string {
  const lines = alerts.map(
    (alert) =>
      `<b>${escapeTelegramHtml(alert.home_name)} ${alert.live_home_score}–${alert.live_away_score} ${escapeTelegramHtml(alert.away_name)}</b>\n` +
      `${escapeTelegramHtml(alert.question)}\nScore ${alert.score}/100 · ${alert.side} ${escapeTelegramHtml(alert.pick)} a ${Math.round(alert.pick_price * 100)}¢`,
  );
  return `<b>Entrada Forte no Radar</b>\n\n${lines.join("\n\n")}\n\nSinal informativo; não é recomendação de aposta.`;
}

const HELP =
  "<b>GolBot no Telegram</b>\n\n" +
  "/radar — maiores scores dos jogos ao vivo\n" +
  "/resultados — placares finais e scores salvos\n" +
  "/alertas — ligar alertas de Entrada Forte\n" +
  "/parar — desligar alertas\n\n" +
  "Os sinais são informativos e não são recomendações de aposta.";

async function radarReply(): Promise<string> {
  const [markets, live] = await Promise.all([fetchPolymarketMarkets(), fetchLiveScores()]);
  if (!live.configured) return "Os placares da iSports não estão configurados.";
  if (live.error) return "A iSports está indisponível agora. Tente novamente em instantes.";
  const rows = markets
    .map((market) => {
      const match = findLiveMatch(market, live.matches, Date.now());
      return match ? { market, match, analysis: analyzeLive(market, match) } : null;
    })
    .filter((row) => row !== null)
    .filter((row) => row.analysis.signalEligible)
    .sort((a, b) => b.analysis.score - a.analysis.score)
    .slice(0, 5);
  if (!rows.length) return "Nenhum mercado ao vivo encontrado agora.";
  const lines = rows.map(
    ({ market, match, analysis }) =>
      `<b>${escapeTelegramHtml(match.home)} ${match.homeScore}–${match.awayScore} ${escapeTelegramHtml(match.away)}</b>\n` +
      `${escapeTelegramHtml(market.question)}\nScore ${analysis.score}/100 · ${analysis.verdict} · ${analysis.side} ${escapeTelegramHtml(analysis.pick)} a ${Math.round(analysis.pickPrice * 100)}¢`,
  );
  return `<b>Radar ao vivo</b>\n\n${lines.join("\n\n")}\n\nSinais informativos; não são recomendações de aposta.`;
}

async function resultsReply(): Promise<string> {
  const date = new Date().toISOString().slice(0, 10);
  const response = await fetchCompletedMatches(date);
  if (!response.configured) return "Os resultados da iSports não estão configurados.";
  if (response.error) return response.error;
  const matches = response.matches.slice(0, 5);
  if (!matches.length) return "Nenhuma partida finalizada hoje.";
  const lines = matches.map((match) => {
    const final = `<b>${escapeTelegramHtml(match.home)} ${match.homeScore}–${match.awayScore} ${escapeTelegramHtml(match.away)}</b>`;
    const snapshot = match.snapshots[0];
    if (!snapshot) return `${final}\nSem score salvo pelo Radar.`;
    const outcome = snapshot.pick_won === null
      ? "mercado ainda não resolvido"
      : snapshot.pick_won
        ? "escolha acertou"
        : "escolha errou";
    return `${final}\nScore ${snapshot.score}/100 · ${escapeTelegramHtml(snapshot.pick)} · ${outcome}`;
  });
  return `<b>Partidas finalizadas</b>\n\n${lines.join("\n\n")}`;
}

/** Called only after the public webhook has verified Telegram's secret header. */
export async function handleTelegramUpdate(update: TelegramUpdate): Promise<void> {
  const message = update.message ?? update.edited_message;
  if (!message) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error: insertError } = await supabaseAdmin.from("telegram_updates").insert({
    update_id: update.update_id,
    chat_id: message.chat.id,
    text: message.text?.slice(0, 4096) ?? null,
  });
  if (insertError?.code === "23505") return;
  if (insertError) throw insertError;

  const text = message.text?.trim() ?? "";
  const command = text.split(/\s+/, 1)[0]?.split("@", 1)[0]?.toLowerCase() ?? "";
  let reply: string;
  if (command === "/start" || command === "/alertas") {
    const { error } = await supabaseAdmin.from("telegram_subscribers").upsert({
      chat_id: message.chat.id,
      username: message.from?.username ?? null,
      alerts_enabled: true,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    reply = `${HELP}\n\n<b>Alertas ligados.</b> Você receberá cada mercado de Entrada Forte no máximo uma vez.`;
  } else if (command === "/parar") {
    const { error } = await supabaseAdmin
      .from("telegram_subscribers")
      .upsert({ chat_id: message.chat.id, alerts_enabled: false, updated_at: new Date().toISOString() });
    if (error) throw error;
    reply = "Alertas desligados. Envie /alertas para ligar novamente.";
  } else if (command === "/radar") {
    reply = await radarReply();
  } else if (command === "/resultados") {
    reply = await resultsReply();
  } else {
    reply = HELP;
  }
  await sendTelegramMessage(message.chat.id, reply);
}
