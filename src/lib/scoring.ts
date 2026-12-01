import { signalBlockReasons } from "./football-integrity";
import type { LiveMatch, Market, MatchStats } from "./markets.functions";

export type Verdict = "Entrada Forte" | "Observar" | "Evitar" | "Bloqueado";
export type Analysis = Market & {
  score: number;
  verdict: Verdict;
  side: "BACK" | "LAY";
  pick: string;
  pickPrice: number;
  reasons: string[];
  criteria: { label: string; weight: number; value: number }[];
};

export const money = (n: number) =>
  n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(1)}K` : `$${n.toFixed(0)}`;

/** Share of dangerous attacks of the dominant side: 50% → 0, 80%+ → 1. */
export function dominance(s: MatchStats): number {
  const [h, a] = s.dangerousAttacks[0] + s.dangerousAttacks[1] > 0 ? s.dangerousAttacks : s.possession;
  const total = h + a;
  if (total <= 0) return 0;
  return Math.min(1, Math.max(0, (Math.max(h, a) / total - 0.5) / 0.3));
}

export function analyze(m: Market, stats?: MatchStats): Analysis {
  const yes = m.prices[0] ?? 0.5;
  const no = m.prices[1] ?? 1 - yes;
  const liq = Math.min(1, Math.log10(Math.max(m.liquidity, 1)) / 5.3);
  const vol = Math.min(1, Math.log10(Math.max(m.volume24h, 1)) / 5);
  const spr = Math.max(0, 1 - (m.spread * 100) / 6);
  const fav = Math.max(yes, no);
  const val = fav > 0.97 ? 0 : fav > 0.9 ? 0.5 : 1;
  const dom = stats ? dominance(stats) : null;
  const criteria = dom === null
    ? [
        { label: "Liquidez", weight: 35, value: liq },
        { label: "Volume 24h", weight: 25, value: vol },
        { label: "Spread", weight: 25, value: spr },
        { label: "Valor do favorito", weight: 15, value: val },
      ]
    : [
        { label: "Liquidez", weight: 30, value: liq },
        { label: "Volume 24h", weight: 20, value: vol },
        { label: "Spread", weight: 20, value: spr },
        { label: "Valor do favorito", weight: 15, value: val },
        { label: "Domínio em campo", weight: 15, value: dom },
      ];
  const score = Math.round(criteria.reduce((t, c) => t + c.weight * c.value, 0));
  const verdict: Verdict = score >= 85 ? "Entrada Forte" : score >= 60 ? "Observar" : "Evitar";
  const backYes = yes >= no;
  const pickIdx = backYes ? 0 : 1;
  const pickPrice = m.prices[pickIdx] ?? 0.5;
  const out = m.outcomes[pickIdx] ?? (backYes ? "Yes" : "No");
  const pick = out === "Yes" ? "Sim" : out === "No" ? "Não" : out;
  const reasons = [
    `${m.liquidity > 20000 ? "Liquidez sólida" : "Liquidez baixa"} (${money(m.liquidity)})`,
    `${m.spread <= 0.03 ? "Spread apertado" : "Spread largo"} (${(m.spread * 100).toFixed(1)}¢)`,
    `${m.volume24h > 10000 ? "Forte fluxo 24h" : "Fluxo fraco 24h"} (${money(m.volume24h)})`,
  ];
  if (stats) {
    const [dh, da] = stats.dangerousAttacks;
    reasons.push(`Ataques perigosos ${dh}–${da}, posse ${stats.possession[0]}%–${stats.possession[1]}%`);
  }
  return { ...m, criteria, score, verdict, side: pickIdx === 0 ? "BACK" : "LAY", pick, pickPrice, reasons };
}

/** Entry simulator: buying at `price` (0–1) pays $1 per share if the pick wins. */
export function simulateEntry(stake: number, price: number) {
  if (!(stake > 0) || !(price > 0) || price >= 1) return null;
  const shares = stake / price;
  return { shares, odd: 1 / price, payout: shares, profit: shares - stake, loss: stake, breakEven: price };
}

/** All live consumers share this safety gate; the raw analytical score stays unchanged. */
export function analyzeLive(market: Market, match?: LiveMatch, now = Date.now()) {
  const analysis = analyze(market, match?.stats);
  const blockReasons = signalBlockReasons(analysis.score, match, now);
  return { ...analysis, verdict: blockReasons.length ? "Bloqueado" as const : analysis.verdict,
    signalEligible: blockReasons.length === 0, blockReasons };
}
