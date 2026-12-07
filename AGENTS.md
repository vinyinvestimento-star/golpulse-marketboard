<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- Fetch open markets from all live football event pages via Gamma keyset cursors, deduplicate IDs, and cache completed data briefly; confirm fixtures against the reconciled football feed before display so top-volume limits do not hide live markets.

- New AI Gateway calls use @lovable.dev/ai-gateway (generateResponse, json_schema output) in *.server.ts; why: typed SDK replaces the legacy Vercel AI SDK path.
- iSports /football/stats is fetched alongside livescores (same 60s cache) and attached as optional LiveMatch.stats; scoring adds "Domínio em campo" (weight 15, others rescaled) only when stats exist; why: one extra call per refresh keeps under rate limits and markets without stats keep the original score.
- Radar loading returns a recoverable connection state and retains the last snapshot in the per-router QueryClient; why: a failed RPC refresh must not replace the entire screen with an error boundary, and retained data must be marked stale.

- Live football uses iSports as primary and Sportmonks as automatic fallback through its server-side connector; provider transports and the aggregate feed share short-lived completed-data caches and per-instance request budgets; why: contain polling and retries without pretending to enforce a global quota.
- Scope pending market, feed and provider work to the originating HTTP Request through RequestWork; never share unresolved I/O across requests. Why: the deployed runtime cannot settle promises owned by ended requests.
- All live signal consumers use analyzeLive, including the radar, diagnosis and Telegram; why: safety blocks must not be bypassed on a sibling path.
- Reconcile conservative fixture identities before market association, retain IDs across outages, and prefer fresh alternative data over stale primary data; why: prevent duplicate games and unstable selection while preserving conflict detection.
- Render locale-dependent timestamps only after hydration; why: server and visitor time zones can differ and break initial rendering.
- Use optional browser bearer middleware instead of the generated attacher, skipping client initialization only when public auth configuration is absent; why: public radar RPCs must not depend on auth configuration, while protected RPCs still enforce server authentication.
- Odds provider credentials use the linked server-side connector gateway; why: keep provider keys out of browser code and repository files.
