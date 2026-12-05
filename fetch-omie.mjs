#!/usr/bin/env node
// Descarrega os preços marginais do mercado diário da OMIE e guarda-os em public/data/omie/.
// Uso:  node scripts/fetch-omie.mjs [--days N] [--from AAAA-MM-DD] [--to AAAA-MM-DD]
// Por omissão vai buscar os últimos 3 dias e amanhã (o resultado de D+1 sai por volta das 13h CET).
import { mkdir, readFile, writeFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { parseMarginalPdbc, candidateUrls, ymd } from "./omie-lib.mjs";

const OUT = path.join(process.cwd(), "public", "data", "omie");
const RAW = path.join(process.cwd(), "data", "raw");

const args = process.argv.slice(2);
const arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };

const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
const today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
const to = arg("--to") ? new Date(arg("--to") + "T00:00:00Z") : addDays(today, 1);
const from = arg("--from")
  ? new Date(arg("--from") + "T00:00:00Z")
  : addDays(to, -(Number(arg("--days") ?? 3)));

async function fetchDay(date) {
  const ds = ymd(date);
  let last = "";
  for (const url of candidateUrls(ds)) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": "spottrader-data-pipeline" }, redirect: "follow" });
      if (!res.ok) { last = `${res.status} ${url}`; continue; }
      const text = await res.text();
      if (!/MARGINALPDBC/i.test(text) && !/^\d{4};\d{1,2};\d{1,2};/m.test(text)) { last = `conteúdo inesperado ${url}`; continue; }
      return { text, url };
    } catch (e) { last = `${e.message} ${url}`; }
  }
  return { error: last };
}

await mkdir(OUT, { recursive: true });
await mkdir(RAW, { recursive: true });

let fetched = 0, missing = 0, failed = 0;
for (let d = from; d <= to; d = addDays(d, 1)) {
  const iso = d.toISOString().slice(0, 10);
  const target = path.join(OUT, `${iso}.json`);
  const got = await fetchDay(d);
  if (got.error) {
    // Dias futuros ainda não publicados são normais; qualquer outro dia em falta é um aviso.
    const future = d > today;
    console.log(`${future ? "ainda não publicado" : "FALHOU"} ${iso}: ${got.error}`);
    future ? missing++ : failed++;
    continue;
  }
  try {
    const parsed = parseMarginalPdbc(got.text);
    if (parsed.date !== iso) throw new Error(`data do ficheiro (${parsed.date}) não bate com o pedido (${iso})`);
    await writeFile(path.join(RAW, `marginalpdbc_${ymd(d)}.txt`), got.text);
    await writeFile(target, JSON.stringify({ source: "OMIE marginalpdbc", ...parsed }, null, 1) + "\n");
    console.log(`ok ${iso}: ${parsed.periodCount} períodos (${parsed.resolution})`);
    fetched++;
  } catch (e) {
    console.log(`FALHOU ${iso}: ${e.message}`);
    failed++;
  }
}

// Índice com todos os dias disponíveis (a app lê só isto para saber o que existe).
const files = (await readdir(OUT)).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
const days = [];
for (const f of files) {
  const j = JSON.parse(await readFile(path.join(OUT, f), "utf8"));
  const pt = j.hourly.map((x) => x.pt);
  days.push({ date: j.date, resolution: j.resolution, hours: j.hourly.length, avgPt: Math.round((pt.reduce((a, b) => a + b, 0) / pt.length) * 100) / 100 });
}
await writeFile(path.join(OUT, "index.json"), JSON.stringify({ updatedAt: new Date().toISOString(), days }, null, 1) + "\n");
console.log(`\nresumo: ${fetched} descarregados, ${missing} ainda não publicados, ${failed} falhas, ${days.length} dias no índice`);
if (failed > 0 || (fetched === 0 && days.length === 0)) process.exit(1);
