import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { useSession } from "@/store/session";
import { useHydrated } from "@/hooks/use-hydrated";
import { LogoMark } from "@/components/LogoMark";
import { PriceChart } from "@/components/PriceChart";
import { eur } from "@/lib/format";

export const Route = createFileRoute("/summary")({
  head: () => ({
    meta: [
      { title: "Session summary — SpotTrader" },
      {
        name: "description",
        content:
          "Session summary: balance curve, fill rate, win rate, best and worst trade across the completed day-ahead session.",
      },
      { property: "og:title", content: "Session summary — SpotTrader" },
      { property: "og:description", content: "Your final SpotTrader session results." },
    ],
  }),
  component: Summary,
});

function Summary() {
  const session = useSession((s) => s.session);
  const clear = useSession((s) => s.clearSession);
  const navigate = useNavigate();
  const hydrated = useHydrated();

  useEffect(() => {
    if (hydrated && !session) navigate({ to: "/setup" });
  }, [hydrated, session, navigate]);
  if (!session) return null;

  const submitted = session.positions.length;
  const filled = session.positions.filter((p) => p.status === "filled").length;
  const wins = session.positions.filter((p) => p.status === "filled" && (p.pnl ?? 0) > 0).length;
  const fillRate = submitted ? (filled / submitted) * 100 : 0;
  const winRate = filled ? (wins / filled) * 100 : 0;
  const totalPnl = session.balance - session.startingCapital;
  const best = session.positions.reduce<null | (typeof session.positions)[number]>(
    (m, p) => (p.status === "filled" && (m == null || (p.pnl ?? 0) > (m.pnl ?? 0)) ? p : m),
    null,
  );
  const worst = session.positions.reduce<null | (typeof session.positions)[number]>(
    (m, p) => (p.status === "filled" && (m == null || (p.pnl ?? 0) < (m.pnl ?? 0)) ? p : m),
    null,
  );

  const chart = useMemo(() => {
    const settled = session.days
      .filter((d) => d.balanceAtClose != null && d.dayNumber > 0)
      .sort((a, b) => a.dayNumber - b.dayNumber);
    return [
      { label: "Start", price: session.startingCapital },
      ...settled.map((d) => ({ label: `Day ${d.dayNumber}`, price: d.balanceAtClose! })),
    ];
  }, [session]);

  const onNew = () => {
    clear();
    navigate({ to: "/setup" });
  };

  return (
    <div className="min-h-screen">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <LogoMark />
            <span className="font-display text-lg font-semibold">SpotTrader</span>
            <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
              Session complete · {session.nickname}
            </span>
          </div>
          <Link
            to="/"
            className="text-xs uppercase tracking-widest text-muted-foreground hover:text-foreground"
          >
            → home
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 p-6">
        <div>
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
            Final tape
          </div>
          <h1 className="mt-1 font-display text-4xl">
            {totalPnl >= 0 ? (
              <>You closed <span className="text-pnl-pos">{eur(totalPnl, { sign: true })}</span></>
            ) : (
              <>You closed <span className="text-pnl-neg">{eur(totalPnl)}</span></>
            )}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {session.sessionLength} days · started {eur(session.startingCapital, { decimals: 0 })} · ended{" "}
            {eur(session.balance)}
          </p>
        </div>

        <div className="grid gap-px bg-border md:grid-cols-4">
          <Stat label="Fill rate" value={`${fillRate.toFixed(0)}%`} sub={`${filled} / ${submitted} bids filled`} />
          <Stat label="Win rate" value={`${winRate.toFixed(0)}%`} sub={`${wins} / ${filled} filled won`} />
          <Stat
            label="Best trade"
            value={best ? eur(best.pnl ?? 0, { sign: true }) : "—"}
            sub={best ? `D${best.dayNumber} · ${String(best.hour).padStart(2, "0")}:00 · ${best.side}` : ""}
            accent={(best?.pnl ?? 0) >= 0 ? "pos" : "neg"}
          />
          <Stat
            label="Worst trade"
            value={worst ? eur(worst.pnl ?? 0, { sign: true }) : "—"}
            sub={worst ? `D${worst.dayNumber} · ${String(worst.hour).padStart(2, "0")}:00 · ${worst.side}` : ""}
            accent="neg"
          />
        </div>

        <div className="panel p-4">
          <h3 className="mb-2 font-display text-sm uppercase tracking-widest text-muted-foreground">
            Balance curve
          </h3>
          <PriceChart data={chart} height={280} xInterval={chart.length > 10 ? 1 : 0} />
        </div>

        <div className="flex justify-end gap-3">
          <Link
            to="/"
            className="border border-border-strong px-6 py-3 text-xs uppercase tracking-widest hover:bg-surface-2"
          >
            Home
          </Link>
          <button
            type="button"
            onClick={onNew}
            className="border border-amber bg-amber px-6 py-3 font-display text-sm uppercase tracking-widest text-amber-foreground hover:opacity-90"
          >
            Start new session →
          </button>
        </div>
      </main>
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: "pos" | "neg";
}) {
  const color = accent === "pos" ? "text-pnl-pos" : accent === "neg" ? "text-pnl-neg" : "";
  return (
    <div className="bg-surface p-4">
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className={`tabular mt-1 text-2xl ${color}`}>{value}</div>
      {sub && <div className="mt-1 text-[10px] text-muted-foreground">{sub}</div>}
    </div>
  );
}
