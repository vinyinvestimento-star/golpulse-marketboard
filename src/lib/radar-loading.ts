import type { LiveMatch, LiveScores, Market } from "./markets.functions";
import { findLiveMatch } from "./live";

export type RadarSnapshot = {
  rows: { m: Market; lm: LiveMatch }[];
  live: LiveScores;
  connectionError?: string;
};

export const radarSnapshotKey = ["radar", "last-snapshot"] as const;

export async function loadRadarSnapshot(
  getMarkets: () => Promise<Market[]>,
  getLiveScores: () => Promise<LiveScores>,
  previous?: RadarSnapshot,
): Promise<RadarSnapshot> {
  try {
    const [markets, live] = await Promise.all([getMarkets(), getLiveScores()]);
    const now = Date.now();
    const rows: RadarSnapshot["rows"] = [];
    for (const m of markets) {
      const lm = findLiveMatch(m, live.matches, now);
      if (lm) rows.push({ m, lm });
    }
    return { rows, live };
  } catch {
    return {
      rows: previous?.rows ?? [],
      live: previous?.live ?? { configured: true, matches: [] },
      connectionError: previous
        ? "Não foi possível atualizar. Os últimos dados exibidos podem estar desatualizados. Tente novamente."
        : "Não foi possível conectar para carregar os jogos. Tente novamente.",
    };
  }
}