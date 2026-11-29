import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { didPickWin, resolvedOutcome } from "./comparison";
import type { BotScoreSnapshot, CompletedMatchesResponse, FinishedMatch } from "./results.types";

const resultCache = new Map<string, { at: number; value: Omit<FinishedMatch, "snapshots">[] }>();

function publicClient() {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Banco não configurado");
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) {
          headers.delete("Authorization");
        }
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

async function fetchFinishedForDate(date: string): Promise<Omit<FinishedMatch, "snapshots">[]> {
  const cached = resultCache.get(date);
  if (cached && Date.now() - cached.at < 5 * 60 * 1000) return cached.value;
  const key = process.env["ISPORTS_API_KEY"];
  if (!key) throw new Error("ISPORTS_NOT_CONFIGURED");
  const res = await fetch(
    `http://api.isportsapi.com/sport/football/schedule?api_key=${encodeURIComponent(key)}&date=${date}`,
  );
  if (!res.ok) throw new Error(`iSports ${res.status}`);
  const json = (await res.json()) as {
    code?: number;
    message?: string;
    data?: Record<string, unknown>[];
  };
  if (json.code !== 0) throw new Error(json.message ?? "Erro iSports");
  const value = (json.data ?? [])
    .filter((row) => Number(row["status"]) === -1)
    .map((row) => ({
      id: String(row["matchId"]),
      league: String(row["leagueName"] ?? ""),
      home: String(row["homeName"] ?? ""),
      away: String(row["awayName"] ?? ""),
      homeScore: Number(row["homeScore"] ?? 0),
      awayScore: Number(row["awayScore"] ?? 0),
      kickoff: Number(row["matchTime"] ?? 0) * 1000,
    }))
    .sort((a, b) => b.kickoff - a.kickoff);
  resultCache.set(date, { at: Date.now(), value });
  return value;
}

export async function fetchCompletedMatches(date: string): Promise<CompletedMatchesResponse> {
  let matches: Omit<FinishedMatch, "snapshots">[];
  try {
    matches = await fetchFinishedForDate(date);
  } catch (error) {
    if (error instanceof Error && error.message === "ISPORTS_NOT_CONFIGURED") {
      return { configured: false, date, matches: [] };
    }
    console.error("completed matches", error);
    return { configured: true, date, matches: [], error: "Não foi possível carregar os placares finais agora." };
  }

  try {
    const start = `${date}T00:00:00.000Z`;
    const endDate = new Date(`${date}T00:00:00.000Z`);
    endDate.setUTCDate(endDate.getUTCDate() + 1);
    const end = endDate.toISOString();
    const { data, error } = await publicClient()
      .from("bot_score_snapshots")
      .select("*")
      .gte("kickoff", start)
      .lt("kickoff", end)
      .order("captured_at", { ascending: false })
      .limit(1000);
    if (error) throw error;
    const byMatch = new Map<string, BotScoreSnapshot[]>();
    for (const snapshot of data ?? []) {
      const current = byMatch.get(snapshot.match_id) ?? [];
      current.push(snapshot);
      byMatch.set(snapshot.match_id, current);
    }
    return {
      configured: true,
      date,
      matches: matches.map((match) => ({ ...match, snapshots: byMatch.get(match.id) ?? [] })),
    };
  } catch (error) {
    console.error("score comparison", error);
    return {
      configured: true,
      date,
      matches: matches.map((match) => ({ ...match, snapshots: [] })),
      comparisonError: "Os placares chegaram, mas os scores salvos não puderam ser carregados.",
    };
  }
}

function stringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value !== "string") return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

/** Resolves a bounded batch of old snapshots; unresolved markets remain pending. */
export async function resolvePendingMarketResults(limit = 25): Promise<number> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const cutoff = new Date(Date.now() - 90 * 60 * 1000).toISOString();
  const { data: pending, error } = await supabaseAdmin
    .from("bot_score_snapshots")
    .select("market_id, pick, resolved_outcome")
    .is("resolved_outcome", null)
    .not("kickoff", "is", null)
    .lt("kickoff", cutoff)
    .order("kickoff", { ascending: true })
    .limit(limit);
  if (error) throw error;

  let resolved = 0;
  for (const snapshot of pending ?? []) {
    try {
      const res = await fetch(
        `https://gamma-api.polymarket.com/markets?id=${encodeURIComponent(snapshot.market_id)}`,
      );
      if (!res.ok) continue;
      const rows = (await res.json()) as Record<string, unknown>[];
      const market = rows.find((row) => String(row["id"]) === snapshot.market_id);
      if (!market) continue;
      const outcome = resolvedOutcome({
        closed: market["closed"] === true,
        outcomes: stringArray(market["outcomes"]),
        prices: stringArray(market["outcomePrices"]).map(Number),
      });
      if (!outcome) continue;
      const { error: updateError } = await supabaseAdmin
        .from("bot_score_snapshots")
        .update({
          resolved_outcome: outcome,
          pick_won: didPickWin(snapshot.pick, outcome),
          resolved_at: new Date().toISOString(),
        })
        .eq("market_id", snapshot.market_id)
        .is("resolved_outcome", null);
      if (updateError) throw updateError;
      resolved += 1;
    } catch (error) {
      console.error("market resolution", snapshot.market_id, error);
    }
  }
  return resolved;
}
