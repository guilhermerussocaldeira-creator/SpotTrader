#!/usr/bin/env node
// Descarrega previsão (D-1) e valores reais de vento, solar e procura da ENTSO-E para os dias pedidos
// e guarda-os em public/data/entsoe/. Precisa da variável ENTSOE_TOKEN; sem ela sai sem erro.
// Uso:  node scripts/fetch-entsoe.mjs [--days N] [--from AAAA-MM-DD] [--to AAAA-MM-DD] [--zones PT,ES]
import { mkdir, writeFile, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { ZONES, marketDayStartMs, nextIso, apiTime, parseDocument, hourlyFromSeries, WIND_PSR, SOLAR_PSR } from "./entsoe-lib.mjs";

const token = process.env.ENTSOE_TOKEN;
if (!token) {
  console.log("ENTSOE_TOKEN não definido: a saltar a recolha de vento/solar/procura.");
  process.exit(0);
}

const OUT = path.join(process.cwd(), "public", "data", "entsoe");
const args = process.argv.slice(2);
const arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const addDays = (iso, n) => new Date(new Date(iso + "T00:00:00Z").getTime() + n * 86400000).toISOString().slice(0, 10);
const today = new Date().toISOString().slice(0, 10);
const to = arg("--to") ?? addDays(today, 1);
const from = arg("--from") ?? addDays(to, -Number(arg("--days") ?? 3));
const zones = (arg("--zones") ?? "PT,ES").split(",");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(params) {
  const url = `https://web-api.tp.entsoe.eu/api?${new URLSearchParams({ securityToken: token, ...params })}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(75000) });
      const text = await res.text();
      if (res.status === 401) throw Object.assign(new Error("401: token inválido ou ainda sem acesso à API"), { fatal: true });
      if (res.status === 429 || res.status >= 500) { await sleep(2000 * (attempt + 1)); continue; }
      if (res.status === 400 && /No matching data/i.test(text)) return { noData: true, series: [] };
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 160).replace(/\s+/g, " ")}`);
      return parseDocument(text);
    } catch (e) {
      if (e.fatal || attempt === 2) throw e;
      await sleep(1500 * (attempt + 1));
    }
  }
  throw new Error("sem resposta");
}

await mkdir(OUT, { recursive: true });
let ok = 0, partial = 0, failed = 0, skipped = 0, stopped = 0;
const budgetMs = Number(arg("--budget-min") ?? 15) * 60000; // para ao fim deste tempo e guarda o que já tem
const t0 = Date.now();
const fresh = addDays(today, -2); // os últimos dias voltam a ser descarregados (as previsões e os valores reais mudam)
const exists = async (f) => { try { await readFile(f); return true; } catch { return false; } };

async function processDay(zone, iso) {
  const eic = ZONES[zone];
  const file = path.join(OUT, `${zone}-${iso}.json`);
  if (iso < fresh && (await exists(file))) { skipped++; return; }
  if (Date.now() - t0 > budgetMs) { stopped++; return; }
  const start = marketDayStartMs(iso);
  const end = marketDayStartMs(nextIso(iso));
  const win = { periodStart: apiTime(start), periodEnd: apiTime(end) };
  try {
    const [fcGen, fcLoad, actGen, actLoad] = await Promise.all([
      call({ documentType: "A69", processType: "A01", in_Domain: eic, ...win }),
      call({ documentType: "A65", processType: "A01", outBiddingZone_Domain: eic, ...win }),
      call({ documentType: "A75", processType: "A16", in_Domain: eic, ...win }),
      call({ documentType: "A65", processType: "A16", outBiddingZone_Domain: eic, ...win }),
    ]);
    const windFc = hourlyFromSeries(fcGen.series, start, end, { psrs: WIND_PSR });
    const solarFc = hourlyFromSeries(fcGen.series, start, end, { psrs: SOLAR_PSR });
    const loadFc = hourlyFromSeries(fcLoad.series, start, end, { direction: "out" });
    const windAct = hourlyFromSeries(actGen.series, start, end, { psrs: WIND_PSR });
    const solarAct = hourlyFromSeries(actGen.series, start, end, { psrs: SOLAR_PSR });
    const loadAct = hourlyFromSeries(actLoad.series, start, end, { direction: "out" });
    const hours = Math.round((end - start) / 3600000);
    const at = (a, h) => (a ? a[h] : null);
    const hourly = Array.from({ length: hours }, (_, h) => ({
      h, windFc: at(windFc, h), solarFc: at(solarFc, h), loadFc: at(loadFc, h),
      windAct: at(windAct, h), solarAct: at(solarAct, h), loadAct: at(loadAct, h),
    }));
    const hasForecast = !!(windFc && solarFc);
    const hasActual = !!(windAct && solarAct);
    if (!hasForecast && !hasActual) { console.log(`sem dados ${zone} ${iso}`); partial++; return; }
    await writeFile(file, JSON.stringify({ date: iso, zone, unit: "MW", hours, hasForecast, hasActual, hourly }, null, 1) + "\n");
    console.log(`ok ${zone} ${iso} (${hours} h, previsão ${hasForecast ? "sim" : "não"}, real ${hasActual ? "sim" : "não"}) [${Math.round((Date.now() - t0) / 1000)} s]`);
    hasForecast && hasActual ? ok++ : partial++;
  } catch (e) {
    if (e.fatal) { console.error(`ERRO: ${e.message}`); process.exit(1); }
    console.log(`FALHOU ${zone} ${iso}: ${e.message}`);
    failed++;
  }
}

// Tarefas (zona, dia) por ordem do mais recente para o mais antigo, com poucas em paralelo para não sobrecarregar a API
const tasks = [];
for (const zone of zones) {
  if (!ZONES[zone]) { console.log(`Zona desconhecida: ${zone}`); continue; }
  for (let iso = to; iso >= from; iso = addDays(iso, -1)) tasks.push([zone, iso]);
}
console.log(`${tasks.length} dias a tratar (${from} a ${to}, zonas ${zones.join(",")}), tempo máximo ${Math.round(budgetMs / 60000)} min.`);
let next = 0;
await Promise.all(Array.from({ length: 3 }, async () => {
  while (next < tasks.length) { const [zone, iso] = tasks[next++]; await processDay(zone, iso); }
}));
if (stopped) console.log(`Tempo máximo atingido: ${stopped} dias ficaram para a próxima execução.`);

// índice com o que existe em disco
const files = (await readdir(OUT)).filter((f) => /^[A-Z]{2}-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
const days = [];
const peaks = {}; // por zona: maior média diária de vento e solar (MW) vista nos dados; o jogo mostra % desse valor
const mean = (a) => (a.every((v) => v != null) && a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
for (const f of files) {
  const j = JSON.parse(await readFile(path.join(OUT, f), "utf8"));
  days.push({ zone: j.zone, date: j.date, hours: j.hours, hasForecast: j.hasForecast, hasActual: j.hasActual });
  if (j.hours !== 24) continue;
  const pk = (peaks[j.zone] ??= { wind: 0, solar: 0 });
  for (const k of ["wind", "solar"]) {
    for (const src of [`${k}Fc`, `${k}Act`]) {
      const m = mean(j.hourly.map((x) => x[src]));
      if (m != null && m > pk[k]) pk[k] = Math.round(m * 10) / 10;
    }
  }
}
await writeFile(path.join(OUT, "index.json"), JSON.stringify({ updatedAt: new Date().toISOString(), peaks, days }, null, 1) + "\n");
console.log(`Resumo: ${ok} completos, ${partial} parciais, ${failed} falhados, ${skipped} já existiam, ${days.length} ficheiros no índice.`);
process.exit(failed > 0 && ok + partial === 0 ? 1 : 0);
