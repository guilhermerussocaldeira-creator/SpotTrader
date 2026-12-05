import { beforeEach, expect, test } from "bun:test";
import { useSession } from "../src/store/session";
import { MARGIN_PER_MWH, MAX_ORDER_MWH, availableMwh, openVolume } from "../src/lib/risk";
import { reviewSession } from "../src/lib/review";

const st = useSession as any;
const flat = (v: number) => Array(24).fill(v);
const order = (o: any) => ({ id: o.id, dayNumber: 1, hour: 10, volumeMwh: 10, side: "buy", orderType: "limit", limitPrice: 100, referencePrice: 100, aggressiveness: 0, status: "open", ...o });

/** Runs one trading day: yesterday's price is 100 everywhere, `px` is where the market clears. */
function settle(px: number, orders: any[], balance = 25000) {
  const day = { dayNumber: 1, referencePrices: flat(100), forecast: { wind: 50, solar: 50, temp: 15, isWeekend: false } };
  st.setState({
    session: {
      id: "t", status: "trading", currentDay: 1, balance, startingCapital: balance,
      days: [{ ...day, dayNumber: 0 }, day], realPrices: { 1: flat(px) }, realDates: ["2026-01-01", "2026-01-02"],
      priorDayPrices: flat(100), positions: orders.map(order),
    },
  });
  st.getState().closeGate();
  const s = st.getState().session;
  return { s, byId: (id: string) => s.positions.find((p: any) => p.id === id) };
}

beforeEach(() => st.setState({ session: null }));

test("limit buy fills only at or below the limit; sell only at or above", () => {
  const r = settle(95, [order({ id: "b", limitPrice: 95 }), order({ id: "b2", limitPrice: 94 }), order({ id: "s", side: "sell", limitPrice: 95 }), order({ id: "s2", side: "sell", limitPrice: 96 })]);
  expect(r.byId("b").status).toBe("filled");
  expect(r.byId("b2").status).toBe("unfilled");
  expect(r.byId("s").status).toBe("filled");
  expect(r.byId("s2").status).toBe("unfilled");
});

test("P&L sign: buying below the reference and selling above it gains", () => {
  const down = settle(80, [order({ id: "b" }), order({ id: "s", side: "sell", orderType: "market" })]);
  expect(down.byId("b").pnl).toBe(200); // (100-80) * 10
  expect(down.byId("s").pnl).toBe(-200);
  const up = settle(130, [order({ id: "b", orderType: "market" }), order({ id: "s", side: "sell", limitPrice: 120 })]);
  expect(up.byId("b").pnl).toBe(-300);
  expect(up.byId("s").pnl).toBe(300);
});

test("market orders always fill", () => {
  const r = settle(9999, [order({ id: "m", orderType: "market", limitPrice: 0 })]);
  expect(r.byId("m").status).toBe("filled");
});

test("unfilled orders make exactly zero", () => {
  const r = settle(200, [order({ id: "b", limitPrice: 50 })]);
  expect(r.byId("b").pnl).toBe(0);
  expect(r.s.balance).toBe(25000);
});

test("stop-out caps the loss at the margin reserved for the order", () => {
  const r = settle(1000, [order({ id: "m", orderType: "market", volumeMwh: 10 })]); // raw loss 9000, cap 1500
  expect(r.byId("m").pnl).toBe(-10 * MARGIN_PER_MWH);
  expect(r.byId("m").stoppedOut).toBe(true);
  expect(r.s.balance).toBe(25000 - 1500);
});

test("negative prices work: a buy at -5 against a reference of 100 gains 105/MWh", () => {
  const r = settle(-5, [order({ id: "b", orderType: "market" })]);
  expect(r.byId("b").pnl).toBe(1050);
});

test("margin rules", () => {
  expect(availableMwh(25000, 0)).toBe(166);
  expect(availableMwh(25000, 100)).toBe(66);
  expect(availableMwh(100, 0)).toBe(0);
  expect(MAX_ORDER_MWH).toBe(100);
  expect(openVolume([{ dayNumber: 1, status: "open", volumeMwh: 7 }, { dayNumber: 1, status: "filled", volumeMwh: 9 }, { dayNumber: 2, status: "open", volumeMwh: 5 }], 1)).toBe(7);
});

test("session review classifies won / lost / missed / dodged", () => {
  const r = settle(120, [
    order({ id: "won", side: "sell", orderType: "market" }), // +200
    order({ id: "lost", orderType: "market" }), // -200
    order({ id: "missed", side: "sell", limitPrice: 130 }), // unfilled, would have gained 200
    order({ id: "dodged", limitPrice: 90 }), // unfilled, would have lost 200
  ]);
  const rows = reviewSession(r.s).rows;
  const get = (id: string) => rows.find((x) => x.p.id === id)!.outcome;
  expect(get("won")).toBe("won");
  expect(get("lost")).toBe("lost");
  expect(get("missed")).toBe("missed");
  expect(get("dodged")).toBe("dodged");
});
