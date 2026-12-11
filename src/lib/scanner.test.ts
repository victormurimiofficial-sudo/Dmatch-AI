import { describe, expect, it } from "vitest";
import { analyseDigits, evaluateMatches, isSignalFresh, settleOnNextTick } from "./scanner";
import type { Tick } from "../types";

function digitTicks(digits: number[], historical = false): Tick[] {
  return digits.map((digit, index) => ({ epoch: index + 1, quote: 1000 + index / 100, digit, historical }));
}

function risingTransitionPattern(): number[] {
  const digits = Array.from({ length: 1000 }, (_, index) => index % 10);
  let nineCount = 0;
  for (let index = 0; index < digits.length - 1; index += 1) {
    if (digits[index] === 9) {
      nineCount += 1;
      if (index >= 900 || nineCount % 2 === 0) digits[index + 1] = 1;
    }
  }
  digits[digits.length - 1] = 9;
  return digits;
}

describe("rolling digit analysis", () => {
  it("waits for the full 1,000-tick model window", () => {
    expect(analyseDigits(digitTicks(Array(999).fill(7)))).toBeNull();
    expect(analyseDigits(digitTicks(Array(1000).fill(7)))?.sampleSize).toBe(1000);
    const analysis = analyseDigits(digitTicks(risingTransitionPattern()));
    expect(analysis?.sampleSize).toBe(1000);
    expect(analysis?.recentSampleSize).toBe(100);
    expect(analysis?.digitStats).toHaveLength(10);
    expect(analysis?.recentSampleSize).toBe(100);
    expect(analysis?.topDigit).toBeGreaterThanOrEqual(0);
    expect(analysis?.secondDigit).toBeGreaterThanOrEqual(0);
    expect(analysis?.leastDigit).toBeGreaterThanOrEqual(0);
    expect(analysis?.transitionCandidates).toHaveLength(3);
  });

  it("reports chronological walk-forward accuracy beside an unconditional baseline", () => {
    const analysis = analyseDigits(digitTicks(risingTransitionPattern()));
    expect(analysis?.walkForwardSamples).toBeGreaterThan(100);
    expect(Number.isFinite(analysis?.walkForwardAccuracy)).toBe(true);
    expect(Number.isFinite(analysis?.baselineAccuracy)).toBe(true);
    expect(analysis?.walkForwardAccuracy).toBeGreaterThanOrEqual(0);
    expect(analysis?.walkForwardAccuracy).toBeLessThanOrEqual(100);
  });

  it("uses empirical conditional counts with no smoothing", () => {
    const digits = Array.from({ length: 1000 }, (_, index) => index % 10);
    const analysis = analyseDigits(digitTicks(digits));
    const nineToZero = analysis?.digitStats.find((item) => item.digit === 0);
    expect(nineToZero?.transitionSamples).toBe(99);
    expect(nineToZero?.transitionRate).toBe(100);
    expect(nineToZero?.recentTransitionSamples).toBe(9);
    expect(nineToZero?.recentTransitionRate).toBe(100);
  });

  it("returns a deterministic observed pattern without treating its score as a probability", () => {
    const ticks = digitTicks(risingTransitionPattern());
    const first = analyseDigits(ticks);
    const second = analyseDigits(ticks);
    expect(first).toEqual(second);
    expect(first?.currentDigit).toBe(9);
    expect(first?.currentDigit).toBe(9);
    expect(first?.transitionCandidates[0]?.digit).toBe(1);
    const signal = evaluateMatches("R_100", ticks);
    expect(signal?.direction).toBe("MATCHES");
    expect(signal?.digit).toBe(1);
    expect(signal?.patternKey).toBe("9>1");
    expect(signal?.confidence).toBeGreaterThan(0);
    expect(signal!.confidence).toBeLessThanOrEqual(99);
    expect(signal?.status).toBe("OPEN");
    expect(signal?.reason).toContain("recent transition");
  });

  it("does not enter until a 1,000-tick source-to-target transition qualifies", () => {
    const ticks = digitTicks(risingTransitionPattern());
    const signal = evaluateMatches("1HZ25V", ticks);
    expect(signal?.patternKey).toBe("9>1");
    expect(signal?.digit).toBe(1);
    expect(signal?.sampleSize).toBe(1000);
    expect(signal?.reason).toContain("recent transition");
  });

  it("does not issue a signal on every tick for an unqualified transition", () => {
    const randomLike = digitTicks(Array.from({length:1000},(_,index)=>index%10));
    expect(evaluateMatches("R_100",randomLike)).toBeNull();
  });

  it("fails closed for stationary/no-shift observations", () => {
    const sameDigit = digitTicks(Array(1000).fill(7));
    expect(analyseDigits(sameDigit)).not.toBeNull();
    expect(evaluateMatches("R_100", sameDigit)).toBeNull();
  });

  it("represents undefined multiplicative lifts instead of infinity", () => {
    const analysis = analyseDigits(digitTicks(Array(1000).fill(7)));
    expect(analysis?.digitStats.find((item) => item.digit === 0)?.frequencyLift).toBeNull();
    expect(Number.isFinite(analysis?.currentDigitFrequency)).toBe(true);
  });

  it("retains distinct same-second and identical-price tick events", () => {
    const ticks = digitTicks(risingTransitionPattern());
    ticks[1].epoch = ticks[0].epoch;
    ticks[1].quote = ticks[0].quote;
    expect(analyseDigits(ticks)?.sampleSize).toBe(1000);
    expect(evaluateMatches("R_100", ticks)?.sampleSize).toBe(1000);
  });

  it("ignores missing or invalid digits rather than inventing them", () => {
    const ticks = digitTicks([...risingTransitionPattern(), 9]);
    ticks[50].digit = undefined;
    const result = analyseDigits(ticks);
    expect(result?.sampleSize).toBe(1000);
    expect(result?.currentDigit).toBe(9);
  });

  it("orders events by timestamp before taking rolling windows", () => {
    const ordered = digitTicks(risingTransitionPattern());
    const shuffled = ordered.slice().reverse();
    expect(analyseDigits(shuffled)).toEqual(analyseDigits(ordered));
  });

  it("creates stable signal ids/timestamps from the observed tick", () => {
    const ticks = digitTicks(risingTransitionPattern());
    const first = evaluateMatches("R_100", ticks);
    const second = evaluateMatches("R_100", ticks);
    expect(first?.id).toBe(second?.id);
    expect(first?.createdAt).toBe(1000 * ticks.at(-1)!.epoch);
  });

  it("expires observations only after a strictly later valid live tick, never as a win or loss", () => {
    const signal = evaluateMatches("R_100", digitTicks(risingTransitionPattern()));
    expect(signal).not.toBeNull();
    const invalid = { epoch: 1001, quote: 1000.01, digit: undefined };
    expect(settleOnNextTick(signal!, "R_100", invalid)).toBe(signal);
    expect(settleOnNextTick(signal!, "R_25", { ...invalid, digit: 1 })).toBe(signal);
    expect(settleOnNextTick(signal!, "R_100", { ...invalid, digit: 1, historical: true })).toBe(signal);
    expect(settleOnNextTick(signal!, "R_100", { ...invalid, digit: 1, epoch: 1000 })).toBe(signal);
    const sameDigit = settleOnNextTick(signal!, "R_100", { ...invalid, digit: signal!.digit });
    const differentDigit = settleOnNextTick(signal!, "R_100", { ...invalid, digit: (signal!.digit + 1) % 10 });
    expect(sameDigit.status).toBe("EXPIRED");
    expect(differentDigit.status).toBe("EXPIRED");
    expect(sameDigit).not.toHaveProperty("exit");
    expect(settleOnNextTick(sameDigit, "R_100", { ...invalid, digit: signal!.digit })).toBe(sameDigit);
  });

  it("fails freshness checks for expired, stale, future-dated, or malformed observations", () => {
    const signal = evaluateMatches("R_100", digitTicks(risingTransitionPattern()))!;
    expect(isSignalFresh(signal, signal.createdAt + 10_000)).toBe(true);
    expect(isSignalFresh(signal, signal.createdAt + 10_001)).toBe(false);
    expect(isSignalFresh({ ...signal, status: "EXPIRED" }, signal.createdAt + 1)).toBe(false);
    expect(isSignalFresh(signal, signal.createdAt - 1)).toBe(false);
    expect(isSignalFresh({ ...signal, createdAt: Number.NaN }, signal.createdAt + 1)).toBe(false);
  });
});
