// Seeded synthetic day-ahead electricity price generator.
// Calibrated loosely to Iberian day-ahead shape.

function xmur3(str: string) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return h >>> 0;
  };
}

export function mulberry32(seedStr: string) {
  const seed = xmur3(seedStr)();
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(rng: () => number) {
  // Box-Muller
  const u = Math.max(1e-9, rng());
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// Hour-of-day shape (peaks 8-10, 19-21, dip midday, trough overnight)
function baseShape(hour: number, isWeekend: boolean): number {
  const morning = 30 * Math.exp(-Math.pow((hour - 9) / 1.6, 2));
  const evening = 42 * Math.exp(-Math.pow((hour - 20) / 1.8, 2));
  const solarDip = -14 * Math.exp(-Math.pow((hour - 14) / 2.2, 2));
  const nightTrough = -12 * Math.exp(-Math.pow((hour - 3) / 2.5, 2));
  const flat = 58;
  const shape = flat + morning + evening + solarDip + nightTrough;
  return isWeekend ? shape * 0.86 - 3 : shape;
}

// Solar generation weight by hour (0..1)
function solarWeight(hour: number): number {
  return Math.max(0, Math.exp(-Math.pow((hour - 13.5) / 3.2, 2)));
}

export interface DayGeneration {
  isWeekend: boolean;
  temperature: number;
  actualWindPct: number;
  actualSolarPct: number;
  forecastWindPct: number;
  forecastSolarPct: number;
  settledPrices: number[]; // length 24
}

export function generateDay(sessionId: string, dayNumber: number): DayGeneration {
  const rng = mulberry32(`${sessionId}::${dayNumber}`);
  const isWeekend = ((dayNumber % 7) === 5 || (dayNumber % 7) === 6);

  const temperature = Math.round(10 + rng() * 22); // 10..32 C
  const actualWindPct = Math.round(clamp(rng() * 100 + gauss(rng) * 10, 5, 98));
  const actualSolarPct = Math.round(clamp(rng() * 100 + gauss(rng) * 8, 5, 98));

  const forecastWindPct = Math.round(clamp(actualWindPct + gauss(rng) * 10, 0, 100));
  const forecastSolarPct = Math.round(clamp(actualSolarPct + gauss(rng) * 8, 0, 100));

  const kWind = 0.32;      // EUR per pct
  const kSolar = 0.55;     // scaled per hour by solar weight
  const settledPrices: number[] = [];
  for (let h = 0; h < 24; h++) {
    const base = baseShape(h, isWeekend);
    const windEffect = -kWind * (actualWindPct - 50);
    const solarEffect = -kSolar * (actualSolarPct - 40) * solarWeight(h);
    const noise = gauss(rng) * 6;
    let p = base + windEffect + solarEffect + noise;
    // Occasional negative price when very high renewables + low demand hour
    if (actualSolarPct > 80 && h >= 11 && h <= 15 && actualWindPct > 60) {
      p -= 25;
    }
    settledPrices.push(round1(p));
  }
  return {
    isWeekend,
    temperature,
    actualWindPct,
    actualSolarPct,
    forecastWindPct,
    forecastSolarPct,
    settledPrices,
  };
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}
function round1(v: number) {
  return Math.round(v * 10) / 10;
}

// Merit order stack for the illustration
export interface MeritBlock {
  name: string;
  color: string;
  capacityMw: number;
  marginalCost: number;
}
export function buildMeritOrder(actualWindPct: number, actualSolarPct: number, hour: number): {
  blocks: MeritBlock[];
  demandMw: number;
  clearedPrice: number;
} {
  const blocks: MeritBlock[] = [
    { name: "Solar", color: "var(--color-amber)", capacityMw: Math.round(12000 * (actualSolarPct / 100) * solarWeight(hour)), marginalCost: 0 },
    { name: "Wind", color: "var(--color-teal)", capacityMw: Math.round(9000 * (actualWindPct / 100)), marginalCost: 5 },
    { name: "Hydro/Nuclear", color: "oklch(0.55 0.08 220)", capacityMw: 8000, marginalCost: 25 },
    { name: "Gas (CCGT)", color: "oklch(0.55 0.05 60)", capacityMw: 10000, marginalCost: 85 },
    { name: "Peaker", color: "oklch(0.55 0.18 25)", capacityMw: 4000, marginalCost: 210 },
  ];
  // Demand shape
  const demandMw = Math.round(18000 + (baseShape(hour, false) - 58) * 220);
  let cum = 0;
  let clearedPrice = blocks[blocks.length - 1].marginalCost;
  for (const b of blocks) {
    cum += b.capacityMw;
    if (cum >= demandMw) {
      clearedPrice = b.marginalCost;
      break;
    }
  }
  return { blocks, demandMw, clearedPrice };
}
