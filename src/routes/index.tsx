import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { getDiagnosis } from "@/lib/diagnosis.functions";
import { getFootballTips } from "@/lib/ai-tips.functions";
import { useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, Search, Radio, Star, Power } from "lucide-react";
import { getLiveScores, getMarkets } from "@/lib/markets.functions";
import { loadRadarSnapshot, radarSnapshotKey, type RadarSnapshot } from "@/lib/radar-loading";
import { Button } from "@/components/ui/button";
import { readFavorites, writeFavorites } from "@/lib/favorites";
import { analyzeLive, money, simulateEntry, type Verdict } from "@/lib/scoring";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "GolPulse MarketBoard — Futebol ao Vivo | iSports + Sportmonks" },
      { name: "description", content: "Mercados de futebol ao vivo da Polymarket com iSports, reserva Sportmonks, validação de partidas e score de mercado." },
      { property: "og:title", content: "GolPulse MarketBoard — Futebol e inteligência ao vivo" },
      { property: "og:description", content: "Mercados da Polymarket ao vivo com iSports, reserva Sportmonks, validação das fontes e score de entrada." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: async ({ context }) => {
    const snapshot = await loadRadarSnapshot(getMarkets, getLiveScores,
      context.queryClient.getQueryData<RadarSnapshot>(radarSnapshotKey));
    context.queryClient.setQueryData(radarSnapshotKey, snapshot);
    return snapshot;
  },
  component: Index,
});

const verdictCls: Record<Verdict, string> = {
  "Entrada Forte": "bg-good/15 text-good",
  Observar: "bg-warn/15 text-warn",
  Evitar: "bg-bad/15 text-bad",
  Bloqueado: "bg-bad/15 text-bad",
};

function Index() {
  const snapshot = Route.useLoaderData();
  const { rows, live, connectionError } = snapshot;
  const { queryClient } = Route.useRouteContext();
  useEffect(() => {
    queryClient.setQueryData(radarSnapshotKey, snapshot);
  }, [queryClient, snapshot]);
  const router = useRouter();
  const [q, setQ] = useState("");
  const [side, setSide] = useState<"Todos" | "BACK" | "LAY">("Todos");
  const [verdict, setVerdict] = useState<Verdict | "all">("all");
  const [sort, setSort] = useState("score");
  const [marketCategory, setMarketCategory] = useState("Todos");
  const [phase, setPhase] = useState<"Todos" | "Ao vivo" | "Pré-live">("Todos");

  const [livePx, setLivePx] = useState<Record<string, { bid: number; ask: number }>>({});
  const [wsOn, setWsOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState<number | undefined>();
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [showFavorites, setShowFavorites] = useState(false);
  const marketListRef = useRef<HTMLElement>(null);
  const hasTrackedMarketView = useRef(false);

  const [botOn, setBotOn] = useState(true);
  useEffect(() => {
    setFavorites(readFavorites(window.localStorage));
    setBotOn(window.localStorage.getItem("golbot:on") !== "0");
  }, []);
  const toggleBot = () => setBotOn((on) => {
    window.localStorage.setItem("golbot:on", on ? "0" : "1");
    return !on;
  });

  const toggleFavorite = (id: string) => {
    setFavorites((current) => {
      const next = current.includes(id) ? current.filter((savedId) => savedId !== id) : [...current, id];
      writeFavorites(next, window.localStorage);
      return next;
    });
  };

  const liveMatches = live.matches;

  const wsIds = useMemo(() => rows.map((r) => r.m.tokenIds[0]).filter(Boolean).join(","), [rows]);
  useEffect(() => {
    if (!wsIds) return;
    const ids = wsIds.split(",");
    const ws = new WebSocket("wss://ws-subscriptions-clob.polymarket.com/ws/market");
    let ping: ReturnType<typeof setInterval>;
    ws.onopen = () => {
      setWsOn(true);
      ws.send(JSON.stringify({ assets_ids: ids, type: "market" }));
      ping = setInterval(() => ws.readyState === 1 && ws.send("PING"), 10000);
    };
    ws.onclose = () => setWsOn(false);
    ws.onmessage = (ev) => {
      if (typeof ev.data !== "string" || ev.data === "PONG") return;
      try {
        const msgs = [JSON.parse(ev.data)].flat() as Record<string, unknown>[];
        const upd: Record<string, { bid: number; ask: number }> = {};
        for (const m of msgs) {
          if (m["event_type"] === "price_change") {
            for (const c of (m["price_changes"] as Record<string, string>[]) ?? []) {
              const bid = Number(c["best_bid"]), ask = Number(c["best_ask"]);
              if (c["asset_id"] && bid > 0 && ask > 0) upd[c["asset_id"]] = { bid, ask };
            }
          } else if (m["event_type"] === "book") {
            const bids = (m["bids"] as { price: string }[]) ?? [], asks = (m["asks"] as { price: string }[]) ?? [];
            const bid = Math.max(0, ...bids.map((b) => Number(b.price))), ask = Math.min(1, ...asks.map((a) => Number(a.price)));
            if (bid > 0 && ask < 1) upd[String(m["asset_id"])] = { bid, ask };
          }
        }
        if (Object.keys(upd).length) setLivePx((p) => ({ ...p, ...upd }));
      } catch { /* ignore */ }
    };
    return () => { clearInterval(ping); ws.close(); };
  }, [wsIds]);

  const refresh = async () => {
    setBusy(true);
    try {
      await router.invalidate();
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const t = setInterval(() => { void router.invalidate(); }, 60000);
    return () => clearInterval(t);
  }, [router]);

  const lmById0 = useMemo(() => new Map(rows.map((r) => [r.m.id, r.lm])), [rows]);
  const all = useMemo(() => rows.map(({ m }) => {
    const lp = m.tokenIds[0] ? livePx[m.tokenIds[0]] : undefined;
    const match = lmById0.get(m.id);
    const checkedAt = now ?? live.fetchedAt ?? 0;
    if (!lp) return analyzeLive(m, match, checkedAt);
    const yes = (lp.bid + lp.ask) / 2;
    return analyzeLive({ ...m, prices: [yes, 1 - yes], spread: lp.ask - lp.bid }, match, checkedAt);
  }), [rows, livePx, lmById0, now, live.fetchedAt]);
  const lmById = useMemo(() => new Map(rows.map((r) => [r.m.id, r.lm])), [rows]);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [selectedMarketId, setSelectedMarketId] = useState<string | null>(null);
  const [stake, setStake] = useState("10");
  const diagnose = useServerFn(getDiagnosis);
  const requestFootballTips = useServerFn(getFootballTips);
  const footballTips = useMutation({ mutationFn: () => requestFootballTips() });
  const diag = useMutation({ mutationFn: (marketId: string) => diagnose({ data: { marketId } }) });
  const radarMatches = useMemo(() => {
    const n = new Map<string, number>();
    for (const r of rows) n.set(r.lm.id, (n.get(r.lm.id) ?? 0) + 1);
    return liveMatches.map((m) => ({ m, n: n.get(m.id) ?? 0 })).sort((a, b) => b.n - a.n);
  }, [rows, liveMatches]);
  const selectedMatch = liveMatches.find((m) => m.id === selectedMatchId) ?? radarMatches[0]?.m;
  const selectedMarkets = useMemo(
    () => all.filter((m) => lmById.get(m.id)?.id === selectedMatch?.id).sort((a, b) => b.score - a.score),
    [all, lmById, selectedMatch],
  );
  const pickedMarket = selectedMarkets.find((m) => m.id === selectedMarketId) ?? selectedMarkets[0];
  const sim = pickedMarket ? simulateEntry(Number(stake.replace(",", ".")), pickedMarket.pickPrice) : null;

  const categoryOf = (question: string) => {
    const v = question.toLowerCase();
    if (/corner|escanteio/.test(v)) return "Escanteios";
    if (/card|cartão|booking/.test(v)) return "Cartões";
    if (/both teams|ambas marcam|btts/.test(v)) return "Ambas marcam";
    if (/handicap|spread/.test(v)) return "Handicap";
    if (/double chance|dupla chance/.test(v)) return "Dupla chance";
    if (/correct score|placar correto/.test(v)) return "Placar correto";
    if (/total goals|over|under|gols/.test(v)) return "Gols";
    if (/next goal|próximo gol|first goal/.test(v)) return "Próximo gol";
    if (/winner|win|draw|result|moneyline|1x2/.test(v)) return "Resultado 1X2";
    return "Outros";
  };
  const categories = ["Todos", "Resultado 1X2", "Dupla chance", "Gols", "Ambas marcam", "Handicap", "Escanteios", "Cartões", "Próximo gol", "Placar correto", "Outros"];
  const list = useMemo(() => {
    let l = all.filter((m) => m.question.toLowerCase().includes(q.toLowerCase()));
    if (marketCategory !== "Todos") l = l.filter((m) => categoryOf(m.question) === marketCategory);
    if (phase === "Ao vivo") l = l.filter((m) => lmById.has(m.id));
    if (phase === "Pré-live") l = l.filter((m) => !lmById.has(m.id));
    if (showFavorites) l = l.filter((m) => favorites.includes(m.id));
    if (side !== "Todos") l = l.filter((m) => m.side === side);
    if (verdict !== "all") l = l.filter((m) => m.verdict === verdict);
    const key = { score: "score", v24: "volume24h", liq: "liquidity", vol: "volume" }[sort] as "score";
    return [...l].sort((a, b) => (sort === "date" ? (a.date ?? "").localeCompare(b.date ?? "") : (b[key] as number) - (a[key] as number)));
  }, [all, q, side, verdict, sort, showFavorites, favorites, marketCategory, phase, lmById]);
  const count = (v: Verdict) => all.filter((m) => m.verdict === v).length;
  const favoriteLiveCount = all.filter((m) => favorites.includes(m.id)).length;
  const firstVisibleMarketId = list.find((m) => lmById.has(m.id))?.id;

  useEffect(() => {
    const section = marketListRef.current;
    if (!section || !firstVisibleMarketId || hasTrackedMarketView.current) return;
    const observer = new IntersectionObserver((entries) => {
      if (hasTrackedMarketView.current || !entries.some((entry) => entry.isIntersecting)) return;
      hasTrackedMarketView.current = true;
      window.__lovableEvents?.track?.("project.live_scored_market_viewed");
      observer.disconnect();
    });
    observer.observe(section);
    return () => observer.disconnect();
  }, [firstVisibleMarketId]);

  const emptyNote = showFavorites
    ? favorites.length === 0
      ? "Toque na estrela de um mercado para salvá-lo nos favoritos."
      : "Nenhum favorito em jogo agora ou com estes filtros."
    : !live.configured
      ? "Configure a iSports ou conecte a Sportmonks para ver os jogos ao vivo."
      : live.error
        ? live.error
        : liveMatches.length === 0
          ? "Nenhum jogo ao vivo agora."
          : "Nenhum mercado aberto para os jogos ao vivo.";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <div>
            <div className="flex items-center gap-2"><span className="text-lg font-bold">GolPulse</span><span className="rounded bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary">SÓ AO VIVO</span></div>
            <p className="text-xs text-muted-foreground">Central de inteligência do futebol · iSports + Sportmonks + IA</p>
            <p className="text-[10px] text-muted-foreground">{live.fetchedAt ? `Dados de futebol atualizados às ${now === undefined ? "—" : new Date(live.fetchedAt).toLocaleTimeString("pt-BR")}` : "Aguardando atualização dos dados de futebol"}</p>
          </div>
          <div className="flex items-center gap-2">
          <button onClick={toggleBot} role="switch" aria-checked={botOn} aria-label="Ligar ou desligar o bot" className={`flex shrink-0 items-center gap-2 rounded-md border px-3 py-2 text-xs font-semibold shadow-sm ${botOn ? "border-good bg-good/15 text-good" : "border-border bg-card text-muted-foreground"}`}>
            <Power className="h-4 w-4" /> Bot {botOn ? "ligado" : "desligado"}
          </button>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => { void refresh(); }} className="shrink-0">
            <span className={`h-2 w-2 rounded-full ${wsOn ? "bg-good animate-pulse" : "bg-muted-foreground"}`} title="WebSocket" /><span className="hidden sm:inline">{wsOn ? "Preços ao vivo" : "Offline"}</span> <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} /> Atualizar
          </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-4 px-5 py-5">
        <section aria-label="Status das APIs" className="border-b border-border pb-3">
          <div className="mb-2 flex flex-wrap justify-between gap-2 text-xs"><strong>Fontes de futebol</strong><span className="text-muted-foreground">{live.fallbackActive ? "Reserva Sportmonks ativa" : "iSports principal · Sportmonks reserva"}</span></div>
          <div className="grid gap-3 sm:grid-cols-2">{live.providers?.map((provider) => (
            <div key={provider.id} className="min-w-0 text-xs">
              <div className="flex flex-wrap items-center gap-2"><strong>{provider.name}</strong><span className={provider.state === "online" ? "text-good" : provider.state === "degraded" || provider.state === "limited" ? "text-warn" : "text-bad"}>{({ online: "Online", degraded: "Parcial", offline: "Indisponível", unconfigured: "Não configurada", limited: "Limitada" })[provider.state]}</span></div>
              <p className="mt-1 text-muted-foreground">{provider.detail}</p>
              <p className="mt-1 font-mono text-[10px] text-muted-foreground">Chamadas {provider.requests} · Cache {provider.cacheHits} · Tentativas {provider.retries} · Falhas {provider.failures} · Latência {provider.latencyMs ?? "—"} ms · Cota {provider.remaining ?? "—"}</p>
              {provider.lastSuccess && <p className="text-[10px] text-muted-foreground">Último sucesso: {now === undefined ? "—" : new Date(provider.lastSuccess).toLocaleTimeString("pt-BR")}</p>}
            </div>
          ))}</div>
          {live.error && <p role="alert" className="mt-2 text-xs text-bad">{live.error}</p>}
        </section>
        {connectionError && <p role="alert" className="border-l-2 border-warn bg-warn/10 px-3 py-2 text-sm text-foreground">{connectionError}</p>}
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4">
        <section aria-label="Radar de jogos" className="rounded-lg border border-border bg-card p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold"><Radio className="h-4 w-4 text-primary" /> Radar de jogos — em campo agora</div>
            <span className="font-mono text-xs text-muted-foreground">{liveMatches.length} jogos</span>
          </div>
          {connectionError && !liveMatches.length ? <p className="text-xs text-muted-foreground">Aguardando conexão para carregar os jogos.</p>
            : !live.configured ? <p className="text-xs text-muted-foreground">Configure a iSports ou conecte a Sportmonks para ver placares ao vivo.</p>
            : liveMatches.length === 0 ? <p className="text-xs text-muted-foreground">Nenhum jogo ao vivo agora.</p>
            : <div className="grid max-h-[420px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 xl:grid-cols-3">{radarMatches.map(({ m, n }) => (
                <button key={m.id} onClick={() => setSelectedMatchId(m.id)} aria-pressed={selectedMatchId === m.id} className={`rounded-md border px-3 py-2 text-left text-xs ${selectedMatchId === m.id ? "border-primary bg-primary/10 ring-1 ring-primary" : "border-border bg-background hover:border-primary/50"}`}>
                  <div className="flex justify-between gap-2 text-[10px] text-muted-foreground"><span className="truncate">{m.league} {m.minute && `· ${m.minute}`}</span><span className={`shrink-0 font-mono ${n ? "text-primary" : ""}`}>{n} merc.</span></div>
                  <div className="flex justify-between font-medium"><span className="truncate">{m.home}</span><span className="font-mono">{m.homeScore}</span></div>
                  <div className="flex justify-between font-medium"><span className="truncate">{m.away}</span><span className="font-mono">{m.awayScore}</span></div>
                  <div className="mt-1 text-[10px] text-muted-foreground">{m.source === "sportmonks" ? "Sportmonks" : "iSports"} · {m.integrity?.state === "stale" ? "Dados atrasados" : m.integrity?.state === "conflict" ? "Divergência entre fontes" : m.integrity?.state === "verified" ? "Fontes conferidas" : "Fonte única"}</div>
                </button>))}</div>}
        </section>

        <section aria-label="Dicas pré-live e ao vivo com IA" className="rounded-lg border border-primary/40 bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><div className="font-semibold text-primary">GolPulse AI · Pré-live e ao vivo</div><p className="mt-1 text-xs text-muted-foreground">OpenAI interpreta partidas e estatísticas recebidas exclusivamente da iSports.</p></div>
            <Button onClick={() => footballTips.mutate()} disabled={footballTips.isPending} className="h-9">{footballTips.isPending ? "Analisando..." : "Gerar dicas com IA"}</Button>
          </div>
          {footballTips.isError && <p role="alert" className="mt-3 text-xs text-bad">Falha ao solicitar as dicas. Tente novamente.</p>}
          {footballTips.data && (!footballTips.data.ok ? <p role="alert" className="mt-3 text-xs text-bad">{footballTips.data.error}</p> : <div className="mt-3 space-y-2">
            <p className="text-[10px] text-muted-foreground">Atualizado às {new Date(footballTips.data.updatedAt).toLocaleTimeString("pt-BR")}. A IA não garante resultados.</p>
            {footballTips.data.tips.length === 0 ? <p className="text-xs text-muted-foreground">Nenhuma partida elegível encontrada no calendário iSports para as próximas 24 horas.</p> : footballTips.data.tips.map((tip) => (
              <article key={tip.matchId} className="rounded-md border border-border bg-background p-3">
                <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm">{tip.fixture}</strong><span className="rounded bg-primary/10 px-2 py-1 text-[10px] font-semibold text-primary">{tip.phase}</span></div>
                <div className="mt-1 flex flex-wrap gap-2 text-xs"><span>{tip.verdict}</span><span>Score de análise: {tip.confidence}/100</span></div>
                <p className="mt-2 text-xs">{tip.market}: {tip.direction}</p><p className="mt-1 text-xs text-muted-foreground">{tip.reasoning}</p>
                {tip.missingData.length > 0 && <p className="mt-2 text-[11px] text-warn">Dados ausentes: {tip.missingData.join(" · ")}</p>}
                {tip.risks.length > 0 && <p className="mt-1 text-[11px] text-muted-foreground">Riscos: {tip.risks.join(" · ")}</p>}
              </article>
            ))}
          </div>)}
          <p className="mt-3 text-[10px] text-muted-foreground">Pré-live depende do acesso ao endpoint Schedule & Results Basic no seu plano iSports. Sem estatísticas suficientes, a IA deve recomendar observar ou não entrar.</p>
        </section>

        <section className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {([["all", "Em jogo", all.length, "text-foreground"], ["Entrada Forte", "Entrada Forte", count("Entrada Forte"), "text-good"], ["Observar", "Observar", count("Observar"), "text-warn"], ["Evitar", "Evitar", count("Evitar"), "text-bad"]] as const).map(([k, label, n, c]) => (
            <button key={k} onClick={() => {
              setVerdict(k);
              window.__lovableEvents?.track?.("project.market_filter_selected", { filter_type: "verdict", filter_value: k });
            }} className={`rounded-lg border bg-card p-4 text-left ${verdict === k ? "border-primary ring-1 ring-primary" : "border-border"}`}>
              <div className="text-xs text-muted-foreground">{label}</div><div className={`text-xl font-semibold ${c}`}>{n}</div>
            </button>))}
        </section>

        <section aria-label="Fase dos mercados" className="space-y-2">
          <div className="flex flex-wrap gap-2">{(["Todos", "Ao vivo", "Pré-live"] as const).map((p) => <Button variant="outline" key={p} onClick={() => setPhase(p)} aria-pressed={phase === p} className={`rounded-md border px-3 py-2 text-xs font-semibold ${phase === p ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground"}`}>{p}</Button>)}</div>
          <div className="flex flex-wrap gap-2">{categories.map((c) => <Button variant="outline" key={c} onClick={() => setMarketCategory(c)} aria-pressed={marketCategory === c} className={`rounded-md border px-3 py-2 text-xs ${marketCategory === c ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground"}`}>{c}</Button>)}</div>
        </section>

        <section aria-label="Listas de mercados" className="flex gap-2">
          <button onClick={() => {
            setShowFavorites(false);
            window.__lovableEvents?.track?.("project.market_filter_selected", { filter_type: "list", filter_value: "all" });
          }} aria-pressed={!showFavorites} className={`flex h-9 items-center gap-2 rounded-md border px-3 text-sm font-medium ${!showFavorites ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground hover:bg-accent"}`}>
            Todos ao vivo <span className="rounded bg-background px-1.5 font-mono text-xs">{all.length}</span>
          </button>
          <button onClick={() => {
            setShowFavorites(true);
            window.__lovableEvents?.track?.("project.market_filter_selected", { filter_type: "list", filter_value: "favorites" });
          }} aria-pressed={showFavorites} className={`flex h-9 items-center gap-2 rounded-md border px-3 text-sm font-medium ${showFavorites ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground hover:bg-accent"}`}>
            <Star className={`h-4 w-4 ${showFavorites ? "fill-current" : ""}`} /> Favoritos <span className="rounded bg-background px-1.5 font-mono text-xs">{favoriteLiveCount}</span>
          </button>
        </section>

        <section className="flex flex-wrap gap-2">
          <div className="relative min-w-60 flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <input value={q} onChange={(e) => {
              const value = e.target.value;
              setQ(value);
              window.__lovableEvents?.track?.("project.market_search_used", { query_length: value.trim().length, is_empty: value.trim().length === 0 });
            }} placeholder="Filtrar entre os jogos ao vivo..." className="h-9 w-full rounded-md border border-border bg-card pl-9 pr-3 text-sm outline-none focus:border-primary" /></div>
          <div className="flex rounded-md border border-border bg-card p-0.5">{(["Todos", "BACK", "LAY"] as const).map((s) => (
            <button key={s} onClick={() => {
              setSide(s);
              window.__lovableEvents?.track?.("project.market_filter_selected", { filter_type: "side", filter_value: s });
            }} className={`rounded px-3 text-xs ${side === s ? "bg-accent font-medium" : "text-muted-foreground"}`}>{s}</button>))}</div>
          <select value={sort} onChange={(e) => {
            setSort(e.target.value);
            window.__lovableEvents?.track?.("project.market_sort_selected", { sort_by: e.target.value });
          }} className="h-9 rounded-md border border-border bg-card px-3 text-sm">
            <option value="score">Melhor Score</option><option value="v24">Maior Vol. 24h</option><option value="liq">Maior Liquidez</option><option value="vol">Maior Vol. Total</option><option value="date">Data do Jogo</option>
          </select>
        </section>

        <section ref={marketListRef} className="space-y-2">
          {list.map((m) => {
            const lm = lmById.get(m.id);
            const odd = m.pickPrice > 0 ? (1 / m.pickPrice).toFixed(2) : "—";
            const pct = (p?: number) => (p == null ? "—" : `${Math.round(p * 100)}%`);
            return (
              <div key={m.id} className="relative rounded-lg border border-border bg-card hover:border-primary/50">
                <button onClick={() => toggleFavorite(m.id)} aria-label={favorites.includes(m.id) ? `Remover ${m.question} dos favoritos` : `Salvar ${m.question} nos favoritos`} aria-pressed={favorites.includes(m.id)} title={favorites.includes(m.id) ? "Remover dos favoritos" : "Salvar nos favoritos"} className={`absolute right-3 top-3 z-10 rounded-md p-1.5 ${favorites.includes(m.id) ? "text-warn" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}>
                  <Star className={`h-5 w-5 ${favorites.includes(m.id) ? "fill-current" : ""}`} />
                </button>
                <a href={`https://polymarket.com/market/${m.slug}`} target="_blank" rel="noreferrer" className="flex flex-col gap-3 p-4 pr-12 md:flex-row md:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {botOn && <span className={`rounded px-2 py-0.5 font-semibold ${verdictCls[m.verdict]}`}>{m.verdict}</span>}
                    <span className={`rounded px-2 py-0.5 font-semibold ${m.side === "BACK" ? "bg-primary/10 text-primary" : "bg-lay/15 text-lay"}`}>{m.side}</span>
                    {botOn && <span className="font-mono font-semibold">Score {m.score}</span>}
                    {lm && <span className="font-semibold text-good">AO VIVO · {lm.home} {lm.homeScore}–{lm.awayScore} {lm.away} {lm.minute}</span>}
                    {m.date && <span className="font-mono text-muted-foreground">{now === undefined ? "—" : new Date(m.date).toLocaleDateString("pt-BR", { day: "numeric", month: "short" })}</span>}
                  </div>
                  <h3 className="mt-1.5 font-semibold">{m.question}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">{m.reasons.join(" · ")}</p>
                  {botOn && !m.signalEligible && <p className="mt-1 text-xs text-bad">{m.blockReasons.join(" · ")}</p>}
                </div>
                <div className="grid grid-cols-3 gap-6 font-mono text-xs md:w-80">
                  <div><div className="text-muted-foreground">Entrada</div><div className="font-semibold">{m.pick} {odd}x</div><div className="text-muted-foreground">{pct(m.prices[0])} / {pct(m.prices[1])}</div></div>
                  <div><div className="text-muted-foreground">Vol. 24h</div><div className="font-semibold">{money(m.volume24h)}</div><div className="text-muted-foreground">Spread {(m.spread * 100).toFixed(1)}¢</div></div>
                  <div><div className="text-muted-foreground">Liquidez</div><div className="font-semibold">{money(m.liquidity)}</div>
                    <div className="mt-1 h-1 rounded bg-bad/15"><div className="h-1 rounded bg-good" style={{ width: `${Math.min(100, m.liquidity / 5000)}%` }} /></div></div>
                </div>
                </a>
              </div>);
          })}
          {list.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">{emptyNote}</p>}
        </section>
        </div>

        <aside aria-label="Painel da partida" className="h-fit rounded-lg border border-border bg-card p-4 lg:sticky lg:top-4">
          {!selectedMatch ? <p className="py-6 text-center text-sm text-muted-foreground">Selecione uma partida no radar para ver o score do bot.</p> : <>
            <div className="text-[11px] text-muted-foreground">{selectedMatch.league} {selectedMatch.minute && `· ${selectedMatch.minute}`}</div>
            <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 text-base font-semibold">
              <span className="truncate">{selectedMatch.home}</span><span className="font-mono">{selectedMatch.homeScore}</span>
              <span className="truncate">{selectedMatch.away}</span><span className="font-mono">{selectedMatch.awayScore}</span>
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">{selectedMatch.source === "sportmonks" ? "Sportmonks" : "iSports"} · {selectedMatch.integrity?.state === "stale" ? "Dados atrasados" : selectedMatch.integrity?.state === "conflict" ? "Divergência entre fontes" : selectedMatch.integrity?.state === "verified" ? "Placar e minuto conferidos entre as fontes" : "Dados de fonte única"}</p>
            {selectedMatch.integrity?.reasons.map((reason) => <p key={reason} className="mt-1 text-xs text-bad">{reason}</p>)}
            {selectedMatch.stats ? (
              <div aria-label="Estatísticas da partida" className="mt-3 space-y-1 rounded-md bg-muted/50 p-2 text-[11px]">
                {([["Posse (%)", "possession"], ["Chutes", "shots"], ["No alvo", "shotsOnTarget"], ["Ataques", "attacks"], ["Ataques perigosos", "dangerousAttacks"], ["Escanteios", "corners"]] as const).map(([label, k]) => {
                  const [h, a] = selectedMatch.stats?.[k] ?? [0, 0];
                  const pct = h + a > 0 ? (h / (h + a)) * 100 : 50;
                  return (
                    <div key={k} className="grid grid-cols-[2rem_minmax(0,1fr)_2rem] items-center gap-2">
                      <span className="font-mono">{h}</span>
                      <div><div className="text-center text-muted-foreground">{label}</div><div className="h-1 rounded bg-border"><div className="h-1 rounded bg-primary" style={{ width: `${pct}%` }} /></div></div>
                      <span className="text-right font-mono">{a}</span>
                    </div>
                  );
                })}
              </div>
            ) : <p className="mt-3 text-[11px] text-muted-foreground">Estatísticas detalhadas indisponíveis para esta partida.</p>}
            {!botOn ? <p className="mt-4 rounded-md bg-muted p-3 text-xs text-muted-foreground">Bot desligado. Ligue o bot no topo da página para ver score, critérios e simulador.</p> : <>
            <div className="mt-4 mb-2 text-xs font-semibold uppercase text-muted-foreground">Score do bot</div>
            {selectedMarkets.length === 0 ? <p className="text-xs text-muted-foreground">Nenhum mercado aberto na Polymarket para esta partida.</p>
              : <div className="space-y-2">{selectedMarkets.map((m) => (
                  <button key={m.id} onClick={() => setSelectedMarketId(m.id)} aria-pressed={pickedMarket?.id === m.id} className={`block w-full rounded-md border p-3 text-left ${pickedMarket?.id === m.id ? "border-primary ring-1 ring-primary" : "border-border hover:border-primary/50"}`}>
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className={`rounded px-1.5 py-0.5 font-semibold ${verdictCls[m.verdict]}`}>{m.verdict}</span>
                      <span className={`rounded px-1.5 py-0.5 font-semibold ${m.side === "BACK" ? "bg-primary/10 text-primary" : "bg-lay/15 text-lay"}`}>{m.side}</span>
                      <span className="font-mono font-semibold">Score {m.score}</span>
                    </div>
                    <div className="mt-1 text-sm font-medium">{m.question}</div>
                    <div className="mt-1 font-mono text-[11px] text-muted-foreground">{m.pick} {m.pickPrice > 0 ? (1 / m.pickPrice).toFixed(2) : "—"}x · Vol. 24h {money(m.volume24h)}</div>
                  </button>))}</div>}
            {pickedMarket && <div className="mt-4 space-y-4 border-t border-border pt-4">
              <div>
                <div className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Critérios do score · {pickedMarket.score}/100</div>
                <div className="space-y-2">{pickedMarket.criteria.map((c) => (
                  <div key={c.label} className="text-xs">
                    <div className="flex justify-between"><span>{c.label} <span className="text-muted-foreground">(peso {c.weight}%)</span></span><span className="font-mono">+{Math.round(c.value * c.weight)}</span></div>
                    <div className="mt-1 h-1.5 rounded bg-muted"><div className={`h-1.5 rounded ${c.value >= 0.75 ? "bg-good" : c.value >= 0.4 ? "bg-warn" : "bg-bad"}`} style={{ width: `${Math.round(c.value * 100)}%` }} /></div>
                  </div>))}</div>
                <p className="mt-2 text-[11px] text-muted-foreground">{pickedMarket.reasons.join(" · ")}</p>
              </div>
              {!pickedMarket.signalEligible && <p role="alert" className="border-l-2 border-bad pl-2 text-xs text-bad">Sinal bloqueado: {pickedMarket.blockReasons.join(" · ")}</p>}
              <div>
                <div className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Simulador de entrada</div>
                <label className="block text-xs">Valor da entrada (US$)
                  <input inputMode="decimal" value={stake} onChange={(e) => setStake(e.target.value)} className="mt-1 h-9 w-full rounded-md border border-border bg-background px-3 font-mono text-sm outline-hidden focus:border-primary" />
                </label>
                <div className="mt-1 text-[11px] text-muted-foreground">{pickedMarket.side} em “{pickedMarket.pick}” a {Math.round(pickedMarket.pickPrice * 100)}¢</div>
                {sim ? <dl className="mt-2 grid grid-cols-2 gap-2 font-mono text-xs">
                  <div className="rounded bg-muted p-2"><dt className="text-muted-foreground">Odd</dt><dd className="font-semibold">{sim.odd.toFixed(2)}x</dd></div>
                  <div className="rounded bg-muted p-2"><dt className="text-muted-foreground">Cotas</dt><dd className="font-semibold">{sim.shares.toFixed(2)}</dd></div>
                  <div className="rounded bg-good/10 p-2"><dt className="text-muted-foreground">Se acertar</dt><dd className="font-semibold text-good">+${sim.profit.toFixed(2)} (recebe ${sim.payout.toFixed(2)})</dd></div>
                  <div className="rounded bg-bad/10 p-2"><dt className="text-muted-foreground">Se errar</dt><dd className="font-semibold text-bad">−${sim.loss.toFixed(2)}</dd></div>
                </dl> : <p className="mt-2 text-xs text-muted-foreground">Informe um valor maior que zero.</p>}
                <p className="mt-2 text-[11px] text-muted-foreground">Simulação sem taxas e ao preço atual; não é recomendação de aposta.</p>
              </div>
              <div>
                <div className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Diagnóstico com IA</div>
                <Button onClick={() => diag.mutate(pickedMarket.id)} disabled={diag.isPending || !pickedMarket.signalEligible} className="h-9 w-full rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-60">{diag.isPending ? "Analisando..." : "Gerar diagnóstico"}</Button>
                {diag.isError && <p className="mt-2 text-xs text-bad">Não foi possível gerar o diagnóstico agora.</p>}
                {diag.data && diag.variables === pickedMarket.id && (!diag.data.ok ? <p className="mt-2 text-xs text-bad">{diag.data.error}</p> : <div className="mt-3 space-y-2 text-xs">
                  <div>Qualidade da entrada: <span className={`rounded px-1.5 py-0.5 font-semibold ${diag.data.diagnosis.quality === "Boa" ? "bg-good/15 text-good" : diag.data.diagnosis.quality === "Regular" ? "bg-warn/15 text-warn" : "bg-bad/15 text-bad"}`}>{diag.data.diagnosis.quality}</span></div>
                  <p>{diag.data.diagnosis.opinion}</p>
                  <div><div className="font-semibold">Principais riscos</div><ul className="mt-1 list-disc space-y-0.5 pl-4">{diag.data.diagnosis.risks.map((r) => <li key={r}>{r}</li>)}</ul></div>
                  <p className="text-[11px] text-muted-foreground">{diag.data.diagnosis.limits} Parecer informativo; não é recomendação de aposta.</p>
                </div>)}
                <a href={`https://polymarket.com/market/${pickedMarket.slug}`} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs font-medium text-primary hover:underline">Abrir na Polymarket ↗</a>
              </div>
            </div>}
            </>}
          </>}
        </aside>
        </div>
      </main>
    </div>
  );
}
