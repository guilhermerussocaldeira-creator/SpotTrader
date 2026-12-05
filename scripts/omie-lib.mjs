// Parser e helpers para os ficheiros de preço marginal do mercado diário da OMIE.
//   marginalpdbcpt_AAAAMMDD.1  -> preço de Portugal (confirmado com ficheiro real: 96 períodos, ponto decimal)
//   marginalpdbc_AAAAMMDD.1    -> preços do sistema ibérico (usado para obter o preço de Espanha, opcional)
// Formato: "MARGINALPDBCPT;" / linhas "AAAA;MM;DD;periodo;precoA;precoB;" / "*"
// Desde 1 Out 2025 o mercado diário tem 96 períodos de 15 min (23/24/25 horas e 92/96/100 períodos nas mudanças de hora).

const num = (s) => Number(String(s).replace(",", "."));

export function parsePriceFile(text) {
  const rows = [];
  for (const raw of text.split(/\r?\n/)) {
    const f = raw.trim().split(";").map((s) => s.trim());
    if (!/^\d{4}$/.test(f[0])) continue; // cabeçalho, linhas de colunas, "*" e linhas vazias
    if (f.length < 6) throw new Error(`Linha de dados incompleta: "${raw.trim()}"`);
    const row = { y: +f[0], m: +f[1], d: +f[2], p: +f[3], a: num(f[4]), b: num(f[5]) };
    if ([row.y, row.m, row.d, row.p, row.a, row.b].some((v) => !Number.isFinite(v))) {
      throw new Error(`Linha inválida: "${raw.trim()}"`);
    }
    rows.push(row);
  }
  if (!rows.length) throw new Error("Ficheiro sem linhas de dados");

  const dates = new Set(rows.map((r) => `${r.y}-${String(r.m).padStart(2, "0")}-${String(r.d).padStart(2, "0")}`));
  if (dates.size !== 1) throw new Error(`O ficheiro tem mais do que um dia: ${[...dates].join(", ")}`);

  const n = rows.length;
  let resolution;
  if ([23, 24, 25].includes(n)) resolution = "hourly";
  else if ([92, 96, 100].includes(n)) resolution = "quarter-hourly";
  else throw new Error(`Número de períodos inesperado (${n}) em ${[...dates][0]}`);

  rows.sort((x, y) => x.p - y.p);
  rows.forEach((r, i) => { if (r.p !== i + 1) throw new Error(`Períodos não consecutivos (esperado ${i + 1}, veio ${r.p})`); });
  return { date: [...dates][0], resolution, periodCount: n, rows: rows.map(({ p, a, b }) => ({ p, a, b })) };
}

const close = (x, y) => Math.abs(x - y) <= 0.005;

// Junta o ficheiro de Portugal (obrigatório) com o do sistema ibérico (opcional) num único dia.
// O preço de Espanha é a coluna do ficheiro ibérico que NÃO coincide com o preço de Portugal;
// se ambas coincidem em todos os períodos (dia sem spread) o preço de Espanha é igual ao de Portugal.
export function buildDay(pt, iberian = null) {
  const periods = pt.rows.map((r) => ({ p: r.p, pt: r.a, es: null }));
  let esSource = "missing";
  if (iberian && iberian.periodCount === pt.periodCount && iberian.date === pt.date) {
    const aMatches = iberian.rows.every((r, i) => close(r.a, periods[i].pt));
    const bMatches = iberian.rows.every((r, i) => close(r.b, periods[i].pt));
    let col = null;
    if (aMatches && bMatches) { col = "b"; esSource = "equal-to-pt"; }
    else if (aMatches) { col = "b"; esSource = "validated"; }
    else if (bMatches) { col = "a"; esSource = "validated"; }
    if (col) iberian.rows.forEach((r, i) => { periods[i].es = r[col]; });
  }

  let hourly;
  if (pt.resolution === "hourly") {
    hourly = periods.map((r) => ({ h: r.p, pt: r.pt, es: r.es }));
  } else {
    hourly = [];
    for (let i = 0; i < periods.length; i += 4) {
      const g = periods.slice(i, i + 4);
      const avg = (k) => (g.some((x) => x[k] == null) ? null : Math.round((g.reduce((s, x) => s + x[k], 0) / g.length) * 100) / 100);
      hourly.push({ h: i / 4 + 1, pt: avg("pt"), es: avg("es") });
    }
  }
  return { date: pt.date, resolution: pt.resolution, periodCount: pt.periodCount, esSource, periods, hourly };
}

export function ymd(date) {
  return date.toISOString().slice(0, 10).replaceAll("-", "");
}

// product: "marginalpdbcpt" (Portugal) ou "marginalpdbc" (ibérico)
export function candidateUrls(product, dateStr /* AAAAMMDD */) {
  const urls = [];
  for (const v of [1, 2, 3]) {
    const f = `${product}_${dateStr}.${v}`;
    for (const lang of ["en", "es", "pt"]) {
      urls.push(`https://www.omie.es/${lang}/file-download?parents%5B0%5D=${product}&filename=${f}`);
    }
  }
  return urls;
}
