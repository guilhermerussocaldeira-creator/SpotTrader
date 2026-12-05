import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { loadRealWindow } from "@/lib/omieData";
import { useSession, type Market } from "@/store/session";
import { LogoMark } from "@/components/LogoMark";

export const Route = createFileRoute("/setup")({
  head: () => ({
    meta: [
      { title: "Configure session — SpotTrader" },
      {
        name: "description",
        content:
          "Pick a nickname, market, starting capital and session length before entering the day-ahead trading terminal.",
      },
      { property: "og:title", content: "Configure session — SpotTrader" },
      {
        property: "og:description",
        content: "Set nickname, capital and session length before your first day-ahead session.",
      },
    ],
  }),
  component: Setup,
});

const CAPITALS = [5000, 10000, 25000];
const LENGTHS = [3, 7, 14];

function Setup() {
  const navigate = useNavigate();
  const start = useSession((s) => s.startSession);
  const [nickname, setNickname] = useState("");
  const [market, setMarket] = useState<Market>("PT");
  const [capital, setCapital] = useState(10000);
  const [length, setLength] = useState(7);

  const [loading, setLoading] = useState(false);
  const [fallbackNote, setFallbackNote] = useState(false);

  const canStart = nickname.trim().length >= 2 && !loading;

  const onStart = async () => {
    if (!canStart) return;
    setLoading(true);
    let real: { dates: string[]; prices: number[][]; priorPrices: number[] } | undefined;
    if (market === "PT" || market === "ES") {
      try {
        real = await loadRealWindow(market, length);
      } catch {
        // Offline or data unavailable: fall back to simulated prices instead of blocking the player
        setFallbackNote(true);
      }
    }
    start({ nickname: nickname.trim(), market, startingCapital: capital, sessionLength: length, real });
    navigate({ to: "/trade" });
  };

  return (
    <div className="min-h-screen">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-4">
          <Link to="/" className="flex items-center gap-3">
            <LogoMark />
            <span className="font-display text-lg font-semibold">SpotTrader</span>
          </Link>
          <Link
            to="/"
            className="text-xs uppercase tracking-widest text-muted-foreground hover:text-foreground"
          >
            ← back
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-6 py-16">
        <div className="mb-8 text-[10px] uppercase tracking-widest text-muted-foreground">
          Session setup · 01
        </div>
        <h1 className="font-display text-4xl">Configure your desk</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Prices are real OMIE day-ahead results from a random historical stretch. Nothing here is stored or shared.
        </p>

        <div className="mt-10 space-y-8">
          <div>
            <label className="text-[10px] uppercase tracking-widest text-muted-foreground">
              Trader nickname
            </label>
            <input
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="e.g. Iberian Peaker"
              maxLength={24}
              className="tabular mt-2 w-full border border-border-strong bg-surface px-3 py-3 text-base outline-none focus:border-amber"
            />
          </div>

          <div>
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Market</div>
            <div className="mt-2 grid grid-cols-3 gap-px bg-border">
              {([
                { id: "PT", label: "Portugal", enabled: true },
                { id: "ES", label: "Spain", enabled: true },
                { id: "UK", label: "United Kingdom", enabled: false },
              ] as { id: Market; label: string; enabled: boolean }[]).map((m) => {
                const active = market === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={!m.enabled}
                    onClick={() => m.enabled && setMarket(m.id)}
                    className={`bg-surface p-4 text-left ${
                      active ? "outline outline-1 outline-amber" : ""
                    } ${!m.enabled ? "cursor-not-allowed opacity-40" : "hover:bg-surface-2"}`}
                  >
                    <div className="tabular text-lg">{m.id}</div>
                    <div className="mt-1 text-xs text-muted-foreground">{m.label}</div>
                    {!m.enabled && (
                      <div className="mt-2 text-[9px] uppercase tracking-widest text-muted-foreground">
                        coming soon
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
              Starting capital
            </div>
            <div className="mt-2 grid grid-cols-3 gap-px bg-border">
              {CAPITALS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCapital(c)}
                  className={`bg-surface p-4 text-left ${
                    capital === c ? "outline outline-1 outline-amber" : "hover:bg-surface-2"
                  }`}
                >
                  <div className="tabular text-lg">
                    €{c.toLocaleString("en-US")}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
              Session length
            </div>
            <div className="mt-2 grid grid-cols-3 gap-px bg-border">
              {LENGTHS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setLength(n)}
                  className={`bg-surface p-4 text-left ${
                    length === n ? "outline outline-1 outline-amber" : "hover:bg-surface-2"
                  }`}
                >
                  <div className="tabular text-lg">{n} days</div>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={!canStart}
            onClick={onStart}
            className="w-full border border-amber bg-amber py-3 font-display text-sm uppercase tracking-widest text-amber-foreground transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
          >
            {loading ? "Loading real OMIE prices…" : "Begin trading →"}
          </button>
          {fallbackNote && (
            <p className="text-xs text-muted-foreground">
              Real prices could not be loaded, using simulated prices instead.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
