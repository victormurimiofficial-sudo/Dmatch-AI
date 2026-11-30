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
  { symbol: "1HZ150V", display_name: "Volatility 150 (1s) Index", market: "synthetic_index", submarket: "random_index" },
  { symbol: "1HZ90V", display_name: "Volatility 90 (1s) Index", market: "synthetic_index", submarket: "random_index" },
  { symbol: "1HZ250V", display_name: "Volatility 250 (1s) Index", market: "synthetic_index", submarket: "random_index" },
];

type Listener = { onState: (s: ConnectionState) => void; onTick: (symbol: string, tick: Tick) => void; onMarkets: (m: Market[]) => void };
export class DerivFeed {
  private ws: WebSocket | null = null;
  private listeners: Listener;
  private subscriptions = new Set<string>();
  private desiredSubscriptions = new Set<string>();
  private retryTimer: number | undefined;
  private stopped = false;
  private retry = 0;
  private discovered = false;
  private pipSizes = new Map<string, number>();
  private digitFor(symbol: string, quote: number, precision?: number): number | undefined {
    // The current Deriv WebSocket returns pip_size as the number of decimal
    // places to display (not a price increment such as 0.01).
    const placesValue = Number.isFinite(precision) ? precision : this.pipSizes.get(symbol);
    if (placesValue !== undefined && Number.isFinite(placesValue)) {
      const places = Math.max(0, Math.min(10, Math.round(placesValue)));
      const fixed = Math.abs(quote).toFixed(places);
      const decimals = fixed.split(".")[1] ?? "";
      return decimals.length ? Number(decimals.at(-1)) : Number(fixed.at(-1));
    }
    const part = String(Math.abs(quote)).split(".")[1] ?? "";
    return part ? Number(part.slice(-1)) : undefined;
  }
  constructor(listeners: Listener) { this.listeners = listeners; }
  connect() {
    this.stopped = false;
    this.listeners.onState("connecting");
    try {
      this.ws = new WebSocket(PUBLIC_WS);
      this.ws.onopen = () => { this.retry = 0; this.listeners.onState("connected"); this.requestMarkets(); this.applySubscriptions(); };
      this.ws.onmessage = (event) => { try { this.handleMessage(JSON.parse(String(event.data)) as Record<string, unknown>); } catch { this.listeners.onState("error"); } };
      this.ws.onerror = () => this.listeners.onState("error");
      this.ws.onclose = () => { this.subscriptions.clear(); this.listeners.onState("disconnected"); this.scheduleReconnect(); };
    } catch { this.listeners.onState("error"); this.scheduleReconnect(); }
  }
  private requestMarkets() {
    this.send({ active_symbols: "brief" });
    // The public feed can be used without an account. Known symbols remain selectable
    // if symbol discovery is temporarily unavailable.
    window.setTimeout(() => { if (!this.stopped && !this.discovered) this.listeners.onMarkets(FALLBACK_MARKETS); }, 1800);
  }
  private handleMessage(data: Record<string, unknown>) {
    const msg = data.msg_type;
    if (msg === "active_symbols" && Array.isArray(data.active_symbols)) {
      // The current API names these fields underlying_symbol and
      // underlying_symbol_name; accept the legacy names too.
      const discovered = new Map<string, Record<string, unknown>>();
      for (const item of data.active_symbols as Record<string, unknown>[]) {
        const symbol = String(item.underlying_symbol ?? item.symbol ?? "");
        if (symbol) discovered.set(symbol, item);
      }
      const found = FALLBACK_MARKETS.flatMap((fallback) => {
        const item = discovered.get(fallback.symbol);
        // active_symbols.pip_size is a price increment, while tick.pip_size
        // is the decimal-place count. Only use the latter for last-digit parsing.
        return item ? [{
          symbol: fallback.symbol,
          display_name: String(item.underlying_symbol_name ?? item.display_name ?? fallback.display_name),
          market: String(item.market ?? fallback.market),
          submarket: String(item.submarket ?? fallback.submarket)
        }] : [];
      });
      if (found.length) { this.discovered = true; this.listeners.onMarkets(found); }
    }
    if (msg === "history" && data.history && typeof data.history === "object") {
      const history = data.history as Record<string, unknown>;
      const times = Array.isArray(history.times) ? history.times : [];
      const prices = Array.isArray(history.prices) ? history.prices : [];
      const symbol = String(data.echo_req && typeof data.echo_req === "object" ? (data.echo_req as Record<string, unknown>).ticks_history ?? "" : "");
      times.forEach((epoch, i) => {
        const quote = Number(prices[i]);
        const timestamp = Number(epoch);
        const precision = Number(data.pip_size ?? history.pip_size ?? this.pipSizes.get(symbol));
        if (!symbol || !Number.isFinite(quote) || !Number.isFinite(timestamp)) return;
        const pipSize = Number.isFinite(precision) ? precision : undefined;
        this.listeners.onTick(symbol, { epoch: timestamp, quote, digit: this.digitFor(symbol, quote, pipSize), pipSize, historical: true });
      });
    }
    if (msg === "tick" && data.tick && typeof data.tick === "object") {
      const tick = data.tick as Record<string, unknown>;
      const symbol = String(tick.symbol ?? ""); const quote = Number(tick.quote);
      const precision = Number(tick.pip_size ?? this.pipSizes.get(symbol));
      this.listeners.onTick(symbol, { epoch: Number(tick.epoch), quote, digit: this.digitFor(symbol, quote, Number.isFinite(precision) ? precision : undefined), pipSize: Number.isFinite(precision) ? precision : undefined });
    }
  }
  subscribe(symbol: string) { if (this.subscriptions.has(symbol)) return; this.subscriptions.add(symbol); this.send({ ticks_history: symbol, count: 1001, end: "latest", style: "ticks" }); this.send({ ticks: symbol, subscribe: 1 }); }
  setSubscriptions(symbols: string[]) {
    this.desiredSubscriptions = new Set([...new Set(symbols)].filter(Boolean));
    if (this.ws?.readyState === WebSocket.OPEN) this.applySubscriptions();
  }
  private applySubscriptions() {
    const desired = [...this.desiredSubscriptions];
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
  resume() {
    if (this.stopped || (this.ws && this.ws.readyState !== WebSocket.CLOSED)) return;
    if (this.retryTimer) window.clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
    this.ws = null;
    this.subscriptions.clear();
    this.connect();
  }
  disconnect() { this.stopped = true; if (this.retryTimer) window.clearTimeout(this.retryTimer); this.ws?.close(); this.ws = null; }
}
export { FALLBACK_MARKETS };
