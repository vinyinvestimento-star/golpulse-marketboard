CREATE TABLE public.bot_score_snapshots (
  market_id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL,
  question TEXT NOT NULL,
  slug TEXT NOT NULL,
  league TEXT NOT NULL,
  home_name TEXT NOT NULL,
  away_name TEXT NOT NULL,
  kickoff TIMESTAMPTZ,
  live_home_score INTEGER NOT NULL,
  live_away_score INTEGER NOT NULL,
  live_minute TEXT NOT NULL DEFAULT '',
  score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100),
  verdict TEXT NOT NULL CHECK (verdict IN ('Entrada Forte', 'Observar', 'Evitar')),
  side TEXT NOT NULL CHECK (side IN ('BACK', 'LAY')),
  pick TEXT NOT NULL,
  pick_price DOUBLE PRECISION NOT NULL CHECK (pick_price >= 0 AND pick_price <= 1),
  criteria JSONB NOT NULL DEFAULT '[]'::jsonb,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  captured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_outcome TEXT,
  pick_won BOOLEAN,
  resolved_at TIMESTAMPTZ
);
GRANT SELECT ON public.bot_score_snapshots TO anon, authenticated;
GRANT ALL ON public.bot_score_snapshots TO service_role;
ALTER TABLE public.bot_score_snapshots ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Comparações de score são públicas" ON public.bot_score_snapshots FOR SELECT TO anon, authenticated USING (true);
CREATE INDEX bot_score_snapshots_match_id_idx ON public.bot_score_snapshots (match_id);
CREATE INDEX bot_score_snapshots_captured_at_idx ON public.bot_score_snapshots (captured_at DESC);

CREATE TABLE public.telegram_subscribers (
  chat_id BIGINT PRIMARY KEY,
  username TEXT,
  alerts_enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT ALL ON public.telegram_subscribers TO service_role;
ALTER TABLE public.telegram_subscribers ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.telegram_updates (
  update_id BIGINT PRIMARY KEY,
  chat_id BIGINT NOT NULL,
  text TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT ALL ON public.telegram_updates TO service_role;
ALTER TABLE public.telegram_updates ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.telegram_alert_deliveries (
  chat_id BIGINT NOT NULL,
  market_id TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (chat_id, market_id)
);
GRANT ALL ON public.telegram_alert_deliveries TO service_role;
ALTER TABLE public.telegram_alert_deliveries ENABLE ROW LEVEL SECURITY;
