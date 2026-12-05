import { useMemo, useState } from "react";
import { useSession, type Side } from "@/store/session";
import { FillMeter } from "@/components/FillMeter";
import { eur } from "@/lib/format";
import { MARGIN_PER_MWH, MAX_ORDER_MWH, availableMwh, openVolume } from "@/lib/risk";

export function OrderTicket({ referencePrices, weekAgoPrices }: { referencePrices: number[]; weekAgoPrices?: number[] }) {
  const submit = useSession((s) => s.submitOrder);
  const days = useSession((s) => s.session?.days ?? []);
  const priorDay = useSession((s) => s.session?.priorDayPrices);
  const balance = useSession((s) => s.session?.balance ?? 0);
  const positions = useSession((s) => s.session?.positions ?? []);
  const currentDay = useSession((s) => s.session?.currentDay ?? 1);
  const [hour, setHour] = useState(19);
  const [wantedVolume, setVolume] = useState(20);
  const [side, setSide] = useState<Side>("buy");
  const [agg, setAgg] = useState(0); // -60..+60
  const [orderType, setOrderType] = useState<"limit" | "market">("market");
  const isMarket = orderType === "market";

  // Margin: each open MWh reserves MARGIN_PER_MWH euros, which caps the loss a bad day can cause
  const openMwh = openVolume(positions, currentDay);
  const freeMwh = availableMwh(balance, openMwh);
  const maxVolume = Math.min(MAX_ORDER_MWH, freeMwh);
  const canOrder = maxVolume >= 1;
  const volume = Math.max(1, Math.min(wantedVolume, Math.max(1, maxVolume)));

  const ref = referencePrices[hour] ?? 0;
  const weekAgo = weekAgoPrices?.[hour];
  const limitPrice = useMemo(() => {
    const offset = side === "buy" ? agg : -agg;
    return Math.round((ref + offset) * 100) / 100; // cents, so prices near zero keep their sign
  }, [ref, agg, side]);

  // Day-over-day moves, hour by hour, across every settled day seen so far (incl. the day before day 0)
  const moves = useMemo(() => {
    const series: number[][] = [];
    if (priorDay && priorDay.length === 24) series.push(priorDay);
    for (const d of days) if (d.settledPrices && d.settledPrices.length === 24) series.push(d.settledPrices);
    const out: number[] = [];
    for (let i = 1; i < series.length; i++) {
      for (let h = 0; h < 24; h++) out.push(series[i][h] - series[i - 1][h]);
    }
    return out;
  }, [days, priorDay]);

  const explain = isMarket
    ? side === "buy"
      ? "Market buy: always fills at tomorrow's settled price. You gain if it clears below yesterday's, and lose if it clears above (loss capped by the margin)."
      : "Market sell: always fills at tomorrow's settled price. You gain if it clears above yesterday's, and lose if it clears below (loss capped by the margin)."
    : side === "buy"
      ? agg > 5
        ? "Aggressive buy: high fill chance, but you pay near or above yesterday's price."
        : agg < -5
        ? "Conservative buy: you only fill if the price drops well below reference."
        : "Neutral buy: fills only if tomorrow clears at or below yesterday."
      : agg > 5
      ? "Aggressive sell: high fill chance, but you accept a price below yesterday's."
      : agg < -5
      ? "Conservative sell: you only fill if the price spikes above reference."
      : "Neutral sell: fills only if tomorrow clears at or above yesterday.";

  const onSubmit = () => {
    if (!canOrder) return;
    submit({
      hour,
      volumeMwh: volume,
      side,
      orderType,
      limitPrice: isMarket ? ref : limitPrice,
      referencePrice: ref,
      aggressiveness: isMarket ? 0 : agg,
    });
  };

  return (
    <div className="panel p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-display text-sm uppercase tracking-widest text-muted-foreground">
          Order ticket
        </h3>
        <div className="flex border border-border-strong">
          <button
            type="button"
            onClick={() => setSide("buy")}
            className={`px-3 py-1 text-xs uppercase tracking-widest ${
              side === "buy" ? "bg-amber text-amber-foreground" : "text-muted-foreground"
            }`}
          >
            Buy
          </button>
          <button
            type="button"
            onClick={() => setSide("sell")}
            className={`px-3 py-1 text-xs uppercase tracking-widest ${
              side === "sell" ? "bg-teal text-teal-foreground" : "text-muted-foreground"
            }`}
          >
            Sell
          </button>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between">
        <span className="text-[10px] uppercase tracking-widest text-muted-foreground">Order type</span>
        <div className="flex border border-border-strong">
          {(["market", "limit"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setOrderType(t)}
              className={`px-3 py-1 text-xs uppercase tracking-widest ${
                orderType === t ? "bg-surface-2 text-foreground" : "text-muted-foreground"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <Field label="Delivery hour" value={`${String(hour).padStart(2, "0")}:00`}>
        <input
          type="range"
          min={0}
          max={23}
          step={1}
          value={hour}
          onChange={(e) => setHour(Number(e.target.value))}
          className="accent-amber w-full"
        />
      </Field>

      <Field label="Volume" value={`${volume} MWh`}>
        <input
          type="range"
          min={1}
          max={Math.max(1, maxVolume)}
          step={1}
          value={volume}
          disabled={!canOrder}
          onChange={(e) => setVolume(Number(e.target.value))}
          className="accent-amber w-full"
        />
        <p className="mt-1 text-[10px] text-muted-foreground">
          Margin: €{MARGIN_PER_MWH} per MWh reserved · €{(openMwh * MARGIN_PER_MWH).toLocaleString("en-US")} in use · room for{" "}
          {freeMwh} more MWh. A bad fill can lose at most the margin (stop-out).
        </p>
      </Field>

      {!isMarket && (
      <div className="mt-4">
        <div className="mb-1 flex items-baseline justify-between">
          <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
            Conservative ← → Aggressive
          </span>
          <span className="tabular text-xs text-muted-foreground">
            offset {agg >= 0 ? "+" : ""}
            {agg} €
          </span>
        </div>
        <input
          type="range"
          min={-60}
          max={60}
          step={1}
          value={agg}
          onChange={(e) => setAgg(Number(e.target.value))}
          className="accent-amber w-full"
        />
      </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-px bg-border">
        <div className="bg-surface-2 p-3">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Reference</div>
          <div className="tabular mt-1 text-lg">{eur(ref)}</div>
          <div className="text-[10px] text-muted-foreground">yesterday · same hour</div>
          {weekAgo != null && (
            <div className="mt-1 text-[10px] text-muted-foreground">
              last week · same hour: <span className="tabular text-foreground">{eur(weekAgo)}</span>{" "}
              <span className="tabular">({eur(weekAgo - ref, { sign: true, decimals: 0 })} vs yesterday)</span>
            </div>
          )}
        </div>
        <div className="bg-surface-2 p-3">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
            {isMarket ? "Fill price" : "Limit price"}
          </div>
          <div className={`tabular mt-1 text-lg ${side === "buy" ? "text-amber" : "text-teal"}`}>
            {isMarket ? "Market" : eur(limitPrice)}
          </div>
          <div className="text-[10px] text-muted-foreground">
            {isMarket ? "always fills at the settled price" : side === "buy" ? "fill if settled ≤ limit" : "fill if settled ≥ limit"}
          </div>
        </div>
      </div>

      {!isMarket && <FillMeter moves={moves} side={side} threshold={limitPrice - ref} />}

      <p className="mt-3 text-xs text-muted-foreground">{explain}</p>

      <button
        type="button"
        onClick={onSubmit}
        disabled={!canOrder}
        className="mt-4 w-full border border-amber bg-amber/10 py-2 font-display text-sm uppercase tracking-widest text-amber transition-colors hover:bg-amber hover:text-amber-foreground disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-amber/10 disabled:hover:text-amber"
      >
        {canOrder ? "Submit bid" : "Margin limit reached"}
      </button>
    </div>
  );
}

function Field({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-3">
      <div className="mb-1 flex items-baseline justify-between">
        <span className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</span>
        <span className="tabular text-xs">{value}</span>
      </div>
      {children}
    </div>
  );
}
