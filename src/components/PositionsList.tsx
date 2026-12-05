import { X } from "lucide-react";
import { useSession } from "@/store/session";

export function PositionsList({ dayNumber }: { dayNumber: number }) {
  const positions = useSession((s) => s.session?.positions ?? []);
  const cancel = useSession((s) => s.cancelOrder);
  const today = positions.filter((p) => p.dayNumber === dayNumber);

  if (today.length === 0) {
    return (
      <div className="panel flex h-full min-h-[120px] items-center justify-center p-6 text-xs text-muted-foreground">
        No orders submitted for this day yet.
      </div>
    );
  }

  return (
    <div className="panel">
      <div className="grid grid-cols-[60px_60px_60px_1fr_1fr_28px] gap-2 border-b border-border px-3 py-2 text-[10px] uppercase tracking-widest text-muted-foreground">
        <span>Hour</span>
        <span>Side</span>
        <span>Vol</span>
        <span className="text-right">Ref €</span>
        <span className="text-right">Limit €</span>
        <span />
      </div>
      {today.map((p) => (
        <div
          key={p.id}
          className="grid grid-cols-[60px_60px_60px_1fr_1fr_28px] items-center gap-2 border-b border-border/60 px-3 py-2 text-sm last:border-b-0"
        >
          <span className="tabular">{String(p.hour).padStart(2, "0")}:00</span>
          <span
            className={`text-xs uppercase tracking-widest ${
              p.side === "buy" ? "text-amber" : "text-teal"
            }`}
          >
            {p.side}
          </span>
          <span className="tabular">{p.volumeMwh}</span>
          <span className="tabular text-right text-muted-foreground">
            {p.referencePrice.toFixed(2)}
          </span>
          <span className="tabular text-right">{p.orderType === "market" ? "market" : p.limitPrice.toFixed(2)}</span>
          <button
            type="button"
            aria-label="Cancel order"
            onClick={() => cancel(p.id)}
            className="text-muted-foreground transition-colors hover:text-destructive"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
