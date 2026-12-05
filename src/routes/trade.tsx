import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "@/store/session";
import { eur } from "@/lib/format";
import { useHydrated } from "@/hooks/use-hydrated";
import { GridHz } from "@/components/GridHz";
import { LogoMark } from "@/components/LogoMark";
import { PriceChart } from "@/components/PriceChart";
import { OrderTicket } from "@/components/OrderTicket";
import { PositionsList } from "@/components/PositionsList";
import { OnboardingTour, type TourStep } from "@/components/OnboardingTour";

const TOUR_KEY = "spottrader_tour_seen";

export const Route = createFileRoute("/trade")({
  head: () => ({
    meta: [
      { title: "Trading terminal — SpotTrader" },
      {
        name: "description",
        content:
          "The SpotTrader terminal: 48-hour price chart, forecast signals, and a limit-order ticket for the day-ahead auction.",
      },
      { property: "og:title", content: "Trading terminal — SpotTrader" },
      { property: "og:description", content: "The live day-ahead trading terminal." },
    ],
  }),
  component: TradeScreen,
});

function TradeScreen() {
  const session = useSession((s) => s.session);
  const closeGate = useSession((s) => s.closeGate);
  const clear = useSession((s) => s.clearSession);
  const navigate = useNavigate();
  const hydrated = useHydrated();
  const [confirmExit, setConfirmExit] = useState(false);
  const [showTour, setShowTour] = useState(false);

  const signalsRef = useRef<HTMLDivElement>(null);
  const orderTicketRef = useRef<HTMLDivElement>(null);
  const closeGateRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (hydrated && !session) navigate({ to: "/setup" });
  }, [hydrated, session, navigate]);

  useEffect(() => {
    if (session?.currentDay === 1 && !localStorage.getItem(TOUR_KEY)) {
      const t = setTimeout(() => setShowTour(true), 400);
      return () => clearTimeout(t);
    }
  }, [session?.currentDay]);

  function dismissTour() {
    localStorage.setItem(TOUR_KEY, "1");
    setShowTour(false);
  }

  const tourSteps: TourStep[] = [
    {
      ref: signalsRef,
      title: "Read tomorrow's forecast",
      body: "In a real market, wind and solar drive the price: low renewables usually means a tighter, pricier market, high renewables a looser, cheaper one. " + (session?.realSignals ? "Here wind and solar are real ENTSO-E forecasts; temperature is simulated." : "Here the signals are simulated, so lean on yesterday's real prices."),
    },
    {
      ref: orderTicketRef,
      title: "Bid a price, not just a direction",
      body: "Pick an hour and a volume, then set how much you're willing to pay (buy) or accept (sell). The meter shows how often a limit like yours would have cleared, using real data from hours you've already seen.",
    },
    {
      ref: closeGateRef,
      title: "Close the gate when you're ready",
      body: "Once you've placed your bids for the day, this locks them in and reveals the real settled prices. Anything unfilled just didn't clear — no cost, no harm.",
      placement: "top",
    },
  ];

  if (!session) return null;

  const today = session.days.find((d) => d.dayNumber === session.currentDay);
  const yesterday = session.days.find((d) => d.dayNumber === session.currentDay - 1);
  const totalPnl = session.balance - session.startingCapital;
  const openCount = session.positions.filter(
    (p) => p.dayNumber === session.currentDay && p.status === "open",
  ).length;

  const dayBefore =
    session.currentDay >= 2
      ? session.days.find((d) => d.dayNumber === session.currentDay - 2)?.settledPrices
      : session.priorDayPrices;

  const chartData = useMemo(() => {
    const points: { label: string; price: number | null }[] = [];
    if (dayBefore) {
      dayBefore.forEach((p, h) =>
        points.push({ label: `D-2 ${String(h).padStart(2, "0")}`, price: p }),
      );
    }
    if (yesterday?.settledPrices) {
      yesterday.settledPrices.forEach((p, h) =>
        points.push({ label: `D-1 ${String(h).padStart(2, "0")}`, price: p }),
      );
    }
    for (let h = 0; h < 24; h++) {
      points.push({ label: `D ${String(h).padStart(2, "0")}`, price: null });
    }
    return points;
  }, [yesterday, dayBefore]);

  const onCloseGate = () => {
    closeGate();
    navigate({ to: "/settlement" });
  };

  const onExit = () => {
    clear();
    navigate({ to: "/" });
  };

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="border-b border-border">
        <div className="mx-auto grid max-w-[1600px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:px-6 lg:flex lg:flex-wrap">
          <div className="flex min-w-0 items-center gap-3">
            <LogoMark />
            <span className="font-display text-base font-semibold">SpotTrader</span>
            <span className="truncate text-[10px] uppercase tracking-widest text-muted-foreground">
              {session.market} · {session.nickname}
            </span>
            <span
              className={`hidden shrink-0 border px-1.5 py-0.5 text-[9px] uppercase tracking-widest sm:inline ${
                session.dataSource === "omie" ? "border-teal text-teal" : "border-border-strong text-muted-foreground"
              }`}
            >
              {session.dataSource === "omie" ? "Real OMIE prices" : "Simulated prices"}
            </span>
            <button
              type="button"
              onClick={() => setShowTour(true)}
              aria-label="Replay tutorial"
              className="ml-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-border-strong text-[10px] text-muted-foreground hover:border-amber hover:text-amber"
            >
              ?
            </button>
          </div>
          <button
            type="button"
            onClick={() => setConfirmExit(true)}
            className="shrink-0 border border-border-strong px-3 py-2 text-xs uppercase tracking-widest text-muted-foreground hover:bg-surface-2 hover:text-destructive lg:order-last"
          >
            Exit
          </button>
          <div className="col-span-2 -mx-4 flex items-center gap-2 overflow-x-auto border-t border-border px-4 pt-3 sm:-mx-6 sm:px-6 lg:col-span-1 lg:ml-auto lg:mx-0 lg:border-t-0 lg:p-0">
            <Stat label="Balance" value={eur(session.balance)} />
            <Stat
              label="Total P&L"
              value={eur(totalPnl, { sign: true })}
              accent={totalPnl >= 0 ? "pos" : "neg"}
            />
            <Stat label="Day" value={`${session.currentDay} / ${session.sessionLength}`} />
            {session.realDates && (
              <Stat label="Delivery date" value={session.realDates[session.currentDay]} />
            )}
            <div className="hidden md:block">
              <GridHz />
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1600px] gap-4 p-4 lg:grid-cols-[1.6fr_1fr]">
        {/* LEFT column */}
        <div className="space-y-4">
          <div className="panel p-4">
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="font-display text-sm uppercase tracking-widest text-muted-foreground">
                Price · last 48h
              </h2>
              <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
                € / MWh · teal = settled (real OMIE) · empty = day you trade
              </span>
            </div>
            <PriceChart data={chartData} />
          </div>

          <div>
            <div className="mb-2 flex items-baseline justify-between">
              <h3 className="font-display text-sm uppercase tracking-widest text-muted-foreground">
                Open orders · day {session.currentDay}
              </h3>
              <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
                {openCount} open · cancelable until gate
              </span>
            </div>
            <PositionsList dayNumber={session.currentDay} />
          </div>

          <button
            ref={closeGateRef}
            type="button"
            onClick={onCloseGate}
            className="w-full border border-amber bg-amber py-4 font-display text-base uppercase tracking-widest text-amber-foreground transition-opacity hover:opacity-90"
          >
            Close gate & settle day {session.currentDay} →
          </button>
        </div>

        {/* RIGHT column */}
        <div className="space-y-4">
          <div ref={signalsRef} className="panel p-4">
            <h3 className="font-display text-sm uppercase tracking-widest text-muted-foreground">
              Forecast · day {session.currentDay}
              <span className="ml-2 border border-border-strong px-1.5 py-0.5 text-[9px] tracking-widest">
                {session.realSignals ? "wind & solar: ENTSO-E · temp: simulated" : "simulated"}
              </span>
            </h3>
            <div className="mt-3 grid grid-cols-2 gap-px bg-border">
              <Signal label="Wind" value={`${today?.forecast.wind ?? 0}%`} accent="teal" />
              <Signal label="Solar" value={`${today?.forecast.solar ?? 0}%`} accent="amber" />
              <Signal label="Temperature" value={`${today?.forecast.temp ?? 0}°C`} />
              <Signal
                label="Calendar"
                value={`${today?.forecast.weekday ? `${today.forecast.weekday} · ` : ""}${today?.forecast.isWeekend ? "weekend" : "weekday"}`}
              />
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              {session.realSignals
                ? "Wind and solar are the real day-ahead forecasts from ENTSO-E, shown as % of the strongest day in the data. Temperature is still simulated. Yesterday’s real price (the reference) is your anchor."
                : "Placeholder signals: wind, solar and temperature are simulated and do not explain the real prices. Yesterday’s real price (the reference) is the best clue you have."}
            </p>
          </div>

          <div ref={orderTicketRef}>
            <OrderTicket
              referencePrices={today?.referencePrices ?? new Array(24).fill(0)}
              weekAgoPrices={session.realWeekAgo?.[session.currentDay]}
            />
          </div>
        </div>
      </main>

      {showTour && <OnboardingTour steps={tourSteps} onDone={dismissTour} />}

      {/* Exit confirm */}
      {confirmExit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 p-4 backdrop-blur">
          <div className="panel-2 max-w-sm p-6">
            <h3 className="font-display text-lg uppercase tracking-widest">End session?</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Your progress will be discarded. This session isn't saved anywhere.
            </p>
            <div className="mt-6 flex gap-2">
              <button
                onClick={() => setConfirmExit(false)}
                className="flex-1 border border-border-strong px-3 py-2 text-xs uppercase tracking-widest hover:bg-surface-2"
              >
                Keep trading
              </button>
              <button
                onClick={onExit}
                className="flex-1 border border-destructive bg-destructive/10 px-3 py-2 text-xs uppercase tracking-widest text-destructive hover:bg-destructive hover:text-destructive-foreground"
              >
                End session
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: "pos" | "neg";
}) {
  const color = accent === "pos" ? "text-pnl-pos" : accent === "neg" ? "text-pnl-neg" : "";
  return (
    <div className="border border-border px-3 py-1.5">
      <div className="text-[9px] uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className={`tabular text-sm ${color}`}>{value}</div>
    </div>
  );
}

function Signal({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: "amber" | "teal";
}) {
  const color = accent === "amber" ? "text-amber" : accent === "teal" ? "text-teal" : "";
  return (
    <div className="bg-surface-2 p-4">
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className={`tabular mt-1 text-2xl ${color}`}>{value}</div>
    </div>
  );
}
