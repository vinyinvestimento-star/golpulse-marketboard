import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo, useState, type ReactNode } from "react";
import { Activity, AlertTriangle, BrainCircuit, Clock3, RefreshCw, ShieldCheck, TrendingUp } from "lucide-react";
import { getCloudbetDashboardFeed } from "@/lib/cloudbet-dashboard.functions";
import type { CloudbetDashboardEvent as OddsEvent, CloudbetDashboardSelection as OddsSelection } from "@/lib/cloudbet-dashboard.server";
import { getFootballTips } from "@/lib/ai-tips.functions";
import { getLiveScores } from "@/lib/markets.functions";
import type { LiveMatch } from "@/lib/markets.functions";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "GolPulse MarketBoard — Odds e análise de futebol" },
      { name: "description", content: "Odds Cloudbet, dados de futebol iSports e Sportmonks e análise com IA OpenAI, pré-live e ao vivo." },
      { property: "og:title", content: "GolPulse MarketBoard — Football Intelligence" },
      { property: "og:description", content: "Painel de odds e análise de futebol pré-live e ao vivo." },
      { property: "og:type", content: "website" },
    ],
  }),
  component: Index,
});

const MIN_SCORE = 75;
type PhaseFilter = "TODOS" | "AO VIVO" | "PRE-LIVE";

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}
function moneylineLabel(outcome: string) {
  if (outcome === "home") return "Casa";
  if (outcome === "away") return "Fora";
  if (outcome === "draw") return "Empate";
  if (outcome === "over") return "Mais";
  if (outcome === "under") return "Menos";
  return outcome || "Seleção";
}
function marketLabel(key: string) {
  if (key === "h2h" || key === "1x2") return "Resultado 1X2";
  if (key === "spreads" || key === "ah") return "Handicap";
  if (key === "totals" || key === "goals") return "Total de gols";
  return key;
}
function selectionLabel(selection: OddsSelection) {
  const line = selection.point !== null ? ` ${selection.point > 0 ? "+" : ""}${selection.point}` : "";
  return `${selection.bookmaker}: ${selection.outcome}${line}`;
}
function dateLabel(value: string | null) {
  if (!value) return "Horário não informado";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Horário não informado" : date.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}
function matchForEvent(event: OddsEvent, matches: LiveMatch[]) {
  const home = normalize(event.home), away = normalize(event.away);
  return matches.find((match) => normalize(match.home) === home && normalize(match.away) === away);
}
function Index() {
  const requestOdds = useServerFn(getCloudbetDashboardFeed);
  const requestLive = useServerFn(getLiveScores);
  const requestTips = useServerFn(getFootballTips);
  const [filter, setFilter] = useState<PhaseFilter>("TODOS");
  const [search, setSearch] = useState("");
  const odds = useQuery({ queryKey: ["cloudbet-odds"], queryFn: () => requestOdds(), retry: 1 });
  const live = useQuery({ queryKey: ["football-live"], queryFn: () => requestLive(), refetchInterval: 60000, retry: 1 });
  const tips = useMutation({ mutationFn: () => requestTips() });
  const events = odds.data?.events ?? [];
  const matches = live.data?.matches ?? [];
  const visible = useMemo(() => events.filter((event) => {
    const phaseMatches = filter === "TODOS" || event.phase === filter;
    const queryMatches = !search || `${event.home} ${event.away} ${event.competition}`.toLowerCase().includes(search.toLowerCase());
    return phaseMatches && queryMatches && (event.phase === "AO VIVO" || event.phase === "PRE-LIVE");
  }), [events, filter, search]);
  const tipRows = tips.data?.ok ? tips.data.tips : [];
  const liveCount = events.filter((event) => event.phase === "AO VIVO").length;
  const preLiveCount = events.filter((event) => event.phase === "PRE-LIVE").length;

  return (
    <main className="min-h-screen bg-[#05070b] text-slate-100">
      <div className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-8">
        <header className="mb-7 flex flex-col gap-5 border-b border-white/10 pb-6 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.25em] text-cyan-400"><Activity className="h-4 w-4" /> Football intelligence</div>
            <h1 className="mt-2 text-3xl font-black tracking-tight md:text-4xl">GolPulse <span className="text-cyan-400">MarketBoard</span></h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-400">Odds Cloudbet, dados esportivos iSports + Sportmonks e análise OpenAI em um só painel.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1.5 text-xs text-emerald-300"><span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" /> Tema Black</span>
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-300">Score mínimo {MIN_SCORE}/100</span>
            <button onClick={() => { void odds.refetch(); void live.refetch(); }} className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 text-sm hover:bg-white/10"><RefreshCw className={`h-4 w-4 ${odds.isFetching || live.isFetching ? "animate-spin" : ""}`} /> Atualizar</button>
          </div>
        </header>

        <section className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric label="Jogos ao vivo" value={String(liveCount)} hint="Feed Cloudbet" icon={<Activity className="h-4 w-4" />} />
          <Metric label="Jogos pré-live" value={String(preLiveCount)} hint="Próximos eventos" icon={<Clock3 className="h-4 w-4" />} />
          <Metric label="Partidas iSports" value={String(matches.length)} hint={live.data?.configured ? "Fonte esportiva conectada" : "Verificar configuração"} icon={<ShieldCheck className="h-4 w-4" />} />
          <Metric label="Confiança mínima" value="75/100" hint="Abaixo disso: observar" icon={<TrendingUp className="h-4 w-4" />} />
        </section>

        <section className="mb-6 rounded-2xl border border-cyan-400/20 bg-gradient-to-br from-cyan-400/10 to-transparent p-4 md:p-5">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-cyan-400/10 p-2 text-cyan-300"><BrainCircuit className="h-5 w-5" /></div>
              <div><h2 className="font-bold">IA GolPulse · Pré-live e ao vivo</h2><p className="mt-1 text-xs text-slate-400">A OpenAI analisa os dados recebidos. Dicas abaixo de 75/100 ficam automaticamente como observação.</p></div>
            </div>
            <button onClick={() => tips.mutate()} disabled={tips.isPending} className="h-10 rounded-lg bg-cyan-400 px-4 text-sm font-bold text-slate-950 hover:bg-cyan-300 disabled:opacity-50">{tips.isPending ? "Analisando partidas..." : "Gerar dicas com IA"}</button>
          </div>
          {tips.isError && <p className="mt-3 text-sm text-rose-300">Não foi possível consultar a IA agora.</p>}
          {tips.data && !tips.data.ok && <p className="mt-3 text-sm text-amber-300">{tips.data.error}</p>}
          {tips.data?.ok && <div className="mt-4 grid gap-3 md:grid-cols-2">
            {tipRows.length === 0 ? <p className="text-sm text-slate-400">Nenhuma partida elegível no calendário recebido.</p> : tipRows.map((tip) => (
              <article key={tip.matchId} className="rounded-xl border border-white/10 bg-[#090e17] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-cyan-300">{tip.phase}</span><span className={`rounded-full px-2 py-1 text-[11px] font-bold ${tip.confidence >= MIN_SCORE && tip.verdict === "Analisar" ? "bg-emerald-400/10 text-emerald-300" : "bg-amber-400/10 text-amber-300"}`}>{tip.confidence}/100 · {tip.verdict}</span></div>
                <h3 className="mt-2 font-semibold">{tip.fixture}</h3><p className="mt-1 text-sm text-slate-300">{tip.market} · {tip.direction}</p>
                <p className="mt-2 text-xs leading-5 text-slate-400">{tip.reasoning}</p>
                {tip.missingData.length > 0 && <p className="mt-2 text-xs text-amber-300">Faltam: {tip.missingData.join(", ")}</p>}
                {tip.risks.length > 0 && <p className="mt-1 text-xs text-slate-500">Riscos: {tip.risks.join(" · ")}</p>}
              </article>
            ))}
          </div>}
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#0a0f18]">
          <div className="border-b border-white/10 p-4 md:p-5">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div><h2 className="text-lg font-bold">Radar de odds · Cloudbet</h2><p className="mt-1 text-xs text-slate-500">Odds decimais agregadas das casas disponíveis.</p></div>
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar time ou campeonato..." className="h-10 w-full rounded-lg border border-white/10 bg-[#05070b] px-3 text-sm outline-none placeholder:text-slate-600 focus:border-cyan-400/50 md:max-w-xs" />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">{(["TODOS", "AO VIVO", "PRE-LIVE"] as const).map((item) => <button key={item} onClick={() => setFilter(item)} className={`rounded-lg px-3 py-2 text-xs font-semibold ${filter === item ? "bg-cyan-400 text-slate-950" : "border border-white/10 bg-white/5 text-slate-400 hover:bg-white/10"}`}>{item}</button>)}</div>
          </div>
          <div className="divide-y divide-white/5">
            {odds.isLoading ? <div className="p-8 text-center text-sm text-slate-400">Carregando odds Cloudbet...</div>
              : odds.data && !odds.data.configured ? <Notice text={odds.data.error ?? "Configure THE_ODDS_API_KEY nos Secrets."} />
              : odds.isError || odds.data?.error ? <Notice text={odds.data?.error ?? "Falha ao consultar Cloudbet. Confira a chave e a disponibilidade do Feed API."} />
              : visible.length === 0 ? <div className="p-8 text-center text-sm text-slate-500">Nenhum evento com odds disponíveis para este filtro.</div>
              : visible.map((event) => <EventCard key={event.id} event={event} liveMatch={matchForEvent(event, matches)} />)}
          </div>
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-3 text-[11px] text-slate-500">
            <span>Fonte de odds: Cloudbet Feed API · Dados esportivos: iSports / Sportmonks</span>
            <span>{odds.data?.requestsRemaining !== null && odds.data?.requestsRemaining !== undefined ? `${odds.data.requestsRemaining} créditos restantes` : ""} {odds.data?.updatedAt ? `· Atualizado ${new Date(odds.data.updatedAt).toLocaleTimeString("pt-BR")}` : "Aguardando atualização"}</span>
          </footer>
        </section>

        <div className="mt-5 flex items-start gap-2 text-xs leading-5 text-slate-500"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" /> Análise informativa. Odds e scores não garantem resultados. A disponibilidade de partidas e mercados depende da cobertura da Cloudbet e das fontes esportivas conectadas.</div>
      </div>
    </main>
  );
}

function Metric({ label, value, hint, icon }: { label: string; value: string; hint: string; icon: ReactNode }) {
  return <div className="rounded-xl border border-white/10 bg-[#0a0f18] p-4"><div className="flex items-center justify-between text-xs text-slate-500"><span>{label}</span><span className="text-cyan-300">{icon}</span></div><div className="mt-2 text-2xl font-bold tabular-nums">{value}</div><p className="mt-1 text-[11px] text-slate-500">{hint}</p></div>;
}
function Notice({ text }: { text: string }) {
  return <div className="flex items-start gap-3 p-6 text-sm text-amber-200"><AlertTriangle className="h-5 w-5 shrink-0" /><span>{text}</span></div>;
}
function EventCard({ event, liveMatch }: { event: OddsEvent; liveMatch?: LiveMatch }) {
  const groups = new Map<string, OddsSelection[]>();
  for (const selection of event.selections) groups.set(selection.marketKey, [...(groups.get(selection.marketKey) ?? []), selection]);
  return (
    <article className="p-4 md:p-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px]"><span className={`rounded-full px-2 py-1 font-bold ${event.phase === "AO VIVO" ? "bg-rose-400/10 text-rose-300" : "bg-cyan-400/10 text-cyan-300"}`}>{event.phase}</span><span className="text-slate-500">{event.competition || "Competição não informada"}</span></div>
          <h3 className="mt-2 text-base font-bold">{event.home} <span className="text-slate-600">×</span> {event.away}</h3>
          <p className="mt-1 text-xs text-slate-500">{dateLabel(event.startTime)} · Estado {event.status}</p>
          {liveMatch && <p className="mt-2 text-xs font-semibold text-emerald-300">iSports/Sportmonks: {liveMatch.homeScore}–{liveMatch.awayScore} · {liveMatch.minute} · integridade {liveMatch.integrity?.state ?? "não confirmada"}</p>}
        </div>
        <div className="flex flex-wrap gap-2 lg:max-w-[65%] lg:justify-end">
          {[...groups.entries()].map(([key, selections]) => <div key={key} className="min-w-36 rounded-lg border border-white/10 bg-[#05070b] p-2">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-wide text-slate-500">{marketLabel(key)}</div>
            <div className="flex flex-wrap gap-1.5">{selections.map((selection, index) => <div key={`${selection.outcome}-${selection.params}-${selection.submarketKey}-${index}`} className="rounded-md bg-white/5 px-2 py-1.5 text-center"><div className="text-[10px] text-slate-500">{selectionLabel(selection)}</div><div className="font-mono text-sm font-bold text-cyan-300">{selection.price.toFixed(2)}</div></div>)}</div>
          </div>)}
        </div>
      </div>
      {event.selections.length === 0 && <p className="mt-3 text-xs text-slate-500">Evento recebido sem seleções habilitadas neste momento.</p>}
    </article>
  );
}
