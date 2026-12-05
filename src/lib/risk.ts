// Margin rule: every MWh of an open order reserves MARGIN_PER_MWH euros of the balance.
// With real OMIE prices the price can move by hundreds of EUR/MWh from one day to the next
// (e.g. 222 -> 2), so without a limit a single order could lose more than the whole account.
export const MARGIN_PER_MWH = 150;
export const MAX_ORDER_MWH = 100;

export interface OrderLike {
  dayNumber: number;
  status: "open" | "filled" | "unfilled";
  volumeMwh: number;
}

export function openVolume(positions: OrderLike[], dayNumber: number): number {
  return positions
    .filter((p) => p.dayNumber === dayNumber && p.status === "open")
    .reduce((sum, p) => sum + p.volumeMwh, 0);
}

/** How many more MWh can still be ordered today, given the balance and what is already open. */
export function availableMwh(balance: number, openMwh: number): number {
  return Math.max(0, Math.floor((balance - openMwh * MARGIN_PER_MWH) / MARGIN_PER_MWH));
}
