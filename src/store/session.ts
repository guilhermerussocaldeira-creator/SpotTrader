import { create } from "zustand";
import { generateDay, type DayGeneration } from "@/lib/market";

export type Side = "buy" | "sell";
export type Market = "PT" | "ES" | "UK";

export interface Position {
  id: string;
  dayNumber: number;
  hour: number;
  volumeMwh: number;
  side: Side;
  limitPrice: number;
  referencePrice: number;
  aggressiveness: number; // -30..+30 (persist for review)
  status: "open" | "filled" | "unfilled";
  settledPrice?: number;
  pnl?: number;
}

export interface DayRecord {
  dayNumber: number;
  forecast: { wind: number; solar: number; temp: number; isWeekend: boolean };
  actual?: { wind: number; solar: number };
  settledPrices?: number[]; // revealed after gate closure
  referencePrices: number[]; // previous day settled
  dayPnl?: number;
  balanceAtClose?: number;
}

export interface Session {
  id: string;
  nickname: string;
  market: Market;
  startingCapital: number;
  balance: number;
  sessionLength: number; // total days
  currentDay: number; // 1..sessionLength, becomes sessionLength+1 when finished
  status: "trading" | "finished";
  days: DayRecord[];
  positions: Position[];
  lastSettledDay?: number;
  dataSource: "omie" | "synthetic";
  realDates?: string[]; // delivery date per day number (index 0 = reference day)
  realPrices?: number[][]; // real hourly prices per day number (index 0 = reference day)
}

interface Store {
  session: Session | null;
  startSession: (opts: {
    nickname: string;
    market: Market;
    startingCapital: number;
    sessionLength: number;
    real?: { dates: string[]; prices: number[][] };
  }) => void;
  clearSession: () => void;
  submitOrder: (order: Omit<Position, "id" | "status" | "referencePrice" | "dayNumber"> & { referencePrice: number }) => void;
  cancelOrder: (id: string) => void;
  closeGate: () => void;
}

function newId() {
  return Math.random().toString(36).slice(2, 10);
}

function buildInitialDay(sessionId: string, dayNumber: number, priorSettled: number[]): DayRecord {
  const gen = generateDay(sessionId, dayNumber);
  return {
    dayNumber,
    forecast: {
      wind: gen.forecastWindPct,
      solar: gen.forecastSolarPct,
      temp: gen.temperature,
      isWeekend: gen.isWeekend,
    },
    referencePrices: priorSettled,
  };
}

export const useSession = create<Store>((set, get) => ({
  session: null,
  startSession: ({ nickname, market, startingCapital, sessionLength, real }) => {
    const id = newId();
    // Synthetic prior day (day 0) provides reference for day 1
    const priorGen = generateDay(id, 0);
    // With real OMIE data, day 0 is the real day before the first trading day
    const priorPrices = real ? real.prices[0] : priorGen.settledPrices;
    const firstDay = buildInitialDay(id, 1, priorPrices);
    // We also need day 0 as a "history" chart entry
    const day0: DayRecord = {
      dayNumber: 0,
      forecast: {
        wind: priorGen.forecastWindPct,
        solar: priorGen.forecastSolarPct,
        temp: priorGen.temperature,
        isWeekend: priorGen.isWeekend,
      },
      actual: { wind: priorGen.actualWindPct, solar: priorGen.actualSolarPct },
      settledPrices: priorPrices,
      referencePrices: priorPrices, // self, not used
      dayPnl: 0,
      balanceAtClose: startingCapital,
    };
    set({
      session: {
        id,
        nickname,
        market,
        startingCapital,
        balance: startingCapital,
        sessionLength,
        currentDay: 1,
        status: "trading",
        days: [day0, firstDay],
        positions: [],
        dataSource: real ? "omie" : "synthetic",
        realDates: real?.dates,
        realPrices: real?.prices,
      },
    });
  },
  clearSession: () => set({ session: null }),
  submitOrder: (order) => {
    const s = get().session;
    if (!s) return;
    const pos: Position = {
      id: newId(),
      dayNumber: s.currentDay,
      hour: order.hour,
      volumeMwh: order.volumeMwh,
      side: order.side,
      limitPrice: order.limitPrice,
      referencePrice: order.referencePrice,
      aggressiveness: order.aggressiveness,
      status: "open",
    };
    set({ session: { ...s, positions: [...s.positions, pos] } });
  },
  cancelOrder: (id) => {
    const s = get().session;
    if (!s) return;
    set({
      session: {
        ...s,
        positions: s.positions.filter((p) => !(p.id === id && p.status === "open")),
      },
    });
  },
  closeGate: () => {
    const s = get().session;
    if (!s || s.status !== "trading") return;
    const today = s.days.find((d) => d.dayNumber === s.currentDay);
    if (!today) return;

    const gen = generateDay(s.id, s.currentDay);
    // Real OMIE prices when available; wind/solar "actuals" stay simulated for now
    const settled = s.realPrices?.[s.currentDay] ?? gen.settledPrices;

    const updatedPositions = s.positions.map((p) => {
      if (p.dayNumber !== s.currentDay || p.status !== "open") return p;
      const px = settled[p.hour];
      let filled = false;
      if (p.side === "buy") filled = px <= p.limitPrice;
      else filled = px >= p.limitPrice;
      if (!filled) return { ...p, status: "unfilled" as const, settledPrice: px, pnl: 0 };
      const pnl = (px - p.referencePrice) * p.volumeMwh * (p.side === "buy" ? 1 : -1);
      return { ...p, status: "filled" as const, settledPrice: px, pnl: Math.round(pnl * 100) / 100 };
    });

    const dayPnl = updatedPositions
      .filter((p) => p.dayNumber === s.currentDay && p.status === "filled")
      .reduce((sum, p) => sum + (p.pnl ?? 0), 0);
    const newBalance = Math.round((s.balance + dayPnl) * 100) / 100;

    const settledDay: DayRecord = {
      ...today,
      actual: { wind: gen.actualWindPct, solar: gen.actualSolarPct },
      settledPrices: settled,
      dayPnl: Math.round(dayPnl * 100) / 100,
      balanceAtClose: newBalance,
    };

    const nextDayNumber = s.currentDay + 1;
    const days = s.days.map((d) => (d.dayNumber === s.currentDay ? settledDay : d));

    if (s.currentDay >= s.sessionLength) {
      set({
        session: {
          ...s,
          balance: newBalance,
          positions: updatedPositions,
          days,
          status: "finished",
          lastSettledDay: s.currentDay,
        },
      });
    } else {
      // Prepare next day
      const nextDay = buildInitialDay(s.id, nextDayNumber, settled);
      set({
        session: {
          ...s,
          balance: newBalance,
          positions: updatedPositions,
          days: [...days, nextDay],
          currentDay: nextDayNumber,
          lastSettledDay: s.currentDay,
        },
      });
    }
  },
}));
