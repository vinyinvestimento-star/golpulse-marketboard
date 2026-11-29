import type { Tables } from "@/integrations/supabase/types";

export type BotScoreSnapshot = Tables<"bot_score_snapshots">;

export type FinishedMatch = {
  id: string;
  league: string;
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
  kickoff: number;
  snapshots: BotScoreSnapshot[];
};

export type CompletedMatchesResponse = {
  configured: boolean;
  date: string;
  matches: FinishedMatch[];
  error?: string;
  comparisonError?: string;
};
