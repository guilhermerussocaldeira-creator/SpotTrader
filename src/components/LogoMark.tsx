import { Zap } from "lucide-react";

export function LogoMark({ className }: { className?: string }) {
  return (
    <div
      className={`flex h-6 w-6 shrink-0 items-center justify-center border border-amber bg-amber/20 ${className ?? ""}`}
    >
      <Zap className="h-4 w-4 text-amber" fill="currentColor" strokeWidth={2} />
    </div>
  );
}
