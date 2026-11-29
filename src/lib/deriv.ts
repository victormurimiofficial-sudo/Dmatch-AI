import type { ConnectionState, Market, Tick } from "../types";

const PUBLIC_WS = "wss://api.derivws.com/trading/v1/options/ws/public";
const FALLBACK_MARKETS: Market[] = [
  { symbol: "R_10", display_name: "Volatility 10 Index", market: "synthetic_index", submarket: "random_index" },
  { symbol: "R_25", display_name: "Volatility 25 Index", market: "synthetic_index", submarket: "random_index" },
  { symbol: "R_50", display_name: "Volatility 50 Index", market: "synthetic_index", submarket: "random_index" },
  { symbol: "R_75", display_name: "Volatility 75 Index", market: "synthetic_index", submarket: "random_index" },
  { symbol: "R_100", display_name: "Volatility 100 Index", market: "synthetic_index", submarket: "random_index" },
  { symbol: "1HZ10V", display_name: "Volatility 10 (1s) Index", market: "synthetic_index", submarket: "random_index" },
  { symbol: "1HZ25V", display_name: "Volatility 25 (1s) Index", market: "synthetic_index", submarket: "random_index" },
  { symbol: "1HZ50V", display_name: "Volatility 50 (1s) Index", market: "synthetic_index", submarket: "random_index" },
  { symbol: "1HZ75V", display_name: "Volatility 75 (1s) Index", market: "synthetic_index", submarket: "random_index" },
  { symbol: "1HZ100V", display_name: "Volatility 100 (1s) Index", market: "synthetic_index", submarket: "random_index" },
  { symbol: "BOOM1000", display_name: "Boom 1000 Index", market: "synthetic_index", submarket: "crash_index" },
  { symbol: "CRASH1000", display_name: "Crash 1000 Index", market: "synthetic_index", submarket: "crash_index" },
  { symbol: "BOOM500", display_name: "Boom 500 Index", market: "synthetic_index", submarket: "crash_index" },
  { symbol: "CRASH500", display_name: "Crash 500 Index", market: "synthetic_index", submarket: "crash_index" },
  { symbol: "STEP", display_name: "Step Index", market: "synthetic_index", submarket: "step_index" },
];

type Listener = { onState: (s: ConnectionState) => void; onTick: (symbol: string, tick: Tick) => void; onMarkets: (m: Market[]) => void };
export class DerivFeed {
  private ws: WebSocket | null = null;
  private listeners: Listener;
  private subscriptions = new Set<string>();
  private retryTimer: number | undefined;
  private stopped = false;
  private retry = 0;
  private discovered = false;
  constructor(listeners: Listener) { this.listeners = listeners; }
  connect() {
    this.stopped = false;
    this.listeners.onState("connecting");
    try {
      this.ws = new WebSocket(PUBLIC_WS);
      this.ws.onopen = () => { this.retry = 0; this.listeners.onState("connected"); this.requestMarkets(); };
      this.ws.onmessage = (event) => { try { this.handleMessage(JSON.parse(String(event.data)) as Record<string, unknown>); } catch { this.listeners.onState("error"); } };
      this.ws.onerror = () => this.listeners.onState("error");
      this.ws.onclose = () => { this.subscriptions.clear(); this.listeners.onState("disconnected"); this.scheduleReconnect(); };
    } catch { this.listeners.onState("error"); this.scheduleReconnect(); }
  }
  private requestMarkets() {
    this.send({ active_symbols: "brief", product_type: "basic" });
    // The public feed can be used without an account. Known symbols remain selectable
    // if symbol discovery is temporarily unavailable.
    window.setTimeout(() => { if (!this.stopped && !this.discovered) this.listeners.onMarkets(FALLBACK_MARKETS); }, 1800);
  }
  private handleMessage(data: Record<string, unknown>) {
    const msg = data.msg_type;
    if (msg === "active_symbols" && Array.isArray(data.active_symbols)) {
      const found = (data.active_symbols as Record<string, unknown>[])
        .filter((x) => String(x.market ?? "").toLowerCase().includes("synthetic") || String(x.submarket ?? "").toLowerCase().includes("random"))
        .map((x) => ({ symbol: String(x.symbol), display_name: String(x.display_name ?? x.symbol), market: String(x.market ?? ""), submarket: String(x.submarket ?? "") }));
      if (found.length) { this.discovered = true; this.listeners.onMarkets(found); }
    }
    if (msg === "history" && data.history && typeof data.history === "object") {
      const history = data.history as Record<string, unknown>;
      const times = Array.isArray(history.times) ? history.times : [];
      const prices = Array.isArray(history.prices) ? history.prices : [];
      const symbol = String(data.echo_req && typeof data.echo_req === "object" ? (data.echo_req as Record<string, unknown>).ticks_history ?? "" : "");
      times.forEach((epoch, i) => { const quote = Number(prices[i]); if (symbol && Number.isFinite(quote)) this.listeners.onTick(symbol, { epoch: Number(epoch), quote, historical: true }); });
    }
    if (msg === "tick" && data.tick && typeof data.tick === "object") {
      const tick = data.tick as Record<string, unknown>;
      this.listeners.onTick(String(tick.symbol ?? ""), { epoch: Number(tick.epoch), quote: Number(tick.quote) });
    }
  }
  subscribe(symbol: string) { if (this.subscriptions.has(symbol)) return; this.subscriptions.add(symbol); this.send({ ticks_history: symbol, count: 100, end: "latest", style: "ticks" }); this.send({ ticks: symbol, subscribe: 1 }); }
  setSubscriptions(symbols: string[]) {
    const desired = [...new Set(symbols)].filter(Boolean);
    if (desired.length === this.subscriptions.size && desired.every((symbol) => this.subscriptions.has(symbol))) return;
    if (this.subscriptions.size) this.send({ forget_all: "ticks" });
    this.subscriptions.clear();
    desired.forEach((symbol) => this.subscribe(symbol));
  }
  private send(payload: object) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(payload)); }
  private scheduleReconnect() {
    if (this.stopped || this.retryTimer) return;
    const delay = Math.min(15000, 1000 * 2 ** this.retry++);
    this.retryTimer = window.setTimeout(() => { this.retryTimer = undefined; this.connect(); }, delay);
  }
  disconnect() { this.stopped = true; if (this.retryTimer) window.clearTimeout(this.retryTimer); this.ws?.close(); this.ws = null; }
}
export { FALLBACK_MARKETS };
