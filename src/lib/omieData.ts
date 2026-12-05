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

export interface RealWindow {
  dates: string[]; // index 0 = reference day (day 0), index n = trading day n
  prices: number[][]; // 24 hourly prices per date
  priorPrices: number[]; // the day before the reference day, for the 48h chart
}

// GitHub raw serves the freshest data (the repo is public); the copy bundled with the build is the fallback.
const SOURCES = [
  "https://raw.githubusercontent.com/guilhermerussocaldeira-creator/SpotTrader/main/public/data/omie",
  "/data/omie",
];

const cache = new Map<string, unknown>();

async function getJson<T>(file: string): Promise<T> {
  if (cache.has(file)) return cache.get(file) as T;
  let lastErr: unknown;
  for (const base of SOURCES) {
    try {
      const res = await fetch(`${base}/${file}`, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`${res.status} ${base}/${file}`);
      const json = (await res.json()) as T;
      cache.set(file, json);
      return json;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("OMIE data unavailable");
}

const DAY_MS = 86_400_000;
const toMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

/** Picks a random run of `count` consecutive full 24h days and loads their prices. */
export async function loadRealWindow(market: RealMarket, tradingDays: number): Promise<RealWindow> {
  const count = tradingDays + 2; // + one reference day + one prior day (chart history)
  const index = await getJson<OmieIndex>("index.json");

  const usable = index.days.filter((d) => d.hours === 24 && (market === "PT" || d.hasEs));
  const set = new Set(usable.map((d) => toMs(d.date)));
  const starts = usable.map((d) => toMs(d.date)).filter((t0) => {
    for (let i = 1; i < count; i++) if (!set.has(t0 + i * DAY_MS)) return false;
    return true;
  });
  if (!starts.length) throw new Error("No run of consecutive OMIE days is available");

  const start = starts[Math.floor(Math.random() * starts.length)];
  const dates = Array.from({ length: count }, (_, i) => new Date(start + i * DAY_MS).toISOString().slice(0, 10));

  const files = await Promise.all(dates.map((d) => getJson<OmieDayFile>(`${d}.json`)));
  const prices = files.map((f) => {
    const arr = f.hourly.map((x) => (market === "PT" ? x.pt : x.es));
    if (arr.length !== 24 || arr.some((v) => v == null || !Number.isFinite(v))) {
      throw new Error(`Incomplete OMIE prices for ${f.date}`);
    }
    return arr as number[];
  });
  return { dates: dates.slice(1), prices: prices.slice(1), priorPrices: prices[0] };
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
