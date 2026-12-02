DROP POLICY IF EXISTS "Comparações de score são públicas" ON public.bot_score_snapshots;
REVOKE SELECT ON public.bot_score_snapshots FROM anon, authenticated;
GRANT ALL ON public.bot_score_snapshots TO service_role;