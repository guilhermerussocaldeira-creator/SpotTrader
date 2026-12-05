import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";

interface Point {
  label: string;
  price: number | null;
  ref?: number | null;
}

export function PriceChart({ data, height = 260, xInterval = 5 }: { data: Point[]; height?: number; xInterval?: number }) {
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
          <CartesianGrid stroke="oklch(1 0 0 / 6%)" strokeDasharray="0" />
          <XAxis
            dataKey="label"
            tick={{ fill: "var(--color-muted-foreground)", fontFamily: "var(--font-mono)", fontSize: 10 }}
            stroke="var(--color-border)"
            interval={xInterval}
          />
          <YAxis
            tick={{ fill: "var(--color-muted-foreground)", fontFamily: "var(--font-mono)", fontSize: 10 }}
            stroke="var(--color-border)"
            width={44}
            tickFormatter={(v) => `€${v}`}
          />
          <Tooltip
            contentStyle={{
              background: "var(--color-surface-2)",
              border: "1px solid var(--color-border-strong)",
              borderRadius: 0,
              fontFamily: "var(--font-mono)",
              fontSize: 12,
            }}
            labelStyle={{ color: "var(--color-muted-foreground)" }}
            formatter={(v: number | string) => (v == null ? "–" : `€${Number(v).toFixed(2)}`)}
          />
          <ReferenceLine y={0} stroke="oklch(1 0 0 / 20%)" strokeDasharray="2 4" />
          {data.some((p) => p.ref != null) && (
            <Line
              type="monotone"
              dataKey="ref"
              stroke="var(--color-muted-foreground)"
              strokeDasharray="3 3"
              dot={false}
              strokeWidth={1}
              isAnimationActive={false}
              name="reference"
            />
          )}
          <Line
            type="monotone"
            dataKey="price"
            stroke="var(--color-teal)"
            dot={false}
            strokeWidth={2}
            isAnimationActive={false}
            name="settled"
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
