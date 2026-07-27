import { useEffect, useLayoutEffect, useState } from "react";

export interface TourStep {
  ref: React.RefObject<HTMLElement | null>;
  title: string;
  body: string;
  placement?: "bottom" | "top";
}

interface Props {
  steps: TourStep[];
  onDone: () => void;
}

const PAD = 8;
const CARD_H = 220; // safe estimate, only used to keep the card fully on-screen

export function OnboardingTour({ steps, onDone }: Props) {
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);

  const step = steps[stepIndex];

  useLayoutEffect(() => {
    function measure() {
      const el = step?.ref.current;
      if (el) setRect(el.getBoundingClientRect());
    }
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [step]);

  useEffect(() => {
    step?.ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [step]);

  if (!step || !rect) return null;

  const isLast = stepIndex === steps.length - 1;
  const placement = step.placement ?? "bottom";

  // Always compute a top pixel value and clamp it inside the viewport, so a
  // tall highlighted panel (like the order ticket) can never push the card
  // off-screen the way a naive "position right below/above the target" would.
  const desiredTop =
    placement === "bottom" ? rect.bottom + PAD + 8 : rect.top - PAD - 8 - CARD_H;
  const maxTop =
    (typeof window !== "undefined" ? window.innerHeight : 800) - CARD_H - 16;
  const cardTop = Math.min(Math.max(desiredTop, 16), Math.max(16, maxTop));

  return (
    <div className="fixed inset-0 z-50 pointer-events-none">
      {/* Spotlight box: a huge box-shadow dims everything except this rect */}
      <div
        className="absolute border-2 border-amber transition-all duration-300 pointer-events-none"
        style={{
          left: rect.left - PAD,
          top: rect.top - PAD,
          width: rect.width + PAD * 2,
          height: rect.height + PAD * 2,
          boxShadow: "0 0 0 9999px rgba(0,0,0,0.82)",
        }}
      />

      <div
        className="panel-2 absolute w-[calc(100%-32px)] max-w-sm pointer-events-auto"
        style={{
          left: Math.min(
            Math.max(16, rect.left),
            typeof window !== "undefined" ? window.innerWidth - 340 : rect.left
          ),
          top: cardTop,
        }}
      >
        <div className="p-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-widest text-amber tabular">
              {stepIndex + 1} / {steps.length}
            </span>
            <button
              type="button"
              onClick={onDone}
              className="text-[10px] uppercase tracking-widest text-muted-foreground hover:text-foreground"
            >
              Skip tour
            </button>
          </div>
          <h3 className="font-display text-sm uppercase tracking-widest mb-1.5">
            {step.title}
          </h3>
          <p className="text-xs text-muted-foreground leading-relaxed mb-4">{step.body}</p>
          <button
            type="button"
            onClick={() => (isLast ? onDone() : setStepIndex((i) => i + 1))}
            className="w-full border border-amber bg-amber py-2 font-display text-sm uppercase tracking-widest text-amber-foreground transition-opacity hover:opacity-90"
          >
            {isLast ? "Start trading" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
