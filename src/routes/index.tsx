import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { RefreshCw, Search, Radio } from "lucide-react";
import { getLiveScores, getMarkets, type LiveMatch } from "@/lib/markets.functions";
import { analyze, money, type Verdict } from "@/lib/scoring";

const marketsQuery = queryOptions({ queryKey: ["markets"], queryFn: () => getMarkets() });
const liveQuery = queryOptions({ queryKey: ["live"], queryFn: () => getLiveScores() });

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "GolBot — Análise de Entrada no Futebol | Polymarket + iSports" },
      { name: "description", content: "Mercados abertos de futebol da Polymarket com score de entrada e placares ao vivo da iSports." },
      { property: "og:title", content: "GolBot — Análise de Entrada no Futebol" },
      { property: "og:description", content: "Score de entrada, liquidez, spread e placares ao vivo via iSports." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(marketsQuery),
  component: Index,
});

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\b(fc|cf|sc|ca|afc|jk|sfp)\b/g, "").trim();
function findLive(q: string, live: LiveMatch[]) {
  const t = norm(q);
  return live.find((m) => [m.home, m.away].some((n) => { const k = norm(n); return k.length > 3 && t.includes(k); }));
}

const verdictCls: Record<Verdict, string> = {
  "Entrada Forte": "bg-good/15 text-good",
  Observar: "bg-warn/15 text-warn",
  Evitar: "bg-bad/15 text-bad",
};

function Index() {
  const { data, refetch, isFetching } = useSuspenseQuery(marketsQuery);
  const live = useQuery({ ...liveQuery, refetchInterval: 60000, staleTime: 55000 });
  const [q, setQ] = useState("");
  const [side, setSide] = useState<"Todos" | "BACK" | "LAY">("Todos");
  const [verdict, setVerdict] = useState<Verdict | "all">("all");
  const [sort, setSort] = useState("score");

  const [livePx, setLivePx] = useState<Record<string, { bid: number; ask: number }>>({});
  const [wsOn, setWsOn] = useState(false);
  useEffect(() => {
    const ids = data.flatMap((m) => m.tokenIds.slice(0, 1));
    if (!ids.length) return;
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
  }, [data]);

  const all = useMemo(() => data.map((m) => {
    const lp = m.tokenIds[0] ? livePx[m.tokenIds[0]] : undefined;
    if (!lp) return analyze(m);
    const yes = (lp.bid + lp.ask) / 2;
    return analyze({ ...m, prices: [yes, 1 - yes], spread: lp.ask - lp.bid });
  }), [data, livePx]);
  const list = useMemo(() => {
    let l = all.filter((m) => m.question.toLowerCase().includes(q.toLowerCase()));
    if (side !== "Todos") l = l.filter((m) => m.side === side);
    if (verdict !== "all") l = l.filter((m) => m.verdict === verdict);
    const key = { score: "score", v24: "volume24h", liq: "liquidity", vol: "volume" }[sort] as "score";
    return [...l].sort((a, b) => (sort === "date" ? (a.date ?? "").localeCompare(b.date ?? "") : (b[key] as number) - (a[key] as number)));
  }, [all, q, side, verdict, sort]);
  const count = (v: Verdict) => all.filter((m) => m.verdict === v).length;
  const liveMatches = live.data?.matches ?? [];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <div>
            <div className="flex items-center gap-2"><span className="text-lg font-bold">GolBot</span><span className="rounded bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary">POLYMARKET × iSPORTS</span></div>
            <p className="text-xs text-muted-foreground">Bot de análise de entrada em mercados abertos de futebol</p>
          </div>
          <button onClick={() => { refetch(); live.refetch(); }} className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md border border-border bg-card px-3 py-2 text-xs font-medium shadow-sm hover:bg-accent">
            <span className={`h-2 w-2 rounded-full ${wsOn ? "bg-good animate-pulse" : "bg-muted-foreground"}`} title="WebSocket" /><span className="hidden sm:inline">{wsOn ? "Preços ao vivo" : "Offline"}</span> <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} /> Atualizar
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-4 px-5 py-5">
        <section className="border-b border-border pb-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><Radio className="h-4 w-4 text-primary" /> Placar ao vivo — iSports</div>
          {!live.data ? <p className="text-xs text-muted-foreground">Carregando placares…</p>
            : !live.data.configured ? <p className="text-xs text-muted-foreground">Adicione sua chave da iSports para ver placares ao vivo.</p>
            : live.data.error ? <p className="text-xs text-bad">iSports: {live.data.error}</p>
            : liveMatches.length === 0 ? <p className="text-xs text-muted-foreground">Nenhum jogo ao vivo agora.</p>
            : <div className="flex gap-2 overflow-x-auto pb-1">{liveMatches.slice(0, 30).map((m) => (
                <div key={m.id} className="min-w-52 rounded-md border border-border bg-card px-3 py-2 text-xs">
                  <div className="truncate text-[10px] text-muted-foreground">{m.league} {m.minute && `· ${m.minute}`}</div>
                  <div className="flex justify-between font-medium"><span className="truncate">{m.home}</span><span className="font-mono">{m.homeScore}</span></div>
                  <div className="flex justify-between font-medium"><span className="truncate">{m.away}</span><span className="font-mono">{m.awayScore}</span></div>
                </div>))}</div>}
        </section>

        <section className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {([["all", "Analisados", all.length, "text-foreground"], ["Entrada Forte", "Entrada Forte", count("Entrada Forte"), "text-good"], ["Observar", "Observar", count("Observar"), "text-warn"], ["Evitar", "Evitar", count("Evitar"), "text-bad"]] as const).map(([k, label, n, c]) => (
            <button key={k} onClick={() => setVerdict(k)} className={`rounded-lg border bg-card p-4 text-left ${verdict === k ? "border-primary ring-1 ring-primary" : "border-border"}`}>
              <div className="text-xs text-muted-foreground">{label}</div><div className={`text-xl font-semibold ${c}`}>{n}</div>
            </button>))}
        </section>

        <section className="flex flex-wrap gap-2">
          <div className="relative min-w-60 flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrar time, campeonato ou mercado..." className="h-9 w-full rounded-md border border-border bg-card pl-9 pr-3 text-sm outline-none focus:border-primary" /></div>
          <div className="flex rounded-md border border-border bg-card p-0.5">{(["Todos", "BACK", "LAY"] as const).map((s) => (
            <button key={s} onClick={() => setSide(s)} className={`rounded px-3 text-xs ${side === s ? "bg-accent font-medium" : "text-muted-foreground"}`}>{s}</button>))}</div>
          <select value={sort} onChange={(e) => setSort(e.target.value)} className="h-9 rounded-md border border-border bg-card px-3 text-sm">
            <option value="score">Melhor Score</option><option value="v24">Maior Vol. 24h</option><option value="liq">Maior Liquidez</option><option value="vol">Maior Vol. Total</option><option value="date">Data do Jogo</option>
          </select>
        </section>

        <section className="space-y-2">
          {list.map((m) => {
            const lm = findLive(m.question, liveMatches);
            const odd = m.pickPrice > 0 ? (1 / m.pickPrice).toFixed(2) : "—";
            const pct = (p?: number) => (p == null ? "—" : `${Math.round(p * 100)}%`);
            return (
              <a key={m.id} href={`https://polymarket.com/market/${m.slug}`} target="_blank" rel="noreferrer" className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 hover:border-primary/50 md:flex-row md:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`rounded px-2 py-0.5 font-semibold ${verdictCls[m.verdict]}`}>{m.verdict}</span>
                    <span className={`rounded px-2 py-0.5 font-semibold ${m.side === "BACK" ? "bg-primary/10 text-primary" : "bg-lay/15 text-lay"}`}>{m.side}</span>
                    <span className="font-mono font-semibold">Score {m.score}</span>
                    {lm && <span className="font-semibold text-good">AO VIVO · {lm.home} {lm.homeScore}–{lm.awayScore} {lm.away} {lm.minute}</span>}
                    {m.date && <span className="font-mono text-muted-foreground">{new Date(m.date).toLocaleDateString("pt-BR", { day: "numeric", month: "short" })}</span>}
                  </div>
                  <h3 className="mt-1.5 font-semibold">{m.question}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">{m.reasons.join(" · ")}</p>
                </div>
                <div className="grid grid-cols-3 gap-6 font-mono text-xs md:w-80">
                  <div><div className="text-muted-foreground">Entrada</div><div className="font-semibold">{m.pick} {odd}x</div><div className="text-muted-foreground">{pct(m.prices[0])} / {pct(m.prices[1])}</div></div>
                  <div><div className="text-muted-foreground">Vol. 24h</div><div className="font-semibold">{money(m.volume24h)}</div><div className="text-muted-foreground">Spread {(m.spread * 100).toFixed(1)}¢</div></div>
                  <div><div className="text-muted-foreground">Liquidez</div><div className="font-semibold">{money(m.liquidity)}</div>
                    <div className="mt-1 h-1 rounded bg-bad/15"><div className="h-1 rounded bg-good" style={{ width: `${Math.min(100, m.liquidity / 5000)}%` }} /></div></div>
                </div>
              </a>);
          })}
          {list.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">Nenhum mercado encontrado.</p>}
        </section>
      </main>
    </div>
  );
}
