import { describe, expect, it } from "vitest";
import { FALLBACK_MARKETS } from "./deriv";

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
