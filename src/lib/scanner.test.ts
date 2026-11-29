import { describe, expect, it } from "vitest";
import { evaluatePattern, replayHistorical } from "./scanner";
import type { Tick } from "../types";

function makeTicks(moves: number[]): Tick[] {
  let quote = 1000;
  return [{ epoch: 1, quote }, ...moves.map((move, index) => {
    quote += move;
    return { epoch: index + 2, quote };
  })];
}

describe("evaluatePattern", () => {
  it("does not emit a setup before the 24-tick lookback is available", () => {
    expect(evaluatePattern("R_100", makeTicks(Array(22).fill(1)))).toBeNull();
  });

  it("does not emit a setup for a flat market", () => {
    expect(evaluatePattern("R_100", makeTicks(Array(23).fill(0)))).toBeNull();
  });

  it("recognises a strongly persistent upward sequence", () => {
    const result = evaluatePattern("R_100", makeTicks(Array(23).fill(1)));
    expect(result?.direction).toBe("RISE");
    expect(result?.status).toBe("OPEN");
    expect(result?.confidence).toBeGreaterThanOrEqual(68);
  });

  it("reports prior repeat evidence separately from the directional score", () => {
    const noHistory = evaluatePattern("R_100", makeTicks(Array(23).fill(1)));
    expect(noHistory?.patternMatches).toBe(0);
    expect(noHistory?.repeatWinRate).toBeNull();
    const repeated = evaluatePattern("R_100", makeTicks(Array(83).fill(1)));
    expect(repeated?.patternMatches).toBeGreaterThan(1);
    expect(repeated?.repeatWinRate).toBe(100);
  });

  it("recognises a strongly persistent downward sequence", () => {
    const result = evaluatePattern("R_100", makeTicks(Array(23).fill(-1)));
    expect(result?.direction).toBe("FALL");
    expect(result?.status).toBe("OPEN");
  });

  it("replays historical signals against the next five ticks without mixing live ticks", () => {
    const historical = makeTicks(Array(70).fill(1)).map((tick) => ({ ...tick, historical: true }));
    const replay = replayHistorical("R_100", historical);
    expect(replay.trades).toBeGreaterThan(0);
    expect(replay.wins).toBe(replay.trades);
    expect(replay.winRate).toBe(100);
  });

  it("does not treat live-only ticks as historical replay data", () => {
    expect(replayHistorical("R_100", makeTicks(Array(70).fill(1))).trades).toBe(0);
  });

  it("rejects invalid non-finite market samples", () => {
    const invalid = makeTicks(Array(23).fill(1));
    invalid[10] = { epoch: 11, quote: Number.NaN };
    expect(evaluatePattern("R_100", invalid)).toBeNull();
  });

  it("rejects an alternating sequence without directional persistence", () => {
    const moves = Array.from({ length: 23 }, (_, index) => index % 2 === 0 ? 1 : -1);
    expect(evaluatePattern("R_100", makeTicks(moves))).toBeNull();
  });

  it("rejects a weak directional majority below the alignment threshold", () => {
    const moves = Array.from({ length: 23 }, (_, index) => index < 14 ? 1 : -1);
    expect(evaluatePattern("R_100", makeTicks(moves))).toBeNull();
  });
});
