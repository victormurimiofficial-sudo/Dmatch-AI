import type { Signal, Tick } from "../types";

// A transparent baseline detector, not a promise of predictive accuracy.
// It scores short-term directional persistence + movement efficiency and emits only
// when the minimum sample size and threshold are met.
export function evaluatePattern(symbol: string, ticks: Tick[]): Signal | null {
  if (ticks.length < 24) return null;
  const recent = ticks.slice(-24);
  if (!recent.every((tick) => Number.isFinite(tick.quote) && Number.isFinite(tick.epoch))) return null;
  const changes = recent.slice(1).map((t, i) => t.quote - recent[i].quote);
  const ups = changes.filter((x) => x > 0).length;
  const downs = changes.filter((x) => x < 0).length;
  const net = recent[recent.length - 1].quote - recent[0].quote;
  const absMove = changes.reduce((sum, x) => sum + Math.abs(x), 0);
  if (!absMove || !net) return null;
  const direction = net > 0 ? "RISE" : "FALL";
  const aligned = direction === "RISE" ? ups : downs;
  const persistence = aligned / changes.length;
  const efficiency = Math.abs(net) / absMove;
  const signature = changes.slice(-6).map((move) => move > 0 ? 1 : move < 0 ? -1 : 0);
  const prior = ticks.slice(0, -24);
  let patternMatches = 0;
  let patternWins = 0;
  for (let end = 6; end + 5 < prior.length; end += 1) {
    const priorMoves = prior.slice(end - 6, end + 1).map((tick, index, window) => index === 0 ? 0 : tick.quote - window[index - 1].quote).slice(1);
    const mismatches = priorMoves.reduce((count, move, index) => count + ((move > 0 ? 1 : move < 0 ? -1 : 0) === signature[index] ? 0 : 1), 0);
    if (mismatches > 1) continue;
    patternMatches += 1;
    const entry = prior[end].quote;
    const exit = prior[end + 5].quote;
    if (direction === "RISE" ? exit > entry : exit < entry) patternWins += 1;
    end += 10; // Keep pattern and five-tick outcome windows from overlapping.
  }
  const repeatWinRate = patternMatches >= 2 ? Math.round((patternWins / patternMatches) * 100) : null;
  const baseScore = (persistence * 0.65 + efficiency * 0.35) * 100;
  const recurrenceScore = repeatWinRate === null ? baseScore : baseScore * 0.8 + repeatWinRate * 0.2;
  const confidence = Math.round(Math.min(89, Math.max(0, recurrenceScore)));
  if (confidence < 68 || aligned < 15) return null;
  const recurrenceNote = repeatWinRate === null ? (patternMatches ? `${patternMatches} prior repeat · insufficient sample` : "no prior repeat") : `${patternMatches} similar repeats · ${repeatWinRate}% historical follow-through`;
  return { id: `${symbol}-${recent[recent.length - 1].epoch}-${recent[recent.length - 1].quote}`, symbol, direction, reference: recent[recent.length - 1].quote, createdAt: Date.now(), confidence, reason: `${aligned}/23 ticks aligned · ${(efficiency * 100).toFixed(0)}% efficiency · ${recurrenceNote}`, patternMatches, repeatWinRate, status: "OPEN" };
}

export type ReplaySummary = { trades: number; wins: number; losses: number; winRate: number | null };

// Walks forward through historical ticks: each decision sees only the prior
// 24 ticks, and its outcome is measured exactly five ticks later.
export function replayHistorical(symbol: string, ticks: Tick[]): ReplaySummary {
  const history = ticks.filter((tick) => tick.historical && Number.isFinite(tick.quote) && Number.isFinite(tick.epoch));
  let wins = 0;
  let losses = 0;
  let nextEligibleIndex = 23;
  for (let index = 23; index + 5 < history.length; index += 1) {
    if (index < nextEligibleIndex) continue;
    const candidate = evaluatePattern(symbol, history.slice(0, index + 1));
    if (!candidate) continue;
    const exitQuote = history[index + 5].quote;
    const won = candidate.direction === "RISE" ? exitQuote > candidate.reference : exitQuote < candidate.reference;
    if (won) wins += 1;
    else losses += 1;
    nextEligibleIndex = index + 24;
  }
  const trades = wins + losses;
  return { trades, wins, losses, winRate: trades ? Math.round((wins / trades) * 100) : null };
}
