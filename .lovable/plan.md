
## SpotTrader — build plan

Portfolio-grade energy day-ahead paper trading simulator. Phase 1 = full core loop in-memory (no backend). Persistence via Lovable Cloud comes as an optional phase 2 after the loop feels right.

### Scope (this build)
Landing → Setup → Trading → Day Settlement → Session Summary. All state in a Zustand store keyed by session id. No auth. Portugal only; Spain/UK disabled chips. No real OMIE data.

### Design system (src/styles.css)
- Near-black bg `oklch(0.14 0.01 260)` with subtle blueprint grid via layered `background-image` (two thin linear-gradients on the body).
- Fonts loaded via `<link>` in `__root.tsx` head: JetBrains Mono (numerics), Space Grotesk (headings), IBM Plex Sans (body). Register `--font-mono`, `--font-display`, `--font-sans` in `@theme`.
- Semantic tokens: `--accent-amber` #FF8A3D, `--accent-teal` #4FD8C9, `--pnl-pos` (amber-tinted green), `--pnl-neg` red. Map into `@theme inline` so `bg-accent-amber`, `text-accent-teal` etc. work.
- Sharp corners (`--radius: 0`), 1px `--border` at low-alpha white. No shadows anywhere — use borders + subtle inner glow on primary CTA only.
- Custom `.tabular` utility for monospace tabular-nums.

### Synthetic price generator (`src/lib/market.ts`)
- Seeded PRNG (mulberry32) keyed by `hash(sessionId + dayNumber)`.
- For each hour 0–23 compute base = weekday/weekend shape (two gaussian peaks 8–10 & 19–21, midday solar dip, overnight trough, ~55 EUR mean).
- Draw `windActualPct`, `solarActualPct` (0–100), temperature; renewables push price down (solar strong midday, wind flat across day). Low renewables + peak hour → spike; very high renewables at low-demand hour → occasional negative price.
- Forecast shown pre-gate = actual + gaussian noise (σ≈8pp), clamped 0–100. Both stored on the day record.
- `settledPrice[h]` = base_shape[h] − k_solar·solar·solar_weight[h] − k_wind·wind + noise.
- Reference price for day D hour h = settled price of day D-1 hour h. Day 1 uses a synthetic prior-day series generated with day 0 seed.

### State (`src/store/session.ts`, Zustand)
```
Session { id, nickname, market, startingCapital, balance, sessionLength, currentDay, status: 'trading'|'finished', days: Day[], positions: Position[] }
Day { dayNumber, forecast: {wind,solar,temp,isWeekend}, actual?: {wind,solar}, prices?: number[24], referencePrices: number[24] }
Position { id, dayNumber, hour, volumeMwh, side, limitPrice, referencePrice, status: 'open'|'filled'|'unfilled', pnl? }
```
Actions: `startSession`, `submitOrder`, `cancelOrder`, `closeGate` (generates actuals + settled prices, evaluates fills, updates balance, advances day or finishes).

### Routes
- `/` landing: hero copy, "Start Session" CTA, mini preview card (tiny sparkline SVG of a sample day + one sample filled order row) — pure decoration.
- `/setup`: nickname input, market chips (Portugal active, Spain/UK disabled), capital 5k/10k/25k, length 3/7/14, back link, "Begin trading" → creates session, routes to `/trade`.
- `/trade`: guarded — if no active session, redirect `/setup`. Layout:
  - Header row: nickname · balance · total P&L · Day X/Y · Grid Hz readout (ambient drifting 50.000 ± ~0.02, `setInterval` 500ms) · Exit (confirm dialog).
  - Left: 48-hour settled price chart (recharts LineChart, monospace ticks, teal line). If day 1, only synthetic prior day is shown.
  - Right: Signals panel — wind%, solar%, temp, weekend flag, big.
  - Order ticket: hour slider 0–23, volume 1–100 MWh, buy/sell segmented, aggressiveness slider −30 … +30 EUR (buy: lower = more conservative / less likely to fill but better price; sell: mirrored). Show computed limit price, reference price, and 1-line copy explaining the fill tradeoff based on current side.
  - Open positions list for current day with cancel button per row.
  - "Close gate & advance" primary CTA (amber).
- `/settlement`: shown after closeGate for the just-settled day. Day P&L, running balance, forecast vs actual wind/solar diff, simple merit-order SVG (5 stacked blocks: solar, wind, nuclear/hydro base, gas, peaker; width scaled to capacity, price step up; a vertical demand line crossing at cleared price), per-position result table with fill status. Buttons: "Continue" (next day) or "See session summary" if last day.
- `/summary`: balance line chart across days, filled/submitted, fill rate %, win rate %, best/worst trade, "Start new session" → clears store, routes `/setup`.

### Merit order illustration
Static stack of blocks with fixed marginal costs (solar 0, wind 5, hydro 20, gas 70, peaker 180). Capacity of solar/wind scaled by that day's actual %. Demand = deterministic per hour from shape. Cleared price = cost of last stack the demand line crosses. Purely explanatory — settled price already computed; we annotate roughly matching cleared block.

### Files to create
```
src/lib/market.ts              seeded PRNG, day generator, fill evaluator
src/store/session.ts           zustand store, install `zustand`
src/components/GridHz.tsx      drifting header readout
src/components/PriceChart.tsx  recharts wrapper
src/components/MeritOrder.tsx  SVG stack
src/components/OrderTicket.tsx
src/components/PositionsList.tsx
src/routes/index.tsx           rewrite placeholder to landing
src/routes/setup.tsx
src/routes/trade.tsx
src/routes/settlement.tsx
src/routes/summary.tsx
src/routes/sitemap[.]xml.ts
public/robots.txt
```
Update `src/styles.css` (design tokens + grid bg + fonts) and `src/routes/__root.tsx` (font links + head meta per route done at leaf level with unique titles/descriptions).

### Out of scope this phase
Supabase persistence, real OMIE feed, Spain/UK markets, auth, leaderboards. Store design already matches the future schema so migrating is a lift-and-shift.

### Verification
After build, Playwright a full run: setup → submit 3 orders (one aggressive buy, one conservative sell, one out-of-money) → close gate → confirm one unfilled, others show pnl → advance to summary. Screenshot each screen.
