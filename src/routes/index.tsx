import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { loadLatestExample, type LatestExample } from "@/lib/omieData";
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
          "A dark-terminal paper-trading sim for the day-ahead power market. Limit and market orders, real OMIE day-ahead prices, merit-order settlement.",
      },
    ],
  }),
  component: Landing,
});

function Sparkline({ data, mark }: { data: number[]; mark?: number }) {
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = Math.max(1, max - min);
  const w = 320;
  const h = 80;
  const y = (v: number) => h - ((v - min) / span) * h;
  const pts = data
    .map((v, i) => `${((i / (data.length - 1)) * w).toFixed(1)},${y(v).toFixed(1)}`)
    .join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-20 w-full">
      <polyline points={pts} fill="none" stroke="var(--color-teal)" strokeWidth={1.5} />
      {mark != null && (
        <circle cx={((mark / (data.length - 1)) * w).toFixed(1)} cy={y(data[mark]).toFixed(1)} r={3} fill="var(--color-amber)" />
      )}
    </svg>
  );
}

const EXAMPLE_VOLUME = 10; // MWh per example order

// Preview card: a worked example on the latest real OMIE day, so every number on it is real.
function PreviewPanel() {
  const [ex, setEx] = useState<LatestExample | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    loadLatestExample()
      .then((e) => alive && setEx(e))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  if (failed) {
    return (
      <div className="panel p-4">
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
          Illustration only · real prices could not be loaded
        </div>
        <div className="mt-6 text-sm text-muted-foreground">
          In the terminal you bid on real OMIE day-ahead prices: a buy fills if the settled price is at or below
          your limit, a sell if it is at or above. Market orders always fill, so they carry the full price risk.
        </div>
      </div>
    );
  }
  if (!ex) {
    return (
      <div className="panel p-4">
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Loading real prices…</div>
        <div className="mt-2 h-20 animate-pulse bg-surface-2" />
      </div>
    );
  }

  const orders = [
    { hour: 19, side: "buy" as const },
    { hour: 3, side: "sell" as const },
  ].map((o) => {
    const ref = ex.refPrices[o.hour];
    const settled = ex.prices[o.hour];
    const limit = ref; // neutral bid: limit = yesterday's price
    const filled = o.side === "buy" ? settled <= limit : settled >= limit;
    const pnl = (ref - settled) * EXAMPLE_VOLUME * (o.side === "buy" ? 1 : -1);
    return { ...o, limit, settled, filled, pnl };
  });
  const peak = ex.prices.indexOf(Math.max(...ex.prices));

  return (
    <div className="panel p-4">
      <div className="mb-2 flex items-center justify-between text-[10px] uppercase tracking-widest text-muted-foreground">
        <span>PT · {ex.date} · real OMIE prices</span>
        <span className="text-teal">● settled</span>
      </div>
      <Sparkline data={ex.prices} mark={peak} />
      <div className="mt-4 border-t border-border pt-3">
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
          Example orders · {EXAMPLE_VOLUME} MWh · limit = {ex.refDate} price
        </div>
        {orders.map((o) => (
          <div key={o.hour} className="mt-1 grid grid-cols-[60px_60px_1fr_1fr] items-baseline gap-2 text-sm">
            <span className="tabular">{String(o.hour).padStart(2, "0")}:00</span>
            <span className={`text-xs uppercase tracking-widest ${o.side === "buy" ? "text-amber" : "text-teal"}`}>
              {o.side}
            </span>
            <span className="tabular text-right text-muted-foreground">limit €{o.limit.toFixed(2)}</span>
            {o.filled ? (
              <span className={`tabular text-right ${o.pnl >= 0 ? "text-pnl-pos" : "text-pnl-neg"}`}>
                {o.pnl >= 0 ? "+" : "−"}€{Math.abs(o.pnl).toFixed(2)}
              </span>
            ) : (
              <span className="tabular text-right text-muted-foreground">not filled</span>
            )}
          </div>
        ))}
      </div>
    </div>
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
              signals and yesterday's real price, set your bid, and see whether the market clears in your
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
                { k: "Signals", v: "real wind & solar" },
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
          <PreviewPanel />
        </div>

        <section id="how" className="mt-24 grid gap-6 md:grid-cols-3">
          {[
            {
              t: "1 · Read the signals",
              d: "Every day you see wind % and solar % signals (real ENTSO-E data when available, otherwise labelled as simulated), temperature (simulated) plus yesterday's real prices — the references real traders anchor on before gate closure.",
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
          Portfolio project · real OMIE day-ahead prices, updated daily · wind and solar from ENTSO-E where available · no real
          money involved.
        </footer>
      </main>
    </div>
  );
}
