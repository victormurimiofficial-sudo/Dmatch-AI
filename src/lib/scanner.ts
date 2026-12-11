import type { Signal, Tick } from "../types";

export type DigitMetric = {
  digit: number;
  baselineFrequency: number;
  recentFrequency: number;
  frequencyLift: number | null;
  transitionRate: number;
  recentTransitionRate: number;
  transitionSamples: number;
  recentTransitionSamples: number;
};
export type DigitAnalysis = {
  digitStats: DigitMetric[];
  sampleSize: number;
  recentSampleSize: number;
  targetFrequency: number;
  recentFrequency: number;
  transitionRate: number;
  recentTransitionRate: number;
  transitionSamples: number;
  recentTransitionSamples: number;
  frequencyLift: number | null;
  transitionLift: number | null;
  /** A deterministic ranking heuristic, not a probability or forecast. */
  strength: number;
  currentDigit: number;
  targetDigit: number;
  walkForwardAccuracy: number | null;
  baselineAccuracy: number | null;
  walkForwardSamples: number;
};

type TransitionStats = { contexts: number; hits: number; rate: number };
type Candidate = {
  targetDigit: number;
  longTransition: TransitionStats;
  recentTransition: TransitionStats;
  targetFrequency: number;
  recentFrequency: number;
  frequencyLift: number | null;
  transitionLift: number | null;
  longPosteriorRate: number;
  recentPosteriorRate: number;
  strength: number;
};

function cleanTicks(ticks: Tick[]): Tick[] {
  // One event is one observation. Identical quotes and same-second timestamps
  // are valid Deriv ticks and must not be deduplicated.
  return ticks
    .filter((tick) => Number.isFinite(tick.epoch) && Number.isFinite(tick.quote)
      && Number.isInteger(tick.digit) && tick.digit! >= 0 && tick.digit! <= 9)
    .slice()
    .sort((a, b) => a.epoch - b.epoch);
}

function transitionStats(digits: number[], from: number, to: number): TransitionStats {
  let contexts = 0;
  let hits = 0;
  for (let i = 0; i < digits.length - 1; i += 1) {
    if (digits[i] === from) {
      contexts += 1;
      if (digits[i + 1] === to) hits += 1;
    }
  }
  return { contexts, hits, rate: contexts ? hits / contexts : 0 };
}

function countDigit(digits: number[], target: number): number {
  return digits.reduce((count, digit) => count + Number(digit === target), 0);
}

function pct(value: number): number {
  return Math.round(value * 1000) / 10;
}

function ratio(recent: number, baseline: number): number | null {
  // A zero empirical baseline makes a multiplicative lift undefined.
  return baseline > 0 ? Math.round((recent / baseline) * 100) / 100 : null;
}

function walkForwardValidation(digits: number[]): { model: number | null; baseline: number | null; samples: number } {
  if (digits.length < 120) return { model: null, baseline: null, samples: 0 };
  const start = Math.max(100, digits.length - 200);
  let modelHits = 0;
  let baselineHits = 0;
  let samples = 0;
  for (let index = start; index < digits.length - 1; index += 1) {
    const history = digits.slice(Math.max(0, index - 500), index);
    if (history.length < 100) continue;
    const current = digits[index];
    const globalCounts = Array.from({ length: 10 }, (_, digit) => countDigit(history, digit));
    const total = history.length;
    const globalRates = globalCounts.map((count) => count / total);
    const transitions = Array.from({ length: 10 }, () => 0);
    let contexts = 0;
    for (let i = 0; i < history.length - 1; i += 1) {
      if (history[i] === current) {
        contexts += 1;
        transitions[history[i + 1]] += 1;
      }
    }
    const posterior = transitions.map((hits, digit) => (hits + 2 * globalRates[digit]) / (contexts + 2));
    const modelPrediction = posterior.reduce((best, value, digit) =>
      value > posterior[best] ? digit : best, 0);
    const baselinePrediction = globalCounts.reduce((best, value, digit) =>
      value > globalCounts[best] ? digit : best, 0);
    if (modelPrediction === digits[index + 1]) modelHits += 1;
    if (baselinePrediction === digits[index + 1]) baselineHits += 1;
    samples += 1;
  }
  return samples ? {
    model: pct(modelHits / samples),
    baseline: pct(baselineHits / samples),
    samples,
  } : { model: null, baseline: null, samples: 0 };
}

function makeCandidates(digits: number[]): Candidate[] {
  const recent = digits.slice(-100);
  const currentDigit = digits[digits.length - 1];
  return Array.from({ length: 10 }, (_, targetDigit) => {
    const longTransition = transitionStats(digits, currentDigit, targetDigit);
    const recentTransition = transitionStats(recent, currentDigit, targetDigit);
    const targetFrequency = countDigit(digits, targetDigit) / digits.length;
    const recentFrequency = countDigit(recent, targetDigit) / recent.length;
    const frequencyLift = ratio(recentFrequency, targetFrequency);
    const transitionLift = ratio(recentTransition.rate, longTransition.rate);
    // Empirical-Bayes smoothing shrinks sparse transition rates toward each
    // window's unconditional digit frequency instead of trusting tiny samples.
    const priorWeight = 2;
    const longPosteriorRate = (longTransition.hits + priorWeight * targetFrequency)
      / (longTransition.contexts + priorWeight);
    const recentPosteriorRate = (recentTransition.hits + priorWeight * recentFrequency)
      / (recentTransition.contexts + priorWeight);
    // This bounded score ranks posterior shifts; it is not a win probability.
    const rawScore = Math.max(0, recentPosteriorRate - longPosteriorRate) * 60
      + Math.max(0, recentFrequency - targetFrequency) * 40;
    const strength = Math.round(Math.min(100, rawScore));
    return { targetDigit, longTransition, recentTransition, targetFrequency,
      recentFrequency, frequencyLift, transitionLift, longPosteriorRate,
      recentPosteriorRate, strength };
  });
}

/**
 * Describes the most recent tick sample (up to 1,000 events). Entry qualification
 * requires the full 1,000-tick window and compares it with the latest 100 ticks.
 * Reported rates are empirical counts, not calibrated win probabilities.
 */
export function analyseDigits(ticks: Tick[]): DigitAnalysis | null {
  const all = cleanTicks(ticks).slice(-1000);
  if (all.length < 10) return null;
  const digits = all.map((tick) => tick.digit!);
  const recent = digits.slice(-100);
  const currentDigit = digits[digits.length - 1];
  const candidates = makeCandidates(digits);
  const best = candidates.slice().sort((a, b) => b.strength - a.strength || a.targetDigit - b.targetDigit)[0];
  if (!best) return null;
  const validation = walkForwardValidation(digits);
  return {
    digitStats: candidates.slice().sort((a, b) => a.targetDigit - b.targetDigit).map((item) => ({
      digit: item.targetDigit,
      baselineFrequency: pct(item.targetFrequency),
      recentFrequency: pct(item.recentFrequency),
      frequencyLift: item.frequencyLift,
      transitionRate: pct(item.longTransition.rate),
      recentTransitionRate: pct(item.recentTransition.rate),
      transitionSamples: item.longTransition.contexts,
      recentTransitionSamples: item.recentTransition.contexts,
    })),
    sampleSize: all.length,
    recentSampleSize: recent.length,
    targetFrequency: pct(best.targetFrequency),
    recentFrequency: pct(best.recentFrequency),
    transitionRate: pct(best.longTransition.rate),
    recentTransitionRate: pct(best.recentTransition.rate),
    transitionSamples: best.longTransition.contexts,
    recentTransitionSamples: best.recentTransition.contexts,
    frequencyLift: best.frequencyLift,
    transitionLift: best.transitionLift,
    strength: best.strength,
    currentDigit,
    targetDigit: best.targetDigit,
    walkForwardAccuracy: validation.model,
    baselineAccuracy: validation.baseline,
    walkForwardSamples: validation.samples,
  };
}

const MIN_LONG_CONTEXTS = 20;
const MIN_RECENT_CONTEXTS = 8;
const MIN_RECENT_FREQUENCY_COUNT = 15;

function qualifies(candidate: Candidate): boolean {
  if (candidate.longTransition.contexts < MIN_LONG_CONTEXTS
      || candidate.recentTransition.contexts < MIN_RECENT_CONTEXTS) return false;
  const longRate = candidate.longPosteriorRate;
  const recentRate = candidate.recentPosteriorRate;
  const transitionShift = candidate.longTransition.contexts >= MIN_LONG_CONTEXTS
    && candidate.recentTransition.contexts >= MIN_RECENT_CONTEXTS
    && recentRate >= longRate + 0.10
    && recentRate >= Math.max(0.18, longRate * 1.35);
  const frequencyShift = candidate.recentFrequency * 100 >= MIN_RECENT_FREQUENCY_COUNT
    && candidate.recentFrequency >= candidate.targetFrequency + 0.05
    && candidate.recentFrequency >= candidate.targetFrequency * 1.25;
  return transitionShift || frequencyShift;
}

/** Emit only when the 1,000/100 windows and explicit sample/shift gates qualify. */
export function evaluateMatches(symbol: string, ticks: Tick[]): Signal | null {
  if (!symbol) return null;
  const all = cleanTicks(ticks).slice(-1000);
  if (all.length !== 1000) return null;
  const digits = all.map((tick) => tick.digit!);
  const currentDigit = digits[digits.length - 1];
  const winner = makeCandidates(digits)
    .filter(qualifies)
    .sort((a, b) => b.strength - a.strength || a.targetDigit - b.targetDigit)[0];
  if (!winner) return null;
  const latest = all[all.length - 1];
  const createdAt = Math.round(latest.epoch * 1000);
  return {
    id: `${symbol}-MATCH-${currentDigit}-${winner.targetDigit}-${latest.epoch}-${latest.quote}`,
    symbol,
    direction: "MATCHES",
    digit: winner.targetDigit,
    reference: latest.quote,
    createdAt,
    confidence: winner.strength,
    reason: `Bayesian-smoothed ${currentDigit} → ${winner.targetDigit} · recent transition estimate ${pct(winner.recentPosteriorRate)}% vs ${pct(winner.longPosteriorRate)}% baseline · ${winner.longTransition.contexts} baseline contexts · ${winner.recentTransition.contexts} recent contexts · screening score only`,
    patternMatches: winner.longTransition.contexts,
    status: "OPEN",
    sampleSize: 1000,
    recentSampleSize: 100,
    targetFrequency: pct(winner.targetFrequency),
    recentFrequency: pct(winner.recentFrequency),
    transitionRate: pct(winner.longTransition.rate),
    recentTransitionRate: pct(winner.recentTransition.rate),
    recentTransitionSamples: winner.recentTransition.contexts,
    frequencyLift: winner.frequencyLift,
    transitionLift: winner.transitionLift,
  };
}

/**
 * Fast one-tick Matches screening from only the latest 10 valid observations.
 * It looks for a repeated transition out of the current digit: at least two
 * prior occurrences of the current digit must lead to the same next digit,
 * with a 2/3 minimum empirical hit rate, and the most recent occurrence must
 * confirm that same transition. This is a small-sample heuristic, not an edge
 * or a win-probability estimate.
 */
export function evaluateQuickMatches(symbol: string, ticks: Tick[]): Signal | null {
  if (!symbol) return null;
  const sample = cleanTicks(ticks).slice(-10);
  if (sample.length !== 10) return null;
  const digits = sample.map((tick) => tick.digit!);
  const currentDigit = digits[digits.length - 1];
  const outcomes: number[] = [];
  for (let index = 0; index < digits.length - 1; index += 1) {
    if (digits[index] === currentDigit) outcomes.push(digits[index + 1]);
  }
  if (outcomes.length < 2) return null;
  const counts = Array.from({ length: 10 }, (_, digit) =>
    outcomes.reduce((total, outcome) => total + Number(outcome === digit), 0)
  );
  const targetDigit = counts
    .map((hits, digit) => ({ hits, digit }))
    .sort((a, b) => b.hits - a.hits || a.digit - b.digit)[0]?.digit;
  if (targetDigit === undefined) return null;
  const hits = counts[targetDigit];
  const rate = hits / outcomes.length;
  const latestContext = outcomes[outcomes.length - 1];
  if (hits < 2 || rate < 2 / 3 || latestContext !== targetDigit) return null;
  const latest = sample[sample.length - 1];
  const createdAt = Math.round(latest.epoch * 1000);
  const patternKey = `${currentDigit}>${targetDigit}`;
  const score = Math.min(95, 60 + Math.round(rate * 20) + Math.min(3, outcomes.length - 2) * 5);
  const targetFrequency = pct(countDigit(digits, targetDigit) / digits.length);
  const transitionRate = pct(rate);
  return {
    id: `${symbol}-QUICK-MATCH-${patternKey}-${latest.epoch}-${latest.quote}`,
    symbol,
    direction: "MATCHES",
    digit: targetDigit,
    patternKey,
    reference: latest.quote,
    createdAt,
    confidence: score,
    reason: `Latest 10 ticks · ${currentDigit} → ${targetDigit} · ${hits}/${outcomes.length} repeated transitions · screening score only`,
    patternMatches: outcomes.length,
    status: "OPEN",
    sampleSize: 10,
    recentSampleSize: 10,
    targetFrequency,
    recentFrequency: targetFrequency,
    transitionRate,
    recentTransitionRate: transitionRate,
    recentTransitionSamples: outcomes.length,
    frequencyLift: null,
    transitionLift: null,
  };
}

/** A scanner observation is never an execution outcome. Retire it only on a valid, later live tick from its own market. */
export function settleOnNextTick(signal: Signal, tickSymbol: string, tick: Tick): Signal {
  if (signal.status !== "OPEN" || signal.symbol !== tickSymbol || tick.historical
      || !Number.isFinite(signal.createdAt) || !Number.isFinite(tick.epoch)
      || tick.epoch * 1000 <= signal.createdAt || !Number.isFinite(tick.quote)
      || !Number.isInteger(tick.digit) || tick.digit! < 0 || tick.digit! > 9) return signal;
  return { ...signal, status: "EXPIRED" };
}

/** Trade-entry freshness guard. Wall-clock future timestamps fail closed. */
export function isSignalFresh(signal: Signal, now = Date.now(), maxAgeMs = 10_000): boolean {
  return signal.status === "OPEN" && Number.isFinite(signal.createdAt)
    && Number.isFinite(now) && Number.isFinite(maxAgeMs) && maxAgeMs > 0
    && now >= signal.createdAt && now - signal.createdAt <= maxAgeMs;
}
