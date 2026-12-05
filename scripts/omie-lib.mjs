// Parser e helpers para o ficheiro "marginalpdbc" da OMIE (preço marginal do mercado diário).
// Formato esperado (texto, separado por ';'):
//   MARGINALPDBC;
//   AAAA;MM;DD;periodo;preco_PT;preco_ES;
//   ...
//   *
// Desde 1 Out 2025 o mercado diário tem 96 períodos de 15 min (antes: 24 horas).
// O parser deteta a resolução pelo número de linhas (23/24/25 ou 92/96/100 por causa das mudanças de hora).

export function parseMarginalPdbc(text) {
  // Ficheiros da OMIE podem trazer linhas de cabeçalho/emissão, uma linha de colunas, decimais com vírgula
  // e uma linha final vazia (";;;;"). Só aceitamos como dados as linhas que começam por um ano de 4 dígitos.
  const num = (s) => Number(String(s).replace(",", "."));
  const rows = [];
  let colPt = 4, colEs = 5, orderFromHeader = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const f = line.split(";").map((s) => s.trim());
    if (!/^\d{4}$/.test(f[0])) {
      // Se houver uma linha de colunas que diga qual é PT e qual é ES, usamo-la.
      if (/^a[ñn]o$/i.test(f[0]) || /^year$/i.test(f[0])) {
        const isPt = (c) => /portug/i.test(c) || /PT$/i.test(c);
        const isEs = (c) => /espa/i.test(c) || /ES$/i.test(c);
        const pt = f.findIndex((c, i) => i >= 4 && isPt(c));
        const es = f.findIndex((c, i) => i >= 4 && isEs(c));
        if (pt >= 0 && es >= 0) { colPt = pt; colEs = es; orderFromHeader = true; }
      }
      continue;
    }
    if (f.length < 6) throw new Error(`Linha de dados incompleta no ficheiro OMIE: "${line}"`);
    const row = { y: +f[0], m: +f[1], d: +f[2], period: +f[3], pt: num(f[colPt]), es: num(f[colEs]) };
    if ([row.y, row.m, row.d, row.period, row.pt, row.es].some((v) => !Number.isFinite(v))) {
      throw new Error(`Linha inválida no ficheiro OMIE: "${line}"`);
    }
    rows.push(row);
  }
  if (!rows.length) throw new Error("Ficheiro OMIE sem linhas de dados");

  const dates = new Set(rows.map((r) => `${r.y}-${String(r.m).padStart(2, "0")}-${String(r.d).padStart(2, "0")}`));
  if (dates.size !== 1) throw new Error(`O ficheiro tem mais do que um dia: ${[...dates].join(", ")}`);
  const date = [...dates][0];

  const n = rows.length;
  let resolution;
  if ([23, 24, 25].includes(n)) resolution = "hourly";
  else if ([92, 96, 100].includes(n)) resolution = "quarter-hourly";
  else throw new Error(`Número de períodos inesperado (${n}) em ${date}`);

  rows.sort((a, b) => a.period - b.period);
  const periods = rows.map((r) => ({ p: r.period, pt: r.pt, es: r.es }));

  // Agregação horária (média simples dos 4 quartos de hora), para o jogo atual que é horário.
  let hourly;
  if (resolution === "hourly") {
    hourly = periods.map((r) => ({ h: r.p, pt: r.pt, es: r.es }));
  } else {
    hourly = [];
    for (let i = 0; i < periods.length; i += 4) {
      const g = periods.slice(i, i + 4);
      const avg = (k) => Math.round((g.reduce((s, x) => s + x[k], 0) / g.length) * 100) / 100;
      hourly.push({ h: i / 4 + 1, pt: avg("pt"), es: avg("es") });
    }
  }

  return { date, resolution, periodCount: n, columnOrderFromHeader: orderFromHeader, periods, hourly };
}

export function ymd(date) {
  return date.toISOString().slice(0, 10).replaceAll("-", "");
}

// URLs candidatos (a OMIE já mudou o formato antes, por isso tentamos mais do que um).
export function candidateUrls(dateStr /* AAAAMMDD */) {
  const names = [1, 2, 3].map((v) => `marginalpdbc_${dateStr}.${v}`);
  const urls = [];
  for (const f of names) {
    urls.push(`https://www.omie.es/en/file-download?parents%5B0%5D=marginalpdbc&filename=${f}`);
    urls.push(`https://www.omie.es/es/file-download?parents%5B0%5D=marginalpdbc&filename=${f}`);
  }
  return urls;
}
