import type { Side } from "@/store/session";

interface Props {
  history: number[]; // flattened settled prices seen so far this session
  side: Side;
  limitPrice: number;
}

/**
 * Makes "would this fill?" visible instead of just explained. Uses the
 * session's own settled prices (grows richer every day you trade) so the
 * number is always real, never a guess.
 */
export function FillMeter({ history, side, limitPrice }: Props) {
  const sampleSize = history.length;

  if (sampleSize < 24) {
    return (
      <div className="mt-3 bg-surface-2 p-3">
        <p className="text-xs text-muted-foreground">
          Not enough settled history yet to show fill odds — this fills in as
          you trade more days.
        </p>
      </div>
    );
  }

  const min = Math.min(...history);
  const max = Math.max(...history);
  const span = Math.max(1, max - min);
  const clamp = (v: number) => Math.min(100, Math.max(0, v));
  const limitPct = clamp(((limitPrice - min) / span) * 100);

  const wouldFill = history.filter((p) =>
    side === "buy" ? p <= limitPrice : p >= limitPrice
  ).length;
  const fillPct = Math.round((wouldFill / sampleSize) * 100);

  const zoneStyle =
    side === "buy"
      ? { left: 0, width: `${limitPct}%` }
      : { left: `${limitPct}%`, width: `${100 - limitPct}%` };

  const accent = side === "buy" ? "bg-amber/40" : "bg-teal/40";
  const markerColor = side === "buy" ? "bg-amber" : "bg-teal";

  return (
    <div className="mt-3 bg-surface-2 p-3">
      <div className="relative h-2 mb-2 bg-border">
        <div className={`absolute inset-y-0 ${accent}`} style={zoneStyle} />
        <div
          className={`absolute inset-y-0 w-0.5 ${markerColor}`}
          style={{ left: `${limitPct}%` }}
        />
      </div>
      <div className="flex items-center justify-between text-[10px] tabular text-muted-foreground mb-1.5">
        <span>€{min.toFixed(0)}</span>
        <span>€{max.toFixed(0)}</span>
      </div>
      <p className="text-xs text-muted-foreground leading-relaxed">
        <span className="tabular text-teal">{fillPct}%</span> of the{" "}
        {sampleSize} settled hours you've seen so far would have filled this
        bid.{" "}
        {fillPct < 25
          ? "That's a tight limit — great price if it clears, but it often won't."
          : fillPct > 75
          ? "That's a loose limit — it'll clear almost every time, at a weaker price."
          : "A reasonable middle ground."}
      </p>
    </div>
  );
}
