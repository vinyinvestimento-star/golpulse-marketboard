import type { Market } from "./markets.functions";

export type Verdict = "Entrada Forte" | "Observar" | "Evitar";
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

export function analyze(m: Market): Analysis {
  const yes = m.prices[0] ?? 0.5;
  const no = m.prices[1] ?? 1 - yes;
  const liq = Math.min(1, Math.log10(Math.max(m.liquidity, 1)) / 5.3);
  const vol = Math.min(1, Math.log10(Math.max(m.volume24h, 1)) / 5);
  const spr = Math.max(0, 1 - (m.spread * 100) / 6);
  const fav = Math.max(yes, no);
  const val = fav > 0.97 ? 0 : fav > 0.9 ? 0.5 : 1;
  const score = Math.round(100 * (0.35 * liq + 0.25 * vol + 0.25 * spr + 0.15 * val));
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
  const criteria = [
    { label: "Liquidez", weight: 35, value: liq },
    { label: "Volume 24h", weight: 25, value: vol },
    { label: "Spread", weight: 25, value: spr },
    { label: "Valor do favorito", weight: 15, value: val },
  ];
  return { ...m, criteria, score, verdict, side: pickIdx === 0 ? "BACK" : "LAY", pick, pickPrice, reasons };
}

/** Entry simulator: buying at `price` (0–1) pays $1 per share if the pick wins. */
export function simulateEntry(stake: number, price: number) {
  if (!(stake > 0) || !(price > 0) || price >= 1) return null;
  const shares = stake / price;
  return { shares, odd: 1 / price, payout: shares, profit: shares - stake, loss: stake, breakEven: price };
}
