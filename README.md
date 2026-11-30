# DMATCH AI

A premium, installable Deriv synthetic-market intelligence workspace.

## Experience

- Five-slide first-run introduction with a progress bar, swipe navigation, and real photography from Unsplash.
- Custom DMATCH signal monogram, favicon, PWA artwork, and native iOS home-screen icon.
- Account creation and sign-in, followed by a separate server-verified private access-key step.
- Responsive desktop/mobile workspace with light and dark appearance.

## Market coverage

The scanner is configured around 13 core Volatility instruments:

- Standard: `R_10`, `R_25`, `R_50`, `R_75`, `R_100`
- One-second: `1HZ10V`, `1HZ25V`, `1HZ50V`, `1HZ75V`, `1HZ100V`, `1HZ90V`, `1HZ150V`, `1HZ250V`

The app discovers the supported instruments from Deriv's public market feed and monitors the available members of this configured set. It loads historical ticks and subscribes to live quotes for the active watchlist.

## Scanner

- Uses the last 1,000 valid market ticks as its analysis window and the latest 100 ticks as the short-term window.
- Compares all ten last-digit frequencies and conditional transitions from the current digit to the next digit (for example, 9 → 1).
- Tracks baseline frequency, recent frequency, transition rate, short-window transition rate, sample counts and relative frequency lift.
- A signal is emitted only when the sample and recent-change thresholds qualify; the 5-second entry countdown begins after that signal.
- Signal outcome observation begins after the entry window, while historical replay is tested separately against the following out-of-sample tick.
- Model strength is a screening score, not a win probability or guarantee. No prefilled quotes, signals or performance statistics.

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

## Photography credits

Photography is sourced from Unsplash and used under the Unsplash License.

- [Glen Anthony](https://unsplash.com/@mrmcbuckets) — [smiling woman holding a smartphone](https://unsplash.com/photos/smiling-woman-while-holding-smartphone-qGebG5t7cOw)
- [Jakub Żerdzicki](https://unsplash.com/@jakubzerdzicki) — [smartphone mockup](https://unsplash.com/photos/hand-holding-a-smartphone-with-a-blank-white-screen-dAgL8RzcZgE)
- [Lorin Both](https://unsplash.com/@lorinboth) — [hand holding a smartphone](https://unsplash.com/photos/a-hand-holds-up-a-smartphone-_Q5HFTpOvDI)
- [David Cano Soriano](https://unsplash.com/@deivii) — [woman smiling with a phone](https://unsplash.com/photos/a-woman-is-smiling-and-holding-a-cell-phone-tI2hRonW0Q8)
- [Brian Kungu](https://unsplash.com/@oldceltic) — [woman holding a phone outdoors](https://unsplash.com/photos/a-smiling-woman-holds-a-smartphone-while-standing-outdoors-4EagO5AW0Is)


## Live OHLC chart and Strategy AI

- The Markets workspace uses Lightweight Charts with historical and live one-minute OHLC candles from Deriv's public market WebSocket. The chart is interactive and supports touch gestures, zooming and scrolling.
- Scanner start includes a visible 5–4–3–2–1 entry countdown. The live last quote digit is displayed separately from signal outcomes.
- The mobile workspace keeps its navigation fixed in a compact vertical side rail; the bottom navigation dock is removed. Scanner, Markets, Trade history, Strategy AI and the Digit Match Bot are separate views.
- DBot XML Studio accepts an existing Deriv Blockly XML file, applies natural-language instructions through a server-side OpenAI request, validates the resulting XML and downloads a separate modified file. It never overwrites the original.
- The Digit Match Bot uses the same qualified scanner signal, requests a fresh Deriv DIGITMATCH proposal for that exact market and digit, then buys a one-tick contract after the countdown when automatic entry is enabled.
- The execution console defaults to auto-entry off and includes a per-session trade cap, session loss stop, one-open-contract limit and no martingale. Deriv personal access tokens are used only to request a short-lived authenticated WebSocket URL and are not persisted by Dmatch.

### Strategy AI configuration

Set `OPENAI_API_KEY` in the Vercel Production environment and redeploy to enable XML modification. `OPENAI_STRATEGY_MODEL` is optional and defaults to `gpt-4.1-mini`. The endpoint requires the existing signed DMATCH workspace session and private access grant. AI-generated XML must still be opened and tested in Deriv DBot before use.


### Digit Match Bot connection

The execution panel requires a Deriv personal access token with the **trade** scope, your Deriv application ID and the account ID to trade. The app sends the token to the authenticated `/api/deriv-otp` route only to request a short-lived trading WebSocket URL; it does not save the token. Automatic entry is off by default. Test on a demo account first and verify your stake and session limits before enabling it. The Dmatch model cannot prevent losses or guarantee a profitable result.
