import { createFileRoute, Link } from "@tanstack/react-router";
import { GridHz } from "@/components/GridHz";
import { LogoMark } from "@/components/LogoMark";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SpotTrader — day-ahead energy paper trading" },
      {
        name: "description",
        content:
          "Bid into the Iberian day-ahead electricity auction using real OMIE prices. Read the renewables forecast, place limit orders, and see how the market clears.",
      },
      { property: "og:title", content: "SpotTrader — day-ahead energy paper trading" },
      {
        property: "og:description",
        content:
          "A dark-terminal paper-trading sim for the day-ahead power market. Fill-or-no-fill limit orders, real OMIE day-ahead prices, merit-order settlement.",
      },
    ],
  }),
  component: Landing,
});

// Sparkline generated deterministically for the preview panel
const SAMPLE = [42, 40, 38, 36, 35, 34, 36, 44, 68, 82, 78, 62, 48, 44, 46, 52, 60, 74, 92, 118, 112, 88, 66, 52];

function Sparkline() {
  const min = Math.min(...SAMPLE);
  const max = Math.max(...SAMPLE);
  const w = 320;
  const h = 80;
  const pts = SAMPLE.map((v, i) => {
    const x = (i / (SAMPLE.length - 1)) * w;
    const y = h - ((v - min) / (max - min)) * h;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-20 w-full">
      <polyline points={pts} fill="none" stroke="var(--color-teal)" strokeWidth={1.5} />
      <circle cx={((19 / 23) * w).toFixed(1)} cy={(h - ((118 - min) / (max - min)) * h).toFixed(1)} r={3} fill="var(--color-amber)" />
    </svg>
  );
}

function Landing() {
  return (
    <div className="min-h-screen">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <LogoMark />
            <span className="font-display text-lg font-semibold tracking-wide">SpotTrader</span>
            <span className="hidden text-[10px] uppercase tracking-widest text-muted-foreground sm:inline">
              · day-ahead / paper
            </span>
          </div>
          <GridHz />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-16">
        <div className="grid gap-12 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <div>
            <div className="mb-4 inline-flex items-center gap-2 border border-border px-2 py-1 text-[10px] uppercase tracking-widest text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-amber" />
              Iberian market · real OMIE prices · portfolio piece
            </div>
            <h1 className="font-display text-5xl leading-tight sm:text-6xl">
              Trade tomorrow's <span className="text-amber">power</span>,{" "}
              <span className="text-teal">today</span>.
            </h1>
            <p className="mt-6 max-w-lg text-base text-muted-foreground">
              SpotTrader is a paper-trading simulator for the day-ahead electricity auction. Read the
              wind and solar forecast, price your bid, and see whether the market clears in your
              favour — or leaves you unfilled. Same mechanics as real Iberian day-ahead.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/setup"
                className="border border-amber bg-amber px-6 py-3 font-display text-sm uppercase tracking-widest text-amber-foreground transition-colors hover:bg-amber/80"
              >
                Start session →
              </Link>
              <a
                href="#how"
                className="border border-border-strong px-6 py-3 font-display text-sm uppercase tracking-widest text-muted-foreground hover:bg-surface-2 hover:text-foreground"
              >
                How it works
              </a>
            </div>

            <div className="mt-10 grid grid-cols-3 gap-px bg-border">
              {[
                { k: "Auction", v: "uniform-price" },
                { k: "Signals", v: "wind · solar · temp" },
                { k: "Fill logic", v: "limit-order" },
              ].map((s) => (
                <div key={s.k} className="bg-surface p-3">
                  <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
                    {s.k}
                  </div>
                  <div className="mt-1 text-sm text-foreground">{s.v}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Preview panel */}
          <div className="panel p-4">
            <div className="mb-2 flex items-center justify-between text-[10px] uppercase tracking-widest text-muted-foreground">
              <span>PT · 15-Nov · day 3 / 7</span>
              <span className="text-teal">● settled</span>
            </div>
            <Sparkline />
            <div className="mt-4 border-t border-border pt-3">
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
                Filled position
              </div>
              <div className="mt-1 grid grid-cols-[60px_60px_1fr_1fr] items-baseline gap-2 text-sm">
                <span className="tabular">19:00</span>
                <span className="text-xs uppercase tracking-widest text-amber">BUY</span>
                <span className="tabular text-right text-muted-foreground">
                  limit €72.00
                </span>
                <span className="tabular text-right text-pnl-pos">+€920.00</span>
              </div>
              <div className="mt-1 grid grid-cols-[60px_60px_1fr_1fr] items-baseline gap-2 text-sm">
                <span className="tabular">03:00</span>
                <span className="text-xs uppercase tracking-widest text-teal">SELL</span>
                <span className="tabular text-right text-muted-foreground">
                  limit €42.00
                </span>
                <span className="tabular text-right text-muted-foreground">not filled</span>
              </div>
            </div>
          </div>
        </div>

        <section id="how" className="mt-24 grid gap-6 md:grid-cols-3">
          {[
            {
              t: "1 · Read the signals",
              d: "Every day you see tomorrow's wind %, solar %, and temperature forecast — the same drivers real traders watch before gate closure.",
            },
            {
              t: "2 · Price your bid",
              d: "For each hour, place a buy or sell with a limit price relative to yesterday's settle. Aggressive fills more often; conservative captures more edge.",
            },
            {
              t: "3 · Close the gate",
              d: "The market clears at a single price per hour. Only bids that clear the limit fill — everything else expires. P&L is settled vs reference.",
            },
          ].map((c) => (
            <div key={c.t} className="panel p-5">
              <h3 className="font-display text-sm uppercase tracking-widest text-amber">{c.t}</h3>
              <p className="mt-3 text-sm text-muted-foreground">{c.d}</p>
            </div>
          ))}
        </section>

        <footer className="mt-24 border-t border-border pt-6 text-xs text-muted-foreground">
          Portfolio project · real OMIE day-ahead prices, updated daily · wind and solar signals simulated · no real
          money involved.
        </footer>
      </main>
    </div>
  );
}
