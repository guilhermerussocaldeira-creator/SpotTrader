// Utilitários para a API REST da ENTSO-E Transparency Platform (sem dependências).
export const ZONES = {
  PT: "10YPT-REN------W",
  ES: "10YES-REE------0",
};
const SOLAR = "B16";
const WIND = ["B18", "B19"]; // offshore + onshore

const pad = (n) => String(n).padStart(2, "0");

/** Instante UTC (ms) em que começa o dia `iso` (AAAA-MM-DD) no horário de Madrid/CET, que é o das horas OMIE. */
export function marketDayStartMs(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  for (const offset of [1, 2]) {
    const ms = Date.UTC(y, m - 1, d, 0, 0) - offset * 3600000;
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Madrid", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    }).formatToParts(new Date(ms));
    const g = (t) => Number(parts.find((p) => p.type === t).value);
    if (g("year") === y && g("month") === m && g("day") === d && g("hour") === 0 && g("minute") === 0) return ms;
  }
  throw new Error(`Não consegui calcular o início do dia de mercado ${iso}`);
}

export function nextIso(iso) {
  const t = new Date(iso + "T00:00:00Z").getTime() + 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

/** AAAAMMDDhhmm em UTC, o formato que a API pede. */
export function apiTime(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}`;
}

const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? m[1].trim() : null;
};

function resolutionMs(res) {
  const m = /^PT(\d+)M$/.exec(res || "");
  if (m) return Number(m[1]) * 60000;
  if (res === "PT1H") return 3600000;
  throw new Error(`Resolução desconhecida: ${res}`);
}

/**
 * Lê um documento XML da ENTSO-E e devolve {noData, series}. Cada série tem {psr, direction, points:[{t, v}]}.
 * direction = "in" (geração/previsão na zona) ou "out" (consumo, procura).
 * Curvas A03 (blocos variáveis) são expandidas repetindo o último valor.
 */
export function parseDocument(xml) {
  if (/<Acknowledgement_MarketDocument/.test(xml)) {
    const code = tag(xml, "code");
    if (code === "999") return { noData: true, series: [] };
    throw new Error(`Resposta de erro da ENTSO-E (${code}): ${tag(xml, "text")}`);
  }
  const series = [];
  for (const ts of xml.match(/<TimeSeries>[\s\S]*?<\/TimeSeries>/g) ?? []) {
    const psr = tag(ts, "psrType");
    const direction = /<outBiddingZone_Domain\.mRID/.test(ts) ? "out" : "in";
    const points = [];
    for (const per of ts.match(/<Period>[\s\S]*?<\/Period>/g) ?? []) {
      const start = Date.parse(tag(per, "start"));
      const end = Date.parse(tag(per, "end"));
      const step = resolutionMs(tag(per, "resolution"));
      const slots = Math.round((end - start) / step);
      const vals = new Map();
      for (const p of per.match(/<Point>[\s\S]*?<\/Point>/g) ?? []) {
        vals.set(Number(tag(p, "position")), Number(tag(p, "quantity")));
      }
      let last = null;
      for (let i = 1; i <= slots; i++) {
        if (vals.has(i)) last = vals.get(i);
        if (last != null && Number.isFinite(last)) points.push({ t: start + (i - 1) * step, step, v: last });
      }
    }
    series.push({ psr, direction, points });
  }
  return { noData: false, series };
}

/** Média por hora de mercado (0..n-1) de uma lista de séries, somando tipos de produção distintos. */
export function hourlyFromSeries(series, dayStartMs, dayEndMs, { psrs = null, direction = "in" } = {}) {
  const hours = Math.round((dayEndMs - dayStartMs) / 3600000);
  const byPsr = new Map(); // psr -> Map(hora -> {sum, n})
  for (const s of series) {
    if (s.direction !== direction) continue;
    if (psrs && !psrs.includes(s.psr)) continue;
    const key = s.psr ?? "_";
    if (!byPsr.has(key)) byPsr.set(key, new Map());
    const m = byPsr.get(key);
    // Pontos de séries repetidas para o mesmo tipo sobrepõem-se: ficamos com um valor por instante.
    const perTime = new Map(s.points.map((p) => [p.t, p]));
    for (const p of perTime.values()) {
      const h = Math.floor((p.t - dayStartMs) / 3600000);
      if (h < 0 || h >= hours) continue;
      const cur = m.get(h) ?? { sum: 0, n: 0 };
      cur.sum += p.v; cur.n += 1;
      m.set(h, cur);
    }
  }
  if (byPsr.size === 0) return null;
  const out = [];
  for (let h = 0; h < hours; h++) {
    let total = 0, any = false;
    for (const m of byPsr.values()) {
      const c = m.get(h);
      if (c && c.n) { total += c.sum / c.n; any = true; }
    }
    out.push(any ? Math.round(total * 10) / 10 : null);
  }
  return out;
}

export const WIND_PSR = WIND;
export const SOLAR_PSR = [SOLAR];
