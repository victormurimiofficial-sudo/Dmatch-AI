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
  const confidence = Math.round(Math.min(89, Math.max(0, (persistence * 0.65 + efficiency * 0.35) * 100)));
  if (confidence < 68 || aligned < 15) return null;
  return { id: `${symbol}-${recent[recent.length - 1].epoch}-${recent[recent.length - 1].quote}`, symbol, direction, reference: recent[recent.length - 1].quote, createdAt: Date.now(), confidence, reason: `${aligned}/23 ticks aligned · ${(efficiency * 100).toFixed(0)}% directional efficiency`, status: "OPEN" };
}
