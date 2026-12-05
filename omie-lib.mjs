// Parser e helpers para o ficheiro "marginalpdbc" da OMIE (preço marginal do mercado diário).
// Formato esperado (texto, separado por ';'):
//   MARGINALPDBC;
//   AAAA;MM;DD;periodo;preco_PT;preco_ES;
//   ...
//   *
// Desde 1 Out 2025 o mercado diário tem 96 períodos de 15 min (antes: 24 horas).
// O parser deteta a resolução pelo número de linhas (23/24/25 ou 92/96/100 por causa das mudanças de hora).

export function parseMarginalPdbc(text) {
  const rows = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("*") || /^MARGINALPDBC/i.test(line)) continue;
    const f = line.split(";").map((s) => s.trim()).filter((s, i, a) => !(s === "" && i === a.length - 1));
    if (f.length < 6) continue;
    const [y, m, d, period, pt, es] = f;
    const num = (s) => Number(String(s).replace(",", "."));
    const row = { y: +y, m: +m, d: +d, period: +period, pt: num(pt), es: num(es) };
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

  return { date, resolution, periodCount: n, periods, hourly };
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
