import { describe, expect, it } from "vitest";
import { analyseDigits, evaluateMatches, evaluateQuickMatches, isSignalFresh, settleOnNextTick } from "./scanner";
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
  it("builds rolling context from 10 or more valid observations", () => {
    expect(analyseDigits(digitTicks(Array(9).fill(7)))).toBeNull();
    expect(analyseDigits(digitTicks(Array(10).fill(7)))?.sampleSize).toBe(10);
    const analysis = analyseDigits(digitTicks(risingTransitionPattern()));
    expect(analysis?.sampleSize).toBe(1000);
    expect(analysis?.recentSampleSize).toBe(100);
    expect(analysis?.digitStats).toHaveLength(10);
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
    expect(first?.targetDigit).toBe(1);
    expect(first?.strength).toBeGreaterThan(0);
    const signal = evaluateMatches("R_100", ticks);
    expect(signal?.direction).toBe("MATCHES");
    expect(signal?.digit).toBe(1);
    expect(signal?.confidence).toBe(first?.strength);
    expect(signal!.confidence).toBeLessThan(100);
    expect(signal?.status).toBe("OPEN");
    expect(signal?.reason).toContain("Bayesian-smoothed");
  });

  it("qualifies a repeated current-to-next transition from only the latest 10 ticks", () => {
    const ticks = digitTicks([9, 1, 2, 9, 1, 3, 9, 1, 5, 9]);
    const signal = evaluateQuickMatches("1HZ25V", ticks);
    expect(signal?.digit).toBe(1);
    expect(signal?.patternKey).toBe("9>1");
    expect(signal?.sampleSize).toBe(10);
    expect(signal?.patternMatches).toBe(3);
    expect(signal?.reason).toContain("3/3 repeated transitions");
  });

  it("requires the latest repeated transition to confirm the selected digit", () => {
    const ticks = digitTicks([9, 1, 2, 9, 4, 5, 9, 1, 3, 9]);
    expect(evaluateQuickMatches("R_75", ticks)?.digit).toBe(1);
    const faded = digitTicks([9, 1, 2, 9, 1, 3, 9, 4, 5, 9]);
    expect(evaluateQuickMatches("R_75", faded)).toBeNull();
  });

  it("does not invent a quick signal when the latest 10 ticks lack two repeated contexts", () => {
    expect(evaluateQuickMatches("R_75", digitTicks([9, 1, 2, 9, 3, 4, 9, 5, 6, 9]))).toBeNull();
    expect(evaluateQuickMatches("R_75", digitTicks([1, 2, 9, 1, 2, 3, 4, 5, 6, 9]))).toBeNull();
  });

  it("fails closed for stationary/no-shift observations", () => {
    const sameDigit = digitTicks(Array(1000).fill(7));
    expect(analyseDigits(sameDigit)).not.toBeNull();
    expect(evaluateMatches("R_100", sameDigit)).toBeNull();
  });

  it("represents undefined multiplicative lifts instead of infinity", () => {
    const analysis = analyseDigits(digitTicks(Array(1000).fill(7)));
    expect(analysis?.digitStats.find((item) => item.digit === 0)?.frequencyLift).toBeNull();
    expect(Number.isFinite(analysis?.strength)).toBe(true);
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
