export type MarketSummaryResponse =
  | {
      ok: true;
      summary: string;
      market: { question: string; slug: string };
      match: { home: string; away: string; homeScore: number; awayScore: number; minute: string };
    }
  | { ok: false; error: string };
