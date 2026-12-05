import { buildMeritOrder } from "@/lib/market";

export function MeritOrder({
  windPct,
  solarPct,
  hour,
  settledPrice,
  illustrative = false,
}: {
  windPct: number;
  solarPct: number;
  hour: number;
  settledPrice: number;
  illustrative?: boolean;
}) {
  const { blocks, demandMw } = buildMeritOrder(windPct, solarPct, hour);
  const totalCap = blocks.reduce((s, b) => s + b.capacityMw, 0);
  const width = 640;
  const height = 220;
  const maxPrice = 260;

  let x = 0;
  const rects = blocks.map((b) => {
    const w = (b.capacityMw / totalCap) * width;
    const h = ((b.marginalCost + 5) / maxPrice) * height;
    const rect = { ...b, x, w, h, y: height - h };
    x += w;
    return rect;
  });

  const demandX = (demandMw / totalCap) * width;
  const priceY = height - ((Math.max(0, Math.min(maxPrice, settledPrice)) / maxPrice) * height);

  return (
    <div className="panel p-4">
      <div className="mb-2 flex items-baseline justify-between">
        <h4 className="font-display text-sm uppercase tracking-widest text-muted-foreground">
          Merit order · hour {String(hour).padStart(2, "0")}:00
          {illustrative && (
            <span className="ml-2 border border-border px-1.5 py-0.5 text-[9px] normal-case tracking-normal">
              illustrative
            </span>
          )}
        </h4>
        <span className="tabular text-xs text-muted-foreground">
          demand ~ {demandMw.toLocaleString("en-US")} MW
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height + 26}`} className="w-full">
        {rects.map((r) => (
          <g key={r.name}>
            <rect
              x={r.x}
              y={r.y}
              width={r.w - 1}
              height={r.h}
              fill={r.color}
              opacity={0.85}
            />
            <text
              x={Math.max(r.x + r.w / 2, 16)}
              y={r.y - 4}
              textAnchor="middle"
              fontSize="10"
              fontFamily="var(--font-mono)"
              fill="var(--color-muted-foreground)"
            >
              €{r.marginalCost}
            </text>
            <text
              x={Math.max(r.x + r.w / 2, 18)}
              y={height + 14}
              textAnchor="middle"
              fontSize="10"
              fontFamily="var(--font-mono)"
              fill="var(--color-muted-foreground)"
            >
              {r.name}
            </text>
          </g>
        ))}
        {/* demand line */}
        <line
          x1={demandX}
          x2={demandX}
          y1={0}
          y2={height}
          stroke="var(--color-amber)"
          strokeWidth={2}
          strokeDasharray="4 3"
        />
        <text
          x={demandX + 6}
          y={12}
          fontSize="10"
          fontFamily="var(--font-mono)"
          fill="var(--color-amber)"
        >
          demand
        </text>
        {/* cleared price marker */}
        <line
          x1={0}
          x2={width}
          y1={priceY}
          y2={priceY}
          stroke="var(--color-teal)"
          strokeWidth={1}
          strokeDasharray="2 3"
          opacity={0.7}
        />
        <text
          x={4}
          y={priceY - 4}
          fontSize="10"
          fontFamily="var(--font-mono)"
          fill="var(--color-teal)"
        >
          cleared €{settledPrice.toFixed(1)}
        </text>
      </svg>
      <p className="mt-2 text-xs text-muted-foreground">
        Renewables bid at near-zero marginal cost load first; the last plant needed to meet demand sets
        the uniform price for every generator.
      </p>
    </div>
  );
}
