import { norm } from "./live";

/** Browser-safe Cloudbet odds types and pure parsing; no keys, no I/O. */
export type OddsPick = { label: string; price: number; fair: number; ev: number };
export type OddsLine = { key: "1x2" | "goals" | "btts" | "ah" | "corners"; title: string; picks: OddsPick[]; margin: number };
export type MatchOdds = { eventId: number; name: string; live: boolean; lines: OddsLine[]; updatedAt: number };
export type OddsRequestMatch = { id: string; home: string; away: string; kickoff: number };
export type OddsResult = {
  configured: boolean; error?: string; fetchedAt: number;
  odds: Record<string, MatchOdds | null>;
  health: { requests: number; cacheHits: number; failures: number; remaining: number | null; state: "online" | "limited" | "offline" | "unconfigured" };
};

type Selection = { outcome: string; params: string; price: number; status: string };
type CbMarket = { submarkets?: Record<string, { selections?: Selection[] }> };
export type CbEvent = { id: number; name?: string; status?: string; cutoffTime?: string; home?: { name?: string } | null; away?: { name?: string } | null; markets?: Record<string, CbMarket> };

/** No-vig fair odds; EV is the expected return of the Cloudbet price at the fair probability. */
export function priceLine(raw: { label: string; price: number }[]): { picks: OddsPick[]; margin: number } | null {
  if (raw.length < 2 || raw.some((r) => !(r.price > 1))) return null;
  const implied = raw.map((r) => 1 / r.price);
  const sum = implied.reduce((a, b) => a + b, 0);
  const picks = raw.map((r, i) => {
    const p = (implied[i] ?? 0) / sum;
    return { label: r.label, price: r.price, fair: 1 / p, ev: r.price * p - 1 };
  });
  return { picks, margin: sum - 1 };
}

const ftSelections = (m: CbMarket | undefined, period = "period=ft"): Selection[] => {
  if (!m?.submarkets) return [];
  const sub = m.submarkets[period] ?? Object.entries(m.submarkets).find(([k]) => k.startsWith(period))?.[1];
  return (sub?.selections ?? []).filter((s) => s.status === "SELECTION_ENABLED" && s.price > 1);
};
const param = (s: Selection, name: string) => new URLSearchParams(s.params).get(name);

/** Two-way lines (totals, handicaps): keep the most balanced line offered. */
function mainLine(sels: Selection[], name: string, sides: [string, string], labels: (v: string) => [string, string]) {
  const byLine = new Map<string, Selection[]>();
  for (const s of sels) { const v = param(s, name); if (v !== null) byLine.set(v, [...(byLine.get(v) ?? []), s]); }
  let best: { picks: OddsPick[]; margin: number } | null = null, gap = Infinity;
  for (const [v, list] of byLine) {
    const a = list.find((s) => s.outcome === sides[0]), b = list.find((s) => s.outcome === sides[1]);
    if (!a || !b) continue;
    const [la, lb] = labels(v);
    const priced = priceLine([{ label: la, price: a.price }, { label: lb, price: b.price }]);
    const d = priced ? Math.abs((priced.picks[0]?.fair ?? 0) - 2) : Infinity;
    if (priced && d < gap) { gap = d; best = priced; }
  }
  return best;
}

export function parseEventOdds(ev: CbEvent, at: number): MatchOdds {
  const mk = ev.markets ?? {};
  const lines: OddsLine[] = [];
  const mo = ftSelections(mk["soccer.match_odds"]);
  const x12 = ["home", "draw", "away"].map((o) => mo.find((s) => s.outcome === o));
  if (x12.every(Boolean)) {
    const p = priceLine(x12.map((s, i) => ({ label: ["1", "X", "2"][i] ?? "", price: s!.price })));
    if (p) lines.push({ key: "1x2", title: "1X2", ...p });
  }
  const goals = mainLine(ftSelections(mk["soccer.total_goals"]), "total", ["over", "under"], (v) => [`Over ${v}`, `Under ${v}`]);
  if (goals) lines.push({ key: "goals", title: "Gols", ...goals });
  const bt = ftSelections(mk["soccer.both_teams_to_score"]);
  const yes = bt.find((s) => s.outcome === "yes"), no = bt.find((s) => s.outcome === "no");
  const btts = yes && no ? priceLine([{ label: "Sim", price: yes.price }, { label: "Não", price: no.price }]) : null;
  if (btts) lines.push({ key: "btts", title: "Ambas marcam", ...btts });
  const ah = mainLine(ftSelections(mk["soccer.asian_handicap"]), "handicap", ["home", "away"], (v) => {
    const n = Number(v); const f = (x: number) => (x > 0 ? `+${x}` : `${x}`);
    return [`Casa ${f(n)}`, `Fora ${f(-n)}`];
  });
  if (ah) lines.push({ key: "ah", title: "Handicap asiático", ...ah });
  const corners = mainLine(ftSelections(mk["soccer.total_corners"], "period=ft"), "total", ["over", "under"], (v) => [`Over ${v}`, `Under ${v}`]);
  if (corners) lines.push({ key: "corners", title: "Escanteios", ...corners });
  return { eventId: ev.id, name: ev.name ?? "", live: ev.status === "TRADING_LIVE", lines, updatedAt: at };
}

const KICKOFF_TOL = 20 * 60_000;
const same = (a: string, b: string) => { const x = norm(a), y = norm(b); return !!x && !!y && (x === y || x.includes(y) || y.includes(x)); };

/** Both team names and the kickoff time must agree; ambiguous candidates are rejected. */
export function matchEvent(m: OddsRequestMatch, events: CbEvent[]): CbEvent | null {
  const hits = events.filter((e) => {
    const t = e.cutoffTime ? Date.parse(e.cutoffTime) : NaN;
    return Number.isFinite(t) && m.kickoff > 0 && Math.abs(t - m.kickoff) <= KICKOFF_TOL
      && same(e.home?.name ?? "", m.home) && same(e.away?.name ?? "", m.away);
  });
  return hits.length === 1 ? hits[0]! : null;
}
