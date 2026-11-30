import { describe, expect, it } from "vitest";
import { evaluateMatches, replayHistorical } from "./scanner";
import type { Tick } from "../types";

function digitTicks(digits: number[], historical = false): Tick[] {
  return digits.map((digit, index) => ({
    epoch: index + 1,
    quote: 1000 + index / 100,
    digit,
    historical
  }));
}

describe("evaluateMatches", () => {
  it("waits for a useful tick sample", () => {
    expect(evaluateMatches("R_100", digitTicks(Array(79).fill(7)))).toBeNull();
  });

  it("selects the most frequent next digit after the current digit", () => {
    const digits = Array.from({ length: 100 }, (_, i) => i % 2 === 0 ? 7 : 3);
    digits.push(7);
    const signal = evaluateMatches("R_100", digitTicks(digits));
    expect(signal?.direction).toBe("MATCHES");
    expect(signal?.digit).toBe(3);
    expect(signal?.confidence).toBe(100);
    expect(signal?.status).toBe("OPEN");
  });

  it("requires at least twelve matching historical transitions", () => {
    const digits = Array.from({ length: 80 }, (_, i) => i < 22 ? (i % 2 === 0 ? 7 : 3) : 0);
    digits[79] = 7;
    expect(evaluateMatches("R_100", digitTicks(digits))).toBeNull();
  });

  it("settles replay observations against the next tick only", () => {
    const digits = Array.from({ length: 160 }, (_, i) => i % 2 === 0 ? 7 : 3);
    const replay = replayHistorical("R_100", digitTicks(digits, true));
    expect(replay.trades).toBeGreaterThan(0);
    expect(replay.wins).toBe(replay.trades);
    expect(replay.winRate).toBe(100);
  });

  it("does not mix live ticks into historical replay", () => {
    const digits = Array.from({ length: 160 }, (_, i) => i % 2 === 0 ? 7 : 3);
    expect(replayHistorical("R_100", digitTicks(digits, false)).trades).toBe(0);
  });

  it("ignores ticks without a valid last digit", () => {
    const ticks = digitTicks(Array.from({ length: 120 }, (_, i) => i % 2 === 0 ? 7 : 3));
    ticks[50].digit = undefined;
    expect(evaluateMatches("R_100", ticks)).not.toBeNull();
  });
});
