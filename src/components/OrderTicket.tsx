import { useMemo, useState } from "react";
import { useSession, type Side } from "@/store/session";
import { FillMeter } from "@/components/FillMeter";

export function OrderTicket({ referencePrices }: { referencePrices: number[] }) {
  const submit = useSession((s) => s.submitOrder);
  const days = useSession((s) => s.session?.days ?? []);
  const [hour, setHour] = useState(19);
  const [volume, setVolume] = useState(20);
  const [side, setSide] = useState<Side>("buy");
  const [agg, setAgg] = useState(0); // -30..+30

  const ref = referencePrices[hour] ?? 0;
  const limitPrice = useMemo(() => {
    const offset = side === "buy" ? agg : -agg;
    return Math.round((ref + offset) * 10) / 10;
  }, [ref, agg, side]);

  const history = useMemo(
    () => days.flatMap((d) => d.settledPrices ?? []),
    [days]
  );

  const explain =
    side === "buy"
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
    submit({
      hour,
      volumeMwh: volume,
      side,
      limitPrice,
      referencePrice: ref,
      aggressiveness: agg,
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
          max={100}
          step={1}
          value={volume}
          onChange={(e) => setVolume(Number(e.target.value))}
          className="accent-amber w-full"
        />
      </Field>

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
          min={-30}
          max={30}
          step={1}
          value={agg}
          onChange={(e) => setAgg(Number(e.target.value))}
          className="accent-amber w-full"
        />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-px bg-border">
        <div className="bg-surface-2 p-3">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Reference</div>
          <div className="tabular mt-1 text-lg">€{ref.toFixed(2)}</div>
          <div className="text-[10px] text-muted-foreground">yesterday · same hour</div>
        </div>
        <div className="bg-surface-2 p-3">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Limit price</div>
          <div className={`tabular mt-1 text-lg ${side === "buy" ? "text-amber" : "text-teal"}`}>
            €{limitPrice.toFixed(2)}
          </div>
          <div className="text-[10px] text-muted-foreground">
            {side === "buy" ? "fill if settled ≤ limit" : "fill if settled ≥ limit"}
          </div>
        </div>
      </div>

      <FillMeter history={history} side={side} limitPrice={limitPrice} />

      <p className="mt-3 text-xs text-muted-foreground">{explain}</p>

      <button
        type="button"
        onClick={onSubmit}
        className="mt-4 w-full border border-amber bg-amber/10 py-2 font-display text-sm uppercase tracking-widest text-amber transition-colors hover:bg-amber hover:text-amber-foreground"
      >
        Submit bid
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
