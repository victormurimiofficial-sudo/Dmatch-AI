import type { Signal, Tick } from "../types";

export function lastDigit(quote: number, pipSize?: number): number | null {
  if (!Number.isFinite(quote)) return null;
  if (pipSize && Number.isFinite(pipSize) && pipSize > 0) {
    const decimals = Math.max(0, Math.min(10, Math.round(-Math.log10(pipSize))));
    const scaled = Math.round(Math.abs(quote) * (10 ** decimals));
    return scaled % 10;
  }
  const decimal = String(Math.abs(quote)).split(".")[1] ?? "";
  const digit = decimal.slice(-1);
  return digit && /\\d/.test(digit) ? Number(digit) : null;
}

/**
 * Digit Matches research model:
 * - Uses the actual last digit supplied by Deriv's quote precision.
 * - Builds a conditional next-digit distribution for the current last digit.
 * - Requires a meaningful number of historical transitions before emitting.
 * Confidence is an observed sample hit rate, not a promise or guaranteed edge.
 */
export function evaluateMatches(symbol: string, ticks: Tick[]): Signal | null {
  const usable = ticks.filter(t => Number.isFinite(t.epoch) && Number.isFinite(t.quote) && Number.isInteger(t.digit) && t.digit! >= 0 && t.digit! <= 9).slice(-600);
  if (usable.length < 80) return null;
  const currentDigit = usable[usable.length - 1].digit!;
  const transitions = new Map<number, number[]>();
  for (let i = 0; i < usable.length - 1; i++) {
    if (usable[i].digit !== currentDigit) continue;
    const nextDigit = usable[i + 1].digit;
    if (nextDigit === undefined) continue;
    const samples = transitions.get(nextDigit) ?? [];
    samples.push(i);
    transitions.set(nextDigit, samples);
  }
  const ranked = [...transitions.entries()].map(([digit, indices]) => ({ digit, indices, count: indices.length }))
    .sort((a,b) => b.count - a.count || a.digit - b.digit);
  const best = ranked[0];
  if (!best || best.count < 12) return null;
  const hitRate = best.count / ranked.reduce((sum,item)=>sum+item.count,0);
  const confidence = Math.round(hitRate * 100);
  const reference = usable[usable.length - 1].quote;
  const createdAt = Date.now();
  return {
    id: `${symbol}-MATCH-${currentDigit}-${best.digit}-${usable[usable.length - 1].epoch}`,
    symbol, direction: "MATCHES", digit: best.digit, reference, createdAt, confidence,
    reason: `Digit ${currentDigit} context · ${best.count} historical transitions · observed hit rate`,
    patternMatches: best.count, repeatWinRate: confidence, status: "OPEN", observedTicks: 0
  };
}

export type ReplaySummary = { trades: number; wins: number; losses: number; winRate: number | null };
export function replayHistorical(symbol: string, ticks: Tick[]): ReplaySummary {
  const history = ticks.filter(t => t.historical && Number.isInteger(t.digit) && t.digit! >= 0 && t.digit! <= 9);
  let wins = 0, losses = 0, nextIndex = 0;
  for (let i = 0; i + 1 < history.length; i++) {
    if (i < nextIndex) continue;
    const candidate = evaluateMatches(symbol, history.slice(0, i + 1));
    if (!candidate) continue;
    if (history[i + 1].digit === candidate.digit) wins++; else losses++;
    nextIndex = i + 1;
  }
  const trades = wins + losses;
  return { trades, wins, losses, winRate: trades ? Math.round(wins / trades * 100) : null };
}
