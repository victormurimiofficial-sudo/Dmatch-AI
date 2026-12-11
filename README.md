# DMATCH AI

A premium, installable Deriv synthetic-market intelligence workspace.

## Experience

- Five-slide first-run introduction with original market-analysis artwork, a progress bar and swipe navigation.
- Custom DMATCH signal monogram, favicon, PWA artwork, and native iOS home-screen icon.
- Account creation and sign-in, followed by a separate server-verified private access-key step.
- Responsive desktop/mobile workspace with light and dark appearance.

## Market coverage

The scanner is configured around 13 core Volatility instruments:

- Standard: `R_10`, `R_25`, `R_50`, `R_75`, `R_100`
- One-second: `1HZ10V`, `1HZ25V`, `1HZ50V`, `1HZ75V`, `1HZ100V`, `1HZ90V`, `1HZ150V`, `1HZ250V`

The app discovers the supported instruments from Deriv's public market feed and monitors the available members of this configured set. It loads historical ticks and subscribes to live quotes for the active watchlist.

## Scanner

- The live scanner loads up to 1,000 historical ticks and evaluates a 1,000-tick baseline against the latest 100-tick regime. Entry screening uses observed transition-rate and frequency shifts with minimum context gates.
- It looks for repeated transitions from the current digit to the same next digit, requiring at least two matching contexts, a 2/3 minimum observed hit rate, and confirmation by the latest occurrence.
- The quick rule is a small-sample screening heuristic, not a measured edge, calibrated win probability, or guarantee.
- Entry screening uses the 1,000-tick digit ranking and next-digit transition matrix, comparing the latest 100 ticks against the full baseline. It only triggers when the current live digit is a source with enough historical contexts and a material recent transition-rate increase.
- A scanner observation is distinct from an executed Deriv contract. The app records observations separately from confirmed orders and settlements.

## Account and workspace access

New accounts are stored on the current device. Passwords are stored as PBKDF2-SHA-256 derived values with individual random salts; plaintext passwords are not stored. After local password verification, `/api/device-session` issues an HTTP-only signed session. Device-created accounts do not automatically sync to another browser or device.

After sign-in, the private workspace key is checked only by the server route. The browser receives neither the key nor its digest. The server signs the resulting access grant into an HTTP-only session cookie. The repository is public, so the actual access key is deliberately not stored in source code.

`DMATCH_SESSION_SECRET` and `DMATCH_ACCESS_KEY_HASH` are required by the server session and access-key verification routes. Generate a random session secret with:

```bash
openssl rand -base64 48
```

Generate the access-key digest locally without committing the key to GitHub:

```bash
DMATCH_SESSION_SECRET="your-existing-session-secret" DMATCH_ACCESS_KEY="your-four-digit-key" node scripts/create-access-key-hash.mjs
```

Copy the printed `DMATCH_ACCESS_KEY_HASH` value into the Vercel environment settings yourself. The same `DMATCH_SESSION_SECRET` must be used for the digest and the app session. The optional `DMATCH_USERNAME` and `DMATCH_PASSWORD` variables retain support for the original owner-managed server login.

## Stack

- React + TypeScript + Vite
- Deriv public WebSocket: `wss://api.derivws.com/trading/v1/options/ws/public`
- Vercel serverless authentication endpoints
- PWA manifest and service worker

## Local development

```bash
npm install
npm run dev
```

To exercise serverless routes locally, use `npx vercel dev` with the environment variables in `.env.example`.

```bash
npm run build
npm test
npm run preview
```

## Live OHLC chart and Strategy AI

- The Markets workspace uses Lightweight Charts with historical and live one-minute OHLC candles from Deriv's public market WebSocket. The chart is interactive and supports touch gestures, zooming and scrolling.
- Scanner start reads the live tick stream immediately; there is no entry countdown.
- The mobile workspace keeps its navigation fixed in a compact vertical side rail; the bottom navigation dock is removed. Scanner, Markets, Trade history, Strategy AI and the Digit Match Bot are separate views.
- DBot XML Studio accepts an existing Deriv Blockly XML file, applies natural-language instructions through a server-side OpenAI request, validates the resulting XML and downloads a separate modified file. It never overwrites the original.
- The adaptive transition model uses Bayesian-smoothed next-digit estimates and displays a chronological walk-forward hit rate beside an unconditional-frequency baseline. These are historical diagnostics, not guaranteed forecasts or calibrated win probabilities.
- The Digit Match Bot requests a fresh Deriv DIGITMATCH proposal for the qualified market and digit, then buys a one-tick contract immediately after proposal validation when automatic entry is enabled; no countdown is used.
- The execution console defaults to auto-entry off and includes a per-session trade cap, session loss stop, one-open-contract limit and no martingale. Deriv personal access tokens are used only to request a short-lived authenticated WebSocket URL and are not persisted by Dmatch.

### Strategy AI configuration

Set `OPENAI_API_KEY` in the Vercel Production environment and redeploy to enable XML modification. `OPENAI_STRATEGY_MODEL` is optional and defaults to `gpt-4.1-mini`. The endpoint requires the existing signed DMATCH workspace session and private access grant. AI-generated XML must still be opened and tested in Deriv DBot before use.


### Digit Match Bot connection

The execution panel requires a Deriv personal access token with the **read** and **trade** scopes, your Deriv application ID and the account ID to trade. The app sends the token to the authenticated `/api/deriv-otp` route only to request a short-lived trading WebSocket URL; it does not save the token. Automatic entry is off by default. Test on a demo account first and verify your stake and session limits before enabling it. The Dmatch model cannot prevent losses or guarantee a profitable result.
