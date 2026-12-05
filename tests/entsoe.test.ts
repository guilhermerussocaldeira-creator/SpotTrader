import { expect, test } from "bun:test";
// @ts-expect-error plain .mjs without types
import { parseDocument, hourlyFromSeries, marketDayStartMs, nextIso, apiTime, WIND_PSR, SOLAR_PSR } from "../scripts/entsoe-lib.mjs";

const doc = (series: string) => `<GL_MarketDocument>${series}</GL_MarketDocument>`;
const ts = (psr: string, start: string, end: string, res: string, points: [number, number][], out = false) =>
  `<TimeSeries>${out ? "<outBiddingZone_Domain.mRID>x</outBiddingZone_Domain.mRID>" : ""}<MktPSRType><psrType>${psr}</psrType></MktPSRType>` +
  `<Period><timeInterval><start>${start}</start><end>${end}</end></timeInterval><resolution>${res}</resolution>` +
  points.map(([p, q]) => `<Point><position>${p}</position><quantity>${q}</quantity></Point>`).join("") +
  `</Period></TimeSeries>`;

test("hourly series parse into one point per hour", () => {
  const r = parseDocument(doc(ts("B16", "2026-10-09T22:00Z", "2026-10-10T01:00Z", "PT60M", [[1, 5], [2, 6], [3, 7]])));
  expect(r.noData).toBe(false);
  expect(r.series[0].points.map((p: any) => p.v)).toEqual([5, 6, 7]);
});

test("gaps are forward-filled (curve type A03)", () => {
  const r = parseDocument(doc(ts("B16", "2026-10-09T22:00Z", "2026-10-10T02:00Z", "PT60M", [[1, 10], [3, 30]])));
  expect(r.series[0].points.map((p: any) => p.v)).toEqual([10, 10, 30, 30]);
});

test("acknowledgement 999 means no data, other codes are errors", () => {
  expect(parseDocument("<Acknowledgement_MarketDocument><Reason><code>999</code></Reason></Acknowledgement_MarketDocument>").noData).toBe(true);
  expect(() => parseDocument("<Acknowledgement_MarketDocument><Reason><code>401</code><text>bad token</text></Reason></Acknowledgement_MarketDocument>")).toThrow(/401/);
});

test("quarter-hour points average into hours and wind types add up", () => {
  const start = Date.parse("2026-10-09T22:00Z");
  const q = (v: number[]) => v.map((x, i) => [i + 1, x] as [number, number]);
  const xml = doc(
    ts("B19", "2026-10-09T22:00Z", "2026-10-09T23:00Z", "PT15M", q([10, 20, 30, 40])) +
      ts("B18", "2026-10-09T22:00Z", "2026-10-09T23:00Z", "PT15M", q([5, 5, 5, 5])),
  );
  const wind = hourlyFromSeries(parseDocument(xml).series, start, start + 3600000, { psrs: WIND_PSR });
  expect(wind).toEqual([30]); // 25 onshore + 5 offshore
  expect(hourlyFromSeries(parseDocument(xml).series, start, start + 3600000, { psrs: SOLAR_PSR })).toBeNull();
});

test("load series are 'out' direction and kept apart from generation", () => {
  const r = parseDocument(doc(ts("B16", "2026-10-09T22:00Z", "2026-10-09T23:00Z", "PT60M", [[1, 99]], true)));
  expect(r.series[0].direction).toBe("out");
});

test("market day starts at Madrid midnight in UTC, incl. DST days", () => {
  const len = (iso: string) => (marketDayStartMs(nextIso(iso)) - marketDayStartMs(iso)) / 3600000;
  expect(len("2026-10-09")).toBe(24);
  expect(len("2026-03-29")).toBe(23);
  expect(len("2026-10-25")).toBe(25);
  expect(apiTime(marketDayStartMs("2026-10-09"))).toBe("202610082200"); // CEST = UTC+2
  expect(apiTime(marketDayStartMs("2026-12-05"))).toBe("202612042300"); // CET = UTC+1
});
