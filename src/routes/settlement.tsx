import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { useSession } from "@/store/session";
import { useHydrated } from "@/hooks/use-hydrated";
import { LogoMark } from "@/components/LogoMark";
import { MeritOrder } from "@/components/MeritOrder";
import { eur } from "@/lib/format";
import { PriceChart } from "@/components/PriceChart";

export const Route = createFileRoute("/settlement")({
  head: () => ({
    meta: [
      { title: "Day settlement — SpotTrader" },
      {
        name: "description",
        content:
          "Day-ahead settlement: settled prices revealed, forecast vs actual renewables, merit order clearing, and per-position P&L.",
      },
      { property: "og:title", content: "Day settlement — SpotTrader" },
      { property: "og:description", content: "How the market cleared and which of your bids filled." },
    ],
  }),
  component: Settlement,
});

function Settlement() {
  const session = useSession((s) => s.session);
  const navigate = useNavigate();
  const hydrated = useHydrated();

  useEffect(() => {
    if (hydrated && !session) navigate({ to: "/setup" });
  }, [hydrated, session, navigate]);
  if (!session) return null;

  const dayNumber = session.lastSettledDay;
  const day = session.days.find((d) => d.dayNumber === dayNumber);
  const positions = session.positions.filter((p) => p.dayNumber === dayNumber);

  if (!day || !day.settledPrices || !day.actual) {
    return (
      <div className="mx-auto max-w-lg p-10 text-center">
        <p className="text-sm text-muted-foreground">Nothing settled yet.</p>
        <Link to="/trade" className="mt-4 inline-block text-xs uppercase tracking-widest text-amber">
          → Go to trading
        </Link>
      </div>
    );
  }

  const dayPnl = day.dayPnl ?? 0;
  const chartData = useMemo(
    () =>
      day.settledPrices!.map((p, h) => ({
        label: `${String(h).padStart(2, "0")}:00`,
        price: p,
        ref: day.referencePrices[h] ?? null,
      })),
    [day],
  );

  // Pick "most interesting" hour for the merit order: the filled position's hour, else peak
  const featureHour =
    positions.find((p) => p.status === "filled")?.hour ??
    day.settledPrices.indexOf(Math.max(...day.settledPrices));

  const isLast = session.status === "finished";

  return (
    <div className="min-h-screen">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <LogoMark />
            <span className="font-display text-lg font-semibold">SpotTrader</span>
            <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
              Day {dayNumber} · settled{session.realDates && dayNumber != null ? ` · ${session.realDates[dayNumber]}` : ""}
            </span>
          </div>
          <div className="tabular text-sm text-muted-foreground">
            balance {eur(session.balance)}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 p-6">
        {/* Summary */}
        <div className="grid gap-px bg-border md:grid-cols-4">
          <Stat label={`Day ${dayNumber} P&L`} value={eur(dayPnl, { sign: true })} big accent={dayPnl >= 0 ? "pos" : "neg"} />
          <Stat label="Balance" value={eur(session.balance)} big />
          <Stat
            label={`Wind · ${session.realSignals ? "" : "simulated "}forecast → actual`}
            value={`${day.forecast.wind}% → ${day.actual.wind}%`}
            diff={day.actual.wind - day.forecast.wind}
          />
          <Stat
            label={`Solar · ${session.realSignals ? "" : "simulated "}forecast → actual`}
            value={`${day.forecast.solar}% → ${day.actual.solar}%`}
            diff={day.actual.solar - day.forecast.solar}
          />
        </div>

        <div className="panel p-4">
          <div className="mb-2 flex items-baseline justify-between">
            <h3 className="font-display text-sm uppercase tracking-widest text-muted-foreground">
              Settled prices · day {dayNumber}
            </h3>
            <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
              teal = settled · dashed grey = reference (D-1)
            </span>
          </div>
          <PriceChart data={chartData} />
        </div>

        <MeritOrder
          windPct={day.actual.wind}
          solarPct={day.actual.solar}
          hour={featureHour}
          settledPrice={day.settledPrices[featureHour]}
          illustrative={session.dataSource === "omie"}
        />
        {session.dataSource === "omie" && (
          <p className="-mt-3 text-[11px] text-muted-foreground">
            Illustrative: the settled price above is the real OMIE price, but the plant stack is a simplified
            simulation, so the clearing block may not match the real price.
          </p>
        )}

        <div className="panel">
          <div className="border-b border-border px-4 py-3">
            <h3 className="font-display text-sm uppercase tracking-widest text-muted-foreground">
              Your bids · day {dayNumber}
            </h3>
          </div>
          {positions.length === 0 ? (
            <div className="p-6 text-center text-sm text-muted-foreground">
              You didn't submit any orders for this day.
            </div>
          ) : (
            <div>
              <div className="grid grid-cols-[60px_60px_60px_1fr_1fr_1fr_120px_1fr] gap-2 border-b border-border px-4 py-2 text-[10px] uppercase tracking-widest text-muted-foreground">
                <span>Hour</span>
                <span>Side</span>
                <span>Vol</span>
                <span className="text-right">Ref €</span>
                <span className="text-right">Limit €</span>
                <span className="text-right">Settled €</span>
                <span className="text-center">Status</span>
                <span className="text-right">P&L</span>
              </div>
              {positions.map((p) => (
                <div
                  key={p.id}
                  className="grid grid-cols-[60px_60px_60px_1fr_1fr_1fr_120px_1fr] items-center gap-2 border-b border-border/60 px-4 py-2 text-sm last:border-b-0"
                >
                  <span className="tabular">{String(p.hour).padStart(2, "0")}:00</span>
                  <span
                    className={`text-xs uppercase tracking-widest ${
                      p.side === "buy" ? "text-amber" : "text-teal"
                    }`}
                  >
                    {p.side}
                  </span>
                  <span className="tabular">{p.volumeMwh}</span>
                  <span className="tabular text-right text-muted-foreground">
                    {p.referencePrice.toFixed(2)}
                  </span>
                  <span className="tabular text-right">{p.orderType === "market" ? "market" : p.limitPrice.toFixed(2)}</span>
                  <span className="tabular text-right">
                    {p.settledPrice?.toFixed(2) ?? "–"}
                  </span>
                  <span className="text-center">
                    {p.status === "filled" ? (
                      <span className="border border-teal/60 px-2 py-0.5 text-[10px] uppercase tracking-widest text-teal">
                        filled
                      </span>
                    ) : (
                      <span className="border border-border-strong px-2 py-0.5 text-[10px] uppercase tracking-widest text-muted-foreground">
                        not filled
                      </span>
                    )}
                  </span>
                  <span
                    className={`tabular text-right ${
                      p.status !== "filled"
                        ? "text-muted-foreground"
                        : (p.pnl ?? 0) >= 0
                        ? "text-pnl-pos"
                        : "text-pnl-neg"
                    }`}
                  >
                    {p.stoppedOut && (
                      <span className="mr-2 border border-pnl-neg/60 px-1.5 py-0.5 text-[9px] uppercase tracking-widest text-pnl-neg">
                        stop-out
                      </span>
                    )}
                    {p.status === "filled"
                      ? eur(p.pnl ?? 0, { sign: true })
                      : "—"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3">
          {isLast ? (
            <Link
              to="/summary"
              className="border border-amber bg-amber px-6 py-3 font-display text-sm uppercase tracking-widest text-amber-foreground hover:opacity-90"
            >
              See session summary →
            </Link>
          ) : (
            <Link
              to="/trade"
              className="border border-amber bg-amber px-6 py-3 font-display text-sm uppercase tracking-widest text-amber-foreground hover:opacity-90"
            >
              Continue to day {session.currentDay} →
            </Link>
          )}
        </div>
      </main>
    </div>
  );
}

function Stat({
  label,
  value,
  big,
  accent,
  diff,
}: {
  label: string;
  value: string;
  big?: boolean;
  accent?: "pos" | "neg";
  diff?: number;
}) {
  const color = accent === "pos" ? "text-pnl-pos" : accent === "neg" ? "text-pnl-neg" : "";
  return (
    <div className="bg-surface p-4">
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className={`tabular mt-1 ${big ? "text-2xl" : "text-base"} ${color}`}>{value}</div>
      {typeof diff === "number" && (
        <div
          className={`tabular mt-1 text-[10px] uppercase tracking-widest ${
            Math.abs(diff) < 3 ? "text-muted-foreground" : diff > 0 ? "text-teal" : "text-amber"
          }`}
        >
          Δ {diff >= 0 ? "+" : ""}
          {diff}pp
        </div>
      )}
    </div>
  );
}
