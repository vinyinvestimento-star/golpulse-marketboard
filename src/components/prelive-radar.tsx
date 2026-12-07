import { Suspense, useEffect, useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { oddsLeaguesQuery, preliveOddsQuery } from "@/lib/prelive-odds.queries";
import { upcomingOdds } from "@/lib/prelive-odds";

export function PreliveRadar({ search, category }: { search: string; category: string }) {
  const { data: leagues } = useSuspenseQuery(oddsLeaguesQuery);
  const [chosen, setChosen] = useState("");
  const league = chosen || leagues.data.find((item) => item.key === "soccer_epl")?.key || leagues.data[0]?.key;
  return <div className="min-w-0 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-sm font-semibold">Radar pré-live · The Odds API</h2>
      <label className="flex min-w-0 items-center gap-2 text-xs">Liga
        <select aria-label="Liga pré-live" value={league ?? ""} onChange={(event) => setChosen(event.target.value)} className="h-9 min-w-0 max-w-64 rounded-md border border-border bg-background px-2 text-foreground">
          {leagues.data.map((item) => <option key={item.key} value={item.key}>{item.title}</option>)}
        </select>
      </label>
    </div>
    {leagues.error && <p role="alert" className="text-xs text-warn">{leagues.error}</p>}
    {league ? <Suspense fallback={<p role="status" className="text-xs text-muted-foreground">Consultando odds…</p>}><LeagueOdds league={league} search={search} category={category} /></Suspense> : <p className="text-xs text-muted-foreground">Nenhuma liga disponível nesta consulta.</p>}
  </div>;
}

function LeagueOdds({ league, search, category }: { league: string; search: string; category: string }) {
  const { data, refetch, isFetching } = useSuspenseQuery(preliveOddsQuery(league));
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const timer = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(timer); }, []);
  const events = upcomingOdds(data.data, now ?? data.fetchedAt ?? 0).filter((event) =>
    `${event.home_team} ${event.away_team}`.toLowerCase().includes(search.toLowerCase()) && (category === "Todos" || category === "Resultado 1X2"));
  return <>
    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
      <span>Resultado 1X2 · {events.length} partidas · Cache 15 min{data.cached ? " · Em cache" : ""}{data.stale ? " · Dados atrasados" : ""}</span>
      <Button variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()} aria-label="Atualizar odds pré-live"><RefreshCw className={`h-3 w-3 ${isFetching ? "animate-spin" : ""}`} /> Atualizar odds</Button>
    </div>
    <p className="text-[10px] text-muted-foreground">Consulta: {now && data.fetchedAt ? new Date(data.fetchedAt).toLocaleString("pt-BR") : "—"} · Créditos restantes: {data.remaining ?? "—"}</p>
    {data.error && <p role="alert" className="text-xs text-warn">{data.error}</p>}
    {events.map((event) => <article key={event.id} aria-label={`${event.home_team} x ${event.away_team}`} className="min-w-0 rounded-md border border-border bg-background p-3">
      <h3 className="text-sm font-semibold break-words">{event.home_team} x {event.away_team}</h3>
      <p className="mt-1 text-[11px] text-muted-foreground">Pré-live · {now ? new Date(event.commence_time).toLocaleString("pt-BR") : "—"}</p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-xs"><thead><tr className="border-b border-border text-muted-foreground"><th className="py-2 pr-2">Casa / atualização</th><th className="px-2 text-right" title={event.home_team}>1</th><th className="px-2 text-right" title="Empate">X</th><th className="pl-2 text-right" title={event.away_team}>2</th></tr></thead>
          <tbody>{event.bookmakers.map((book) => { const market = book.markets[0]; if (!market) return null; return <tr key={book.key} className="border-b border-border last:border-0"><td className="py-2 pr-2"><span>{book.title}</span><div className="text-[10px] text-muted-foreground">{now ? new Date(market.last_update ?? book.last_update).toLocaleString("pt-BR") : "—"}</div></td>{[event.home_team, "Draw", event.away_team].map((name) => <td key={name} className="px-2 text-right font-mono">{market.outcomes.find((pick) => pick.name === name)?.price.toFixed(2) ?? "—"}</td>)}</tr>; })}</tbody>
        </table>
      </div>
      <p className="mt-2 text-[10px] text-muted-foreground">Fonte: The Odds API · Odds decimais</p>
    </article>)}
    {!events.length && <p className="py-4 text-sm text-muted-foreground">Nenhuma partida pré-live com odds 1X2 disponíveis para esta liga e estes filtros.</p>}
  </>;
}