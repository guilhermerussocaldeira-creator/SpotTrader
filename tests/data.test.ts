import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";

// Guards the committed market data: a bad daily run should fail CI instead of reaching the app.
const dir = "public/data/omie";
const files = existsSync(dir) ? readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)) : [];

test("there is OMIE data", () => expect(files.length).toBeGreaterThan(0));

test("every OMIE day has 23-25 finite hourly PT prices within a sane range", () => {
  for (const f of files) {
    const j = JSON.parse(readFileSync(`${dir}/${f}`, "utf8"));
    expect(j.date).toBe(f.replace(".json", ""));
    expect([23, 24, 25]).toContain(j.hourly.length);
    for (const h of j.hourly) {
      expect(Number.isFinite(h.pt)).toBe(true);
      expect(h.pt).toBeGreaterThan(-500);
      expect(h.pt).toBeLessThan(4000);
    }
  }
});
