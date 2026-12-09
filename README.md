# SpotTrader

A paper-trading simulator for the **Iberian day-ahead electricity market**. Each day you read the signals, place limit orders for tomorrow's hours, close the gate and see how the real OMIE auction settled.

Built as a portfolio piece (TanStack Start, TypeScript, React, Tailwind, zustand, recharts). Built with [Lovable](https://lovable.dev) and kept in sync with this repository.

## What is real and what is simulated

| Part | Source |
| --- | --- |
| Day-ahead prices, Portugal and Spain | **Real**: OMIE results, 96 quarter-hours per day since Oct 2025, averaged to 24 hours |
| Wind and solar forecast / actual | **Real** (ENTSO-E) when the data is available for the whole session window, otherwise simulated and labelled as such |
| Temperature | Simulated |
| Calendar (weekday, weekend) | Real, from the delivery date |
| Merit-order chart in the settlement | Illustrative: simplified plant stack, labelled "illustrative" |
| Grid frequency ticker | Decorative, labelled "sim" |

Each session replays a random stretch of consecutive real days.

## Game rules

- **Auction:** uniform price per hour. A **limit** order fills if the settled price is at or below your limit (buy) or at or above it (sell). A **market** order always fills at the settled price, so it carries the full price risk; limit orders trade fill probability against edge.
- **Reference and P&L:** your limit is built from yesterday's price for the same hour (the reference) plus an offset. A buy earns (reference − settled) × volume, a sell earns (settled − reference) × volume: buying below yesterday's price or selling above it is a gain. The reference is a simple stand-in for a forward price.
- **Risk:** €150 of margin is reserved per open MWh, so the open volume cannot exceed balance / 150, with at most 100 MWh per order. A losing order can lose at most its margin (stop-out), so the balance cannot go negative.
- **Fill meter:** shows how often a limit like yours would have cleared, counting real day-over-day moves of the same hour seen so far.

## Data pipeline

A GitHub Action (`.github/workflows/omie-data.yml`) runs every day after OMIE publishes tomorrow's results:

1. `scripts/fetch-omie.mjs` downloads the OMIE price files and writes `public/data/omie/*.json` (raw files go to `data/raw/`).
2. `scripts/fetch-entsoe.mjs` downloads wind, solar and load (forecast and actual) from the ENTSO-E Transparency Platform into `public/data/entsoe/*.json`. It needs a repository secret named `ENTSOE_TOKEN`; without it this step is skipped.
3. The bot commits the new files. The app reads them at runtime from `raw.githubusercontent.com`, falling back to the copy bundled in the build.

Backfill: run the workflow manually with `days` = 60.

## Run locally

```sh
bun install   # or npm install
bun run dev
```

Fetch fresh data (Node 20, no dependencies):

```sh
node scripts/fetch-omie.mjs --days 7
ENTSOE_TOKEN=... node scripts/fetch-entsoe.mjs --days 7
```

## Tests

`bun test` runs 25 checks: OMIE and ENTSO-E parsers (incl. 23/25-hour days), fill rules for limit and market orders, P&L sign, stop-out and margin, the session review, and a guard on the committed market data. They also run on every push (GitHub Actions).

## Limitations

- Prices are hourly averages of the 15-minute market, not the quarter-hours themselves.
- Hours follow the OMIE clock (CET/CEST).
- No order book, no intraday or balancing markets, and no market impact: it is a game, not a trading backtest.
- The reference (yesterday's price) is a naive benchmark. A real desk would unwind a day-ahead position in intraday, balancing or forward markets.
- Where ENTSO-E has gaps (for example the Spanish forecasts of 6-12 Nov 2026), a session falls back to simulated wind and solar and says so on screen.
- The merit-order chart is illustrative: the plant stack is simplified and the cleared price shown is the real OMIE price.
- Temperature is still simulated.
