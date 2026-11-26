import type { LiveMatch } from "./markets.functions";

/**
 * Matches a Polymarket market to an iSports match that is currently in play.
 * Pure and browser-safe: no server code, no env vars.
 */

const GENERIC = new Set([
  "fc", "cf", "sc", "ca", "afc", "ac", "aek", "fk", "bk", "sk", "if", "club", "cd", "cp",
  "ec", "sd", "ud", "dep", "de", "da", "do", "del", "la", "el", "u17", "u19", "u20", "u21",
  "u23", "w", "m", "f", "b", "women", "men", "reserve", "reserves", "team", "the", "and",
  "vs", "fem", "masculino",
]);

export const norm = (s: string): string => {
  const stripped = (s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const clean = stripped.replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9 ]+/g, " ");
  return clean.split(/\s+/).filter((t) => t.length > 1 && !GENERIC.has(t)).join(" ");
};

const toks = (s: string) => new Set(norm(s).split(" ").filter(Boolean));

/** A team is named in the question when every one of its words is there, or when its
 *  distinctive last word is ("Atletico Mineiro" -> "CA Mineiro"). */
const nameMatch = (name: string, q: Set<string>): boolean => {
  const seq = norm(name).split(" ").filter(Boolean);
  if (!seq.length) return false;
  if (seq.every((t) => q.has(t))) return true;
  const last = seq[seq.length - 1] ?? "";
  return last.length > 4 && q.has(last);
};

const num = (v: string | undefined, f = 0) => (v == null || v === "" ? f : Number(v));

/** "2026-11-26 01:00:00+00" / "2026-11-26T01:00:00Z" -> epoch ms. */
export const parseKickoff = (s: string | null | undefined): number | null => {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?\s*(Z|[+-]\d{2}:?\d{2}|[+-]\d{2})?$/i.exec(s.trim());
  if (!m) return null;
  const base = Date.UTC(num(m[1]), num(m[2], 1) - 1, num(m[3], 1), num(m[4]), num(m[5]), num(m[6]));
  const off = m[7];
  if (!off || off.toUpperCase() === "Z") return base;
  const sign = off.startsWith("-") ? -1 : 1;
  const [oh, om] = off.slice(1).split(":");
  return base - sign * (num(oh) * 60 + num(om)) * 60000;
};

const TIME_TOL = 20 * 60 * 1000;
const STARTED_WINDOW = 4 * 60 * 60 * 1000;

/** The live match this market belongs to, or null when the market is not in play. */
export function findLiveMatch(
  market: { question: string; gameStart: string | null },
  live: LiveMatch[],
  now: number = Date.now(),
): LiveMatch | null {
  const q = toks(market.question);
  const gs = parseKickoff(market.gameStart);
  let best: LiveMatch | null = null;
  let bestScore = -Infinity;

  for (const lm of live) {
    const h = nameMatch(lm.home, q);
    const a = nameMatch(lm.away, q);
    if (!h && !a) continue;
    const onTime = gs != null && lm.kickoff > 0 && Math.abs(gs - lm.kickoff) <= TIME_TOL;
    const drift = gs != null && lm.kickoff > 0 ? Math.min(1, Math.abs(gs - lm.kickoff) / 3_600_000) : 0;
    const score = (h && a ? 2 : 1) + (onTime ? 3 : 0) - drift;
    if (score > bestScore) {
      bestScore = score;
      best = lm;
    }
  }
  if (!best) return null;

  // Both teams named: that fixture is on the pitch.
  if (nameMatch(best.home, q) && nameMatch(best.away, q)) return best;
  // One team named: only a match market whose kickoff already passed is in play.
  return gs != null && gs <= now && now - gs <= STARTED_WINDOW ? best : null;
}
