import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { useSession } from "@/store/session";
import { useHydrated } from "@/hooks/use-hydrated";
import { LogoMark } from "@/components/LogoMark";
import { PriceChart } from "@/components/PriceChart";
import { eur } from "@/lib/format";
import { reviewSession, type Outcome } from "@/lib/review";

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
    (m, p) => (p.status === "filled" && (p.pnl ?? 0) < 0 && (m == null || (p.pnl ?? 0) < (m.pnl ?? 0)) ? p : m),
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

  const review = useMemo(() => reviewSession(session), [session]);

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
            sub={worst ? `D${worst.dayNumber} · ${String(worst.hour).padStart(2, "0")}:00 · ${worst.side}` : "no losing trade"}
            accent="neg"
          />
        </div>

        <div className="panel p-4">
          <h3 className="mb-2 font-display text-sm uppercase tracking-widest text-muted-foreground">
            Balance curve
          </h3>
          <PriceChart data={chart} height={280} xInterval={chart.length > 10 ? 1 : 0} />
        </div>

        <div className="panel p-4">
          <h3 className="mb-3 font-display text-sm uppercase tracking-widest text-muted-foreground">
            What the session tells you
          </h3>
          <ul className="space-y-2 text-sm leading-relaxed text-muted-foreground">
            {review.insights.map((t, i) => (
              <li key={i} className="flex gap-2">
                <span className="text-amber">›</span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>

        {review.rows.length > 0 && (
          <div className="panel overflow-x-auto">
            <div className="border-b border-border px-4 py-3">
              <h3 className="font-display text-sm uppercase tracking-widest text-muted-foreground">Order by order</h3>
            </div>
            <table className="tabular w-full min-w-[720px] text-sm">
              <thead>
                <tr className="text-left text-[10px] uppercase tracking-widest text-muted-foreground">
                  <th className="px-4 py-2 font-normal">Order</th>
                  <th className="px-2 py-2 text-right font-normal">Ref</th>
                  <th className="px-2 py-2 text-right font-normal">Limit</th>
                  <th className="px-2 py-2 text-right font-normal">Settled</th>
                  <th className="px-2 py-2 font-normal">Result</th>
                  <th className="px-4 py-2 text-right font-normal">P&amp;L / if filled</th>
                </tr>
              </thead>
              <tbody>
                {review.rows.map((r) => (
                  <tr key={r.p.id} className="border-t border-border">
                    <td className="px-4 py-2">
                      D{r.p.dayNumber}
                      {r.weekday ? ` ${r.weekday}` : ""} · {String(r.p.hour).padStart(2, "0")}:00 ·{" "}
                      <span className={r.p.side === "buy" ? "text-amber" : "text-teal"}>{r.p.side}</span> {r.p.volumeMwh} MWh
                    </td>
                    <td className="px-2 py-2 text-right text-muted-foreground">{r.p.referencePrice.toFixed(2)}</td>
                    <td className="px-2 py-2 text-right text-muted-foreground">{r.p.orderType === "market" ? "market" : r.p.limitPrice.toFixed(2)}</td>
                    <td className="px-2 py-2 text-right">{(r.p.settledPrice ?? 0).toFixed(2)}</td>
                    <td className="px-2 py-2">
                      <OutcomeTag o={r.outcome} stopped={r.p.stoppedOut} />
                    </td>
                    <td
                      className={`px-4 py-2 text-right ${
                        r.p.status === "filled"
                          ? (r.p.pnl ?? 0) >= 0
                            ? "text-pnl-pos"
                            : "text-pnl-neg"
                          : "text-muted-foreground"
                      }`}
                    >
                      {r.p.status === "filled" ? eur(r.p.pnl ?? 0, { sign: true }) : `(${eur(r.asIfFilled, { sign: true })})`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="border-t border-border px-4 py-3 text-[11px] text-muted-foreground">
              Won / lost = filled orders. Missed = did not fill but would have made money (limit too tight). Dodged = did not
              fill and would have lost money. Numbers in brackets are what an unfilled order would have made.
            </p>
          </div>
        )}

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

const OUTCOME_STYLE: Record<Outcome, { label: string; cls: string }> = {
  won: { label: "won", cls: "border-teal text-teal" },
  lost: { label: "lost", cls: "border-pnl-neg text-pnl-neg" },
  missed: { label: "missed", cls: "border-amber text-amber" },
  dodged: { label: "dodged", cls: "border-border-strong text-muted-foreground" },
  flat: { label: "flat", cls: "border-border-strong text-muted-foreground" },
};

function OutcomeTag({ o, stopped }: { o: Outcome; stopped?: boolean }) {
  const s = OUTCOME_STYLE[o];
  return (
    <span className={`border px-1.5 py-0.5 text-[10px] uppercase tracking-widest ${s.cls}`}>
      {s.label}
      {stopped ? " · stop-out" : ""}
    </span>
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
