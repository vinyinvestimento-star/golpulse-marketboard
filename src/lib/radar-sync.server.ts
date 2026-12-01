import type { TablesInsert } from "@/integrations/supabase/types";
import { findLiveMatch } from "./live";
import { analyzeLive } from "./scoring";
import { fetchLiveScores, fetchPolymarketMarkets } from "./markets.server";
import { resolvePendingMarketResults } from "./results.server";
import { formatStrongAlerts, sendTelegramMessage, type TelegramAlert } from "./telegram.server";
import { selectNewAlerts } from "./alerts";

async function deliverStrongAlerts(strong: TelegramAlert[]): Promise<number> {
  if (!strong.length) return 0;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: subscribers, error: subscribersError } = await supabaseAdmin
    .from("telegram_subscribers")
    .select("chat_id")
    .eq("alerts_enabled", true);
  if (subscribersError) throw subscribersError;
  if (!subscribers?.length) return 0;

  const { data: deliveries, error: deliveriesError } = await supabaseAdmin
    .from("telegram_alert_deliveries")
    .select("chat_id, market_id")
    .in("market_id", strong.map((alert) => alert.market_id));
  if (deliveriesError) throw deliveriesError;

  let sent = 0;
  for (const subscriber of subscribers) {
    const delivered = new Set(
      (deliveries ?? [])
        .filter((delivery) => delivery.chat_id === subscriber.chat_id)
        .map((delivery) => delivery.market_id),
    );
    // A digest is capped; any remaining new alerts are considered on the next run.
    const fresh = selectNewAlerts(strong, delivered).slice(0, 5);
    if (!fresh.length) continue;
    try {
      await sendTelegramMessage(subscriber.chat_id, formatStrongAlerts(fresh));
      const { error } = await supabaseAdmin.from("telegram_alert_deliveries").insert(
        fresh.map((alert) => ({ chat_id: subscriber.chat_id, market_id: alert.market_id })),
      );
      if (error) throw error;
      sent += fresh.length;
    } catch (error) {
      console.error("telegram alert", subscriber.chat_id, error);
    }
  }
  return sent;
}

/** One scheduled run saves live scores, emits alerts and resolves finished markets. */
export async function syncRadarAndAlerts() {
  const [markets, live] = await Promise.all([fetchPolymarketMarkets(), fetchLiveScores()]);
  if (!live.configured) throw new Error("Fontes de futebol não configuradas");
  if (live.error) throw new Error("Fontes de futebol indisponíveis");

  const now = new Date().toISOString();
  const snapshots: TablesInsert<"bot_score_snapshots">[] = [];
  for (const market of markets) {
    const match = findLiveMatch(market, live.matches, Date.now());
    if (!match) continue;
    const analysis = analyzeLive(market, match);
    if (!analysis.signalEligible) continue;
    snapshots.push({
      market_id: market.id,
      match_id: match.id,
      question: market.question,
      slug: market.slug,
      league: match.league,
      home_name: match.home,
      away_name: match.away,
      kickoff: match.kickoff > 0 ? new Date(match.kickoff).toISOString() : null,
      live_home_score: match.homeScore,
      live_away_score: match.awayScore,
      live_minute: match.minute,
      score: analysis.score,
      verdict: analysis.verdict,
      side: analysis.side,
      pick: analysis.pick,
      pick_price: analysis.pickPrice,
      criteria: analysis.criteria,
      captured_at: now,
    });
  }

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  if (snapshots.length) {
    const { error } = await supabaseAdmin
      .from("bot_score_snapshots")
      .upsert(snapshots, { onConflict: "market_id" });
    if (error) throw error;
  }

  const strong = snapshots
    .filter((snapshot) => snapshot.verdict === "Entrada Forte")
    .sort((a, b) => b.score - a.score)
    .map((snapshot) => ({
      market_id: snapshot.market_id,
      question: snapshot.question,
      home_name: snapshot.home_name,
      away_name: snapshot.away_name,
      live_home_score: snapshot.live_home_score,
      live_away_score: snapshot.live_away_score,
      score: snapshot.score,
      verdict: snapshot.verdict,
      side: snapshot.side,
      pick: snapshot.pick,
      pick_price: snapshot.pick_price,
    }));
  const alerts = await deliverStrongAlerts(strong);
  const resolved = await resolvePendingMarketResults();
  return { saved: snapshots.length, strong: strong.length, alerts, resolved };
}
