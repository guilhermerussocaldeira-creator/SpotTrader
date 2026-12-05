import type { Side } from "@/store/session";

interface Props {
  /** Day-over-day price moves (€/MWh, same hour of the day) seen so far this session. */
  moves: number[];
  side: Side;
  /** limit − reference. A buy fills if the move is ≤ this, a sell if it is ≥ this. */
  threshold: number;
}

/**
 * Makes "would this fill?" visible. A bid is "reference + offset", so it fills when the
 * price moves from yesterday by less (buy) or more (sell) than the offset. We count how
 * often that happened day over day in the prices seen so far, so the number is always real.
 */
export function FillMeter({ moves, side, threshold }: Props) {
  const sampleSize = moves.length;

  if (sampleSize < 24) {
    return (
      <div className="mt-3 bg-surface-2 p-3">
        <p className="text-xs text-muted-foreground">
          Not enough price history yet to show fill odds. This fills in as you trade more days.
        </p>
      </div>
    );
  }

  const min = Math.min(...moves);
  const max = Math.max(...moves);
  const span = Math.max(1, max - min);
  const clamp = (v: number) => Math.min(100, Math.max(0, v));
  const limitPct = clamp(((threshold - min) / span) * 100);

  const wouldFill = moves.filter((m) => (side === "buy" ? m <= threshold : m >= threshold)).length;
  const fillPct = Math.round((wouldFill / sampleSize) * 100);

  const zoneStyle =
    side === "buy"
      ? { left: 0, width: `${limitPct}%` }
      : { left: `${limitPct}%`, width: `${100 - limitPct}%` };

  const accent = side === "buy" ? "bg-amber/40" : "bg-teal/40";
  const markerColor = side === "buy" ? "bg-amber" : "bg-teal";
  const fmt = (v: number) => `${v > 0 ? "+" : ""}€${v.toFixed(0)}`;

  return (
    <div className="mt-3 bg-surface-2 p-3">
      <div className="relative mb-2 h-2 bg-border">
        <div className={`absolute inset-y-0 ${accent}`} style={zoneStyle} />
        <div className={`absolute inset-y-0 w-0.5 ${markerColor}`} style={{ left: `${limitPct}%` }} />
      </div>
      <div className="tabular mb-1.5 flex items-center justify-between text-[10px] text-muted-foreground">
        <span>{fmt(min)}</span>
        <span>day-over-day move</span>
        <span>{fmt(max)}</span>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        <span className="tabular text-teal">{fillPct}%</span> of the {sampleSize} hourly moves seen so far
        (price vs the same hour the day before) would have filled this bid.{" "}
        {fillPct < 25
          ? "That's a tight limit: great price if it clears, but it often won't."
          : fillPct > 75
          ? "That's a loose limit: it'll clear almost every time, at a weaker price."
          : "A reasonable middle ground."}
      </p>
    </div>
  );
}
