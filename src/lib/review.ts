import type { Position, Session } from "@/store/session";
import { MARGIN_PER_MWH } from "@/lib/risk";
import { eur } from "@/lib/format";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export type Outcome = "won" | "lost" | "missed" | "dodged" | "flat";

export interface ReviewRow {
  p: Position;
  date?: string;
  weekday?: string;
  gainPerMwh: number; // price move in your favour (buy: reference − settled, sell: settled − reference)
  asIfFilled: number; // result if the order had filled, with the stop-out cap
  neutral: number; // result if the limit had been the reference itself (offset 0)
  weekAgo?: number; // same hour one week before delivery
  outcome: Outcome;
}

export interface Review {
  rows: ReviewRow[];
  insights: string[];
}

const sign = (side: Position["side"]) => (side === "buy" ? 1 : -1);

/** Looks back at every order of a finished session: what happened, and what the alternatives would have been. */
export function reviewSession(s: Session): Review {
  const rows: ReviewRow[] = s.positions
    .filter((p) => p.settledPrice != null)
    .map((p) => {
      const px = p.settledPrice as number;
      const gainPerMwh = (p.referencePrice - px) * sign(p.side);
      const asIfFilled = Math.max(gainPerMwh * p.volumeMwh, -p.volumeMwh * MARGIN_PER_MWH);
      const date = s.realDates?.[p.dayNumber];
      let outcome: Outcome;
      if (p.status === "filled") outcome = (p.pnl ?? 0) > 0 ? "won" : (p.pnl ?? 0) < 0 ? "lost" : "flat";
      else outcome = asIfFilled > 0 ? "missed" : asIfFilled < 0 ? "dodged" : "flat";
      return {
        p,
        date,
        weekday: date ? WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()] : undefined,
        gainPerMwh,
        asIfFilled,
        neutral: Math.max(0, gainPerMwh) * p.volumeMwh,
        weekAgo: s.realWeekAgo?.[p.dayNumber]?.[p.hour],
        outcome,
      };
    })
    .sort((a, b) => a.p.dayNumber - b.p.dayNumber || a.p.hour - b.p.hour);

  const insights: string[] = [];
  if (!rows.length) return { rows, insights: ["You didn't place any orders, so there is nothing to review."] };

  // 1. Direction
  const right = rows.filter((r) => r.gainPerMwh > 0).length;
  insights.push(
    `Direction: the price moved in your favour on ${right} of ${rows.length} orders (buy = price below yesterday's, sell = above it), whether or not they filled.`,
  );

  // 2. Limits: what not filling cost or saved
  const missed = rows.filter((r) => r.outcome === "missed");
  const dodged = rows.filter((r) => r.outcome === "dodged");
  if (missed.length || dodged.length) {
    const parts: string[] = [];
    if (missed.length) parts.push(`${missed.length} unfilled order${missed.length > 1 ? "s" : ""} would have made ${eur(sum(missed.map((r) => r.asIfFilled)))} (limit too tight)`);
    if (dodged.length) parts.push(`${dodged.length} unfilled order${dodged.length > 1 ? "s" : ""} would have lost ${eur(Math.abs(sum(dodged.map((r) => r.asIfFilled))))}, so not filling saved you that`);
    insights.push(`Limits: ${parts.join("; ")}.`);
  }

  // 3a. Market vs limit orders
  const market = rows.filter((r) => r.p.orderType === "market");
  const limits = rows.filter((r) => r.p.orderType !== "market");
  if (market.length && limits.length) {
    const mPnl = sum(market.map((r) => r.p.pnl ?? 0));
    const lPnl = sum(limits.map((r) => r.p.pnl ?? 0));
    insights.push(
      `Order types: ${market.length} market order${market.length > 1 ? "s" : ""} made ${eur(mPnl, { sign: true })} (always filled); ${limits.length} limit order${limits.length > 1 ? "s" : ""} made ${eur(lPnl, { sign: true })} (${limits.filter((r) => r.p.status === "filled").length} filled).`,
    );
  } else if (market.length) {
    const wins = market.filter((r) => (r.p.pnl ?? 0) > 0).length;
    insights.push(`Market orders: all ${market.length} filled, ${wins} made money. With no limit to protect you, the result depends only on calling the direction.`);
  }

  // 3b. Offsets vs neutral limits (limit orders only)
  const limitRows = limits;
  const actual = sum(limitRows.filter((r) => r.p.status === "filled").map((r) => r.p.pnl ?? 0));
  const neutral = sum(limitRows.map((r) => r.neutral));
  const filledAggressive = limitRows.filter((r) => r.p.status === "filled" && r.p.aggressiveness !== 0);
  if (filledAggressive.length && Math.abs(neutral - actual) > 0.005) {
    insights.push(
      `Offsets: with a limit equal to the reference on every limit order you would have made ${eur(neutral)}; you made ${eur(actual, { sign: true })}. The difference is what your offsets cost (aggressive) or earned (conservative) in fills.`,
    );
  }

  // 4. Biggest loss
  const worst = rows.filter((r) => r.p.status === "filled" && (r.p.pnl ?? 0) < 0).sort((a, b) => (a.p.pnl ?? 0) - (b.p.pnl ?? 0))[0];
  if (worst) {
    const { p } = worst;
    const when = `D${p.dayNumber}${worst.weekday ? ` ${worst.weekday}` : ""} ${String(p.hour).padStart(2, "0")}:00`;
    const worstSign = worst.gainPerMwh < 0 ? "against" : "for";
    let line = `Biggest loss: ${when} ${p.side.toUpperCase()} ${p.volumeMwh} MWh. It cleared at ${eur(p.settledPrice as number)} against a reference of ${eur(p.referencePrice)}, ${eur(Math.abs(worst.gainPerMwh))}/MWh ${worstSign} you`;
    const slack = (p.limitPrice - p.referencePrice) * sign(p.side); // how far on the wrong side of the reference the limit still allowed a fill
    if (slack > 0) line += `; your limit let it fill up to ${eur(slack, { decimals: 0 })} on the wrong side of the reference`;
    line += ".";
    if (worst.weekAgo != null) {
      const better = Math.abs(worst.weekAgo - (p.settledPrice as number)) < Math.abs(p.referencePrice - (p.settledPrice as number));
      line += ` The same hour a week earlier was ${eur(worst.weekAgo)}, ${better ? "a better guide than yesterday's price here" : "no better a guide than yesterday's price"}.`;
    }
    insights.push(line);
  }
  return { rows, insights };
}

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
