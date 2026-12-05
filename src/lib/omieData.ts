// Real OMIE day-ahead prices, produced daily by .github/workflows/omie-data.yml
// (scripts/fetch-omie.mjs -> public/data/omie/*.json). Prices are hourly averages of the
// 96 quarter-hour auction results, in EUR/MWh.

export type RealMarket = "PT" | "ES";

export interface OmieIndexDay {
  date: string; // YYYY-MM-DD
  resolution: string;
  hours: number;
  hasEs: boolean;
  avgPt: number;
}
interface OmieIndex {
  updatedAt: string;
  days: OmieIndexDay[];
}
interface OmieDayFile {
  date: string;
  hourly: { h: number; pt: number | null; es: number | null }[];
}

/** Daily wind/solar as % of the strongest day seen in the ENTSO-E data (forecast made the day before, and actual). */
export interface DaySignals {
  forecast: { wind: number; solar: number };
  actual: { wind: number; solar: number };
}

export interface RealWindow {
  dates: string[]; // index 0 = reference day (day 0), index n = trading day n
  prices: number[][]; // 24 hourly prices per date
  priorPrices: number[]; // the day before the reference day, for the 48h chart
  signals?: DaySignals[]; // real ENTSO-E wind/solar per date, only when every day of the window has them
  weekAgoPrices?: number[][]; // prices of the same weekday one week before each date (aligned with `prices`)
}

// GitHub raw serves the freshest data (the repo is public); the copy bundled with the build is the fallback.
const SOURCES = [
  "https://raw.githubusercontent.com/guilhermerussocaldeira-creator/SpotTrader/main/public/data/omie",
  "/data/omie",
];

const ENTSOE_SOURCES = [
  "https://raw.githubusercontent.com/guilhermerussocaldeira-creator/SpotTrader/main/public/data/entsoe",
  "/data/entsoe",
];

const cache = new Map<string, unknown>();

async function getJson<T>(file: string, sources: string[] = SOURCES): Promise<T> {
  const key = `${sources[0]}|${file}`;
  if (cache.has(key)) return cache.get(key) as T;
  let lastErr: unknown;
  for (const base of sources) {
    try {
      const res = await fetch(`${base}/${file}`, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`${res.status} ${base}/${file}`);
      const json = (await res.json()) as T;
      cache.set(key, json);
      return json;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("OMIE data unavailable");
}

interface EntsoeIndex {
  peaks?: Record<string, { wind: number; solar: number }>;
  days: { zone: string; date: string; hours: number; hasForecast: boolean; hasActual: boolean }[];
}
interface EntsoeDayFile {
  hours: number;
  hourly: {
    windFc: number | null; solarFc: number | null; windAct: number | null; solarAct: number | null;
  }[];
}

const dailyMean = (rows: EntsoeDayFile["hourly"], key: "windFc" | "solarFc" | "windAct" | "solarAct") => {
  const vals = rows.map((r) => r[key]);
  if (vals.length !== 24 || vals.some((v) => v == null || !Number.isFinite(v))) return null;
  return (vals as number[]).reduce((a, b) => a + b, 0) / 24;
};

/**
 * Real wind/solar (ENTSO-E) for each date, as % of the strongest day in the data.
 * All-or-nothing: if any day is missing or incomplete, returns undefined and the game keeps its simulated signals.
 */
async function loadSignals(market: RealMarket, dates: string[]): Promise<DaySignals[] | undefined> {
  try {
    const idx = await getJson<EntsoeIndex>("index.json", ENTSOE_SOURCES);
    const peak = idx.peaks?.[market];
    if (!peak || !(peak.wind > 0) || !(peak.solar > 0)) return undefined;
    const have = new Set(idx.days.filter((d) => d.zone === market && d.hours === 24 && d.hasForecast && d.hasActual).map((d) => d.date));
    if (!dates.every((d) => have.has(d))) return undefined;
    const files = await Promise.all(dates.map((d) => getJson<EntsoeDayFile>(`${market}-${d}.json`, ENTSOE_SOURCES)));
    const out: DaySignals[] = [];
    for (const f of files) {
      const wf = dailyMean(f.hourly, "windFc"), sf = dailyMean(f.hourly, "solarFc");
      const wa = dailyMean(f.hourly, "windAct"), sa = dailyMean(f.hourly, "solarAct");
      if (wf == null || sf == null || wa == null || sa == null) return undefined;
      const pct = (v: number, p: number) => Math.max(0, Math.min(100, Math.round((v / p) * 100)));
      out.push({
        forecast: { wind: pct(wf, peak.wind), solar: pct(sf, peak.solar) },
        actual: { wind: pct(wa, peak.wind), solar: pct(sa, peak.solar) },
      });
    }
    return out;
  } catch {
    return undefined;
  }
}

const DAY_MS = 86_400_000;
const toMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

/** Picks a random run of `count` consecutive full 24h days and loads their prices. */
export async function loadRealWindow(market: RealMarket, tradingDays: number): Promise<RealWindow> {
  const WEEK = 7;
  const count = tradingDays + 2; // + one reference day + one prior day (chart history)
  const index = await getJson<OmieIndex>("index.json");

  const usable = index.days.filter((d) => d.hours === 24 && (market === "PT" || d.hasEs));
  const set = new Set(usable.map((d) => toMs(d.date)));
  // Prefer windows that also have the 7 days before them (for "same hour last week"); fall back to windows without
  const runOk = (t0: number, n: number) => {
    for (let i = 0; i < n; i++) if (!set.has(t0 + i * DAY_MS)) return false;
    return true;
  };
  const allStarts = usable.map((d) => toMs(d.date));
  const withWeek = allStarts.filter((t0) => runOk(t0 - WEEK * DAY_MS, count + WEEK));
  const without = allStarts.filter((t0) => runOk(t0, count));
  if (!without.length) throw new Error("No run of consecutive OMIE days is available");
  const useWeek = withWeek.length > 0;
  const pool = useWeek ? withWeek : without;

  const start = pool[Math.floor(Math.random() * pool.length)];
  const dates = Array.from({ length: count }, (_, i) => new Date(start + i * DAY_MS).toISOString().slice(0, 10));
  const weekDates = useWeek
    ? Array.from({ length: WEEK }, (_, i) => new Date(start + (i - WEEK) * DAY_MS).toISOString().slice(0, 10))
    : [];

  const readPrices = (f: OmieDayFile) => {
    const arr = f.hourly.map((x) => (market === "PT" ? x.pt : x.es));
    if (arr.length !== 24 || arr.some((v) => v == null || !Number.isFinite(v))) {
      throw new Error(`Incomplete OMIE prices for ${f.date}`);
    }
    return arr as number[];
  };
  const files = await Promise.all([...weekDates, ...dates].map((d) => getJson<OmieDayFile>(`${d}.json`)));
  const all = files.map(readPrices); // [7 week-before days][count window days]
  const prices = all.slice(weekDates.length);
  // prices[k+1] is day k, so the same hour one week earlier is all[k + 1]
  const weekAgoAll = useWeek ? all.slice(1, all.length - WEEK) : undefined;

  const signals = await loadSignals(market, dates);
  return {
    dates: dates.slice(1),
    prices: prices.slice(1),
    priorPrices: prices[0],
    signals: signals?.slice(1),
    weekAgoPrices: weekAgoAll?.slice(0, prices.length - 1),
  };
}

export interface LatestExample {
  date: string; // most recent complete day
  refDate: string; // the day before it
  prices: number[]; // 24 hourly PT prices of `date`
  refPrices: number[]; // 24 hourly PT prices of `refDate`
}

/** The latest complete real day plus the day before it, for the landing page example. */
export async function loadLatestExample(): Promise<LatestExample> {
  const index = await getJson<OmieIndex>("index.json");
  const usable = index.days.filter((d) => d.hours === 24);
  const set = new Set(usable.map((d) => toMs(d.date)));
  const latest = usable
    .map((d) => toMs(d.date))
    .filter((t) => set.has(t - DAY_MS))
    .sort((a, b) => b - a)[0];
  if (latest == null) throw new Error("No complete pair of OMIE days");
  const date = new Date(latest).toISOString().slice(0, 10);
  const refDate = new Date(latest - DAY_MS).toISOString().slice(0, 10);
  const [d, r] = await Promise.all([getJson<OmieDayFile>(`${date}.json`), getJson<OmieDayFile>(`${refDate}.json`)]);
  const toArr = (f: OmieDayFile) => f.hourly.map((x) => x.pt as number);
  const prices = toArr(d), refPrices = toArr(r);
  if (prices.length !== 24 || refPrices.length !== 24 || [...prices, ...refPrices].some((v) => !Number.isFinite(v))) {
    throw new Error("Incomplete example prices");
  }
  return { date, refDate, prices, refPrices };
}
