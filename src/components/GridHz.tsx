import { useEffect, useState } from "react";

export function GridHz() {
  const [hz, setHz] = useState(50.0);
  useEffect(() => {
    let v = 50.0;
    const id = setInterval(() => {
      v = v + (Math.random() - 0.5) * 0.012;
      // gentle pull to 50
      v = v + (50 - v) * 0.05;
      setHz(v);
    }, 500);
    return () => clearInterval(id);
  }, []);
  const drift = hz - 50;
  const color =
    Math.abs(drift) < 0.01 ? "text-teal" : Math.abs(drift) < 0.03 ? "text-foreground" : "text-amber";
  return (
    <div
      className="flex items-center gap-2 border border-border px-3 py-1.5"
      title="Simulated grid frequency, decorative only. Not a real measurement."
    >
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-teal" />
      <span className="text-[10px] uppercase tracking-widest text-muted-foreground">Grid · sim</span>
      <span className={`tabular text-sm ${color}`}>{hz.toFixed(3)} Hz</span>
    </div>
  );
}
