# DMATCH AI

A responsive, installable Deriv synthetic-market monitoring workspace.

## Stack

- React + TypeScript + Vite
- Deriv public WebSocket market data (`wss://api.derivws.com/trading/v1/options/ws/public`)
- Custom SVG tick sparkline and transparent baseline pattern model
- PWA manifest and service worker

## Local development

```bash
npm install
npm run dev
```

Build and preview:

```bash
npm run build
npm run preview
```

## Current scope

- Public market data only; no trading permissions or order placement.
- Historical tick preload and live tick subscriptions for synthetic indices.
- Baseline pattern score using a 24-tick directional persistence and movement-efficiency heuristic.
- Signal outcomes are observed over the next five live ticks. The sample win rate is calculated from settled observations only.
- No prefilled market quotes, signals, or performance statistics.

## Production requirements

The current sign-in screen is a client-side prototype gate and is **not secure authentication**. Before public release, implement server-side identity, password hashing, session management, rate limiting, and protected routes. Add automated tests for market-data parsing, reconnect behaviour, signal evaluation, and outcome settlement. Validate Deriv request/response shapes against the current API documentation before production use.

The scanner score is a heuristic ranking, not a calibrated probability of winning and not a promise of trading performance. Historical backtesting and forward testing are required before relying on it.

## Deploy

Import this repository into Vercel. Build command: `npm run build`. Output directory: `dist`.
