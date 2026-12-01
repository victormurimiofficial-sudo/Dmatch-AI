import { describe, expect, it } from "vitest";
import { DerivFeed, FALLBACK_MARKETS, lastDisplayedDigit } from "./deriv";

describe("Deriv last-digit precision", () => {
  it("extracts the final displayed decimal place, retaining trailing zeroes", () => {
    expect(lastDisplayedDigit(123.4, 2)).toBe(0);
    expect(lastDisplayedDigit(123.4, 3)).toBe(0);
    expect(lastDisplayedDigit(123.46, 2)).toBe(6);
    expect(lastDisplayedDigit(123, 0)).toBe(3);
    expect(lastDisplayedDigit(-12.39, 2)).toBe(9);
  });

  it("fails closed when quote precision is unavailable or malformed", () => {
    expect(lastDisplayedDigit(123.456, undefined)).toBeUndefined();
    expect(lastDisplayedDigit(123.456, 1.5)).toBeUndefined();
    expect(lastDisplayedDigit(123.456, -1)).toBeUndefined();
    expect(lastDisplayedDigit(123.456, 11)).toBeUndefined();
    expect(lastDisplayedDigit(Number.NaN, 2)).toBeUndefined();
  });

  it("uses tick and history precision from the matching Deriv payload", () => {
    const seen: Array<{ symbol: string; tick: { digit?: number; pipSize?: number; historical?: boolean } }> = [];
    const feed = new DerivFeed({ onState: () => {}, onMarkets: () => {}, onTick: (symbol, tick) => seen.push({ symbol, tick }) });
    const internal = feed as unknown as { handleMessage(data: Record<string, unknown>): void };
    internal.handleMessage({ msg_type: "tick", tick: { symbol: "R_100", epoch: 1, quote: 123.4, pip_size: 2 } });
    internal.handleMessage({ msg_type: "tick", tick: { symbol: "R_100", epoch: 2, quote: 123.4 } });
    internal.handleMessage({ msg_type: "history", echo_req: { ticks_history: "R_25" }, history: { times: [3], prices: [123.456], pip_size: 3 } });
    expect(seen.map((item) => item.symbol)).toEqual(["R_100", "R_100", "R_25"]);
    expect(seen.map((item) => item.tick.digit)).toEqual([0, 0, 6]);
    expect(seen[0].tick.pipSize).toBe(2);
    expect(seen[2].tick.historical).toBe(true);
  });
});

describe("DMATCH Volatility universe", () => {
  it("contains exactly 13 unique core Volatility instruments", () => {
    expect(FALLBACK_MARKETS).toHaveLength(13);
    expect(new Set(FALLBACK_MARKETS.map((market) => market.symbol)).size).toBe(13);
    expect(FALLBACK_MARKETS.every((market) => market.display_name.startsWith("Volatility"))).toBe(true);
  });

  it("includes the five standard and eight one-second indices", () => {
    expect(FALLBACK_MARKETS.filter((market) => market.symbol.startsWith("R_"))).toHaveLength(5);
    expect(FALLBACK_MARKETS.filter((market) => market.symbol.startsWith("1HZ"))).toHaveLength(8);
    expect(FALLBACK_MARKETS.map((market) => market.symbol)).toContain("1HZ90V");
    expect(FALLBACK_MARKETS.map((market) => market.symbol)).toContain("1HZ250V");
  });
});
