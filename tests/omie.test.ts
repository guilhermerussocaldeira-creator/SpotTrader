import { expect, test } from "bun:test";
// @ts-expect-error plain .mjs without types
import { parsePriceFile, buildDay } from "../scripts/omie-lib.mjs";

const file = (rows: string[]) => ["MARGINALPDBCPT;", ...rows, "*"].join("\n");
const quarter = (a: (p: number) => number, b: (p: number) => number = a) =>
  Array.from({ length: 96 }, (_, i) => `2026;10;09;${i + 1};${a(i + 1).toFixed(2)};${b(i + 1).toFixed(2)};`);

test("parses a 96-period day and averages quarter-hours into hours", () => {
  const day = buildDay(parsePriceFile(file(quarter((p) => Math.ceil(p / 4) * 10))));
  expect(day.resolution).toBe("quarter-hourly");
  expect(day.hourly).toHaveLength(24);
  expect(day.hourly[0].pt).toBe(10);
  expect(day.hourly[23].pt).toBe(240);
});

test("quarter-hour averaging is a real mean", () => {
  const prices = [10, 20, 30, 40];
  const rows = Array.from({ length: 96 }, (_, i) => `2026;10;09;${i + 1};${prices[i % 4]};${prices[i % 4]};`);
  expect(buildDay(parsePriceFile(file(rows))).hourly[5].pt).toBe(25);
});

test("negative prices and decimal commas survive", () => {
  const rows = Array.from({ length: 96 }, (_, i) => `2026;10;09;${i + 1};-0,25;-0,25;`);
  expect(parsePriceFile(file(rows)).rows[0].a).toBe(-0.25);
});

test("accepts 23/25 hour days and 92/100 period days", () => {
  const hourly = (n: number) => Array.from({ length: n }, (_, i) => `2026;03;29;${i + 1};50;50;`);
  expect(parsePriceFile(file(hourly(23))).resolution).toBe("hourly");
  const q = (n: number) => Array.from({ length: n }, (_, i) => `2026;10;25;${i + 1};50;50;`);
  expect(parsePriceFile(file(q(100))).periodCount).toBe(100);
});

test("rejects odd period counts, gaps and mixed days", () => {
  const n = (k: number) => Array.from({ length: k }, (_, i) => `2026;10;09;${i + 1};1;1;`);
  expect(() => parsePriceFile(file(n(50)))).toThrow();
  const gap = n(24); gap.splice(5, 1);
  expect(() => parsePriceFile(file(gap))).toThrow();
  const mixed = n(24); mixed[3] = "2026;10;10;4;1;1;";
  expect(() => parsePriceFile(file(mixed))).toThrow();
  expect(() => parsePriceFile("MARGINALPDBCPT;\n*")).toThrow();
});

test("Spanish price is the iberian column that differs from Portugal", () => {
  const pt = parsePriceFile(file(quarter(() => 100)));
  const ib = parsePriceFile(file(quarter(() => 100, () => 120)));
  const day = buildDay(pt, ib);
  expect(day.esSource).toBe("validated");
  expect(day.hourly[0].es).toBe(120);
});
