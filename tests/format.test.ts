import { expect, test } from "bun:test";
import { eur } from "../src/lib/format";

test("sign goes before the euro symbol", () => {
  expect(eur(-3460.8)).toBe("−€3,460.80");
  expect(eur(1234.5, { sign: true })).toBe("+€1,234.50");
  expect(eur(10000)).toBe("€10,000.00");
});

test("tiny negatives that round to zero lose the minus sign", () => {
  expect(eur(-0.004)).toBe("€0.00");
  expect(eur(-0.04)).toBe("−€0.04");
});

test("decimals option", () => {
  expect(eur(-1234.5, { decimals: 0 })).toBe("−€1,235");
});
