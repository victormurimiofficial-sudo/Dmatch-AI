# DMATCH AI

A responsive, installable Deriv synthetic-market monitoring workspace.

## Stack

The sign-in hero uses a real workspace photograph by [Zoshua Colah on Unsplash](https://unsplash.com/photos/a-dark-office-space-with-computer-and-desk-teRVpNnlR_c), used under the Unsplash License.

- React + TypeScript + Vite
- Deriv public WebSocket market data (`wss://api.derivws.com/trading/v1/options/ws/public`)
- Custom SVG tick sparkline and transparent baseline pattern model
- PWA manifest and service worker

## Local development

```bash
npm install
npm run dev
```

`npm run dev` starts the Vite frontend. To exercise the Vercel API routes and secure login locally, link the project with the Vercel CLI, add the three environment variables from `.env.example`, then run `npx vercel dev`.

Build, type-check the browser and server code, test, and preview:

```bash
npm run build
npm test
npm run preview
```

## Current scope

- Public market data only; no trading permissions or order placement.
- Historical tick preload and live tick subscriptions for synthetic indices.
- Baseline pattern score using a 24-tick directional persistence and movement-efficiency heuristic, with a separate comparison against non-overlapping prior six-move signatures when enough earlier data exists.
- Live signal outcomes are observed over the next five live ticks; a per-market cooldown prevents duplicate bursts. The live sample win rate is calculated from settled observations only and is persisted locally.
- Historical replay is calculated separately from the preloaded historical tick window. Each decision uses only the preceding 24 ticks and is scored against the next five ticks; historical replay is never mixed into the live win-rate metric.
- No prefilled market quotes, signals, or performance statistics.

## Secure workspace login

The login is backed by Vercel serverless API routes and an HTTP-only, SameSite=Strict signed session cookie with the Secure flag on HTTPS. Configure these environment variables in Vercel Project Settings → Environment Variables for every deployment environment:

- `DMATCH_USERNAME` — the private workspace username.
- `DMATCH_PASSWORD` — a long, unique password. Keep it in Vercel only; never commit it.
- `DMATCH_SESSION_SECRET` — a cryptographically random secret of at least 32 characters. Generate one with `openssl rand -base64 48`; keep it private and rotate it if exposed.

Redeploy after adding or changing environment variables. Without these values, the login intentionally stays closed. The API includes a per-instance failed-login throttle; add Vercel Firewall / edge rate limiting for stronger distributed protection. The current single-workspace account is not a multi-user identity system.

Add automated tests for authentication, market-data parsing, reconnect behaviour, signal evaluation, and outcome settlement. Validate Deriv request/response shapes against the current API documentation before production use.

The scanner score is a heuristic ranking, not a calibrated probability of winning and not a promise of trading performance. Historical backtesting and forward testing are required before relying on it.

## Deploy

Import this repository into Vercel. Build command: `npm run build`. Output directory: `dist`.
