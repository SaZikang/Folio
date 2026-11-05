import { test } from "node:test";
import assert from "node:assert/strict";
import { dailyPerformance } from "../lib/daily-performance";
import type { Holding } from "../lib/finance";
const now = Date.parse("2026-11-04T04:00:00Z");
const holding = (
  change: number | null,
  quantity = 2,
  currency = "USD",
): Holding => ({
  symbol: "ABC",
  name: "Asset",
  asset: "stocks",
  quantity,
  currency,
  average: 5,
  realized: 200,
  sales: [],
  quote: {
    symbol: "ABC",
    asset: "stocks",
    price: 10,
    currency,
    change,
    updated_at: "2026-11-04T03:00:00Z",
  },
});
test("daily P/L sums price changes on current units and weights percentages by prior value", () => {
  const a = holding(2, 2),
    b = holding(-1, 3);
  const result = dailyPerformance([a, b], { USD: 1, MYR: 4 }, "MYR", now)!;
  assert.equal(result.gain, 4);
  assert.ok(Math.abs(result.percent - 100 / 49) < 1e-10);
});
test("daily P/L converts each quote currency and excludes sold-out holdings", () => {
  const result = dailyPerformance(
    [holding(2, 2), holding(-1, 1, "EUR"), holding(null, 0)],
    { USD: 1, EUR: 0.8, MYR: 4 },
    "MYR",
    now,
  )!;
  assert.equal(result.gain, 11);
  assert.equal(dailyPerformance([], {}, "MYR", now)!.gain, 0);
});
test("a missing comparison or stale quote cannot silently reduce a daily total", () => {
  assert.equal(
    dailyPerformance([holding(2), holding(null)], { USD: 1 }, "USD", now),
    null,
  );
  const stale = holding(2);
  stale.quote!.updated_at = "2026-11-02T00:00:00Z";
  assert.equal(dailyPerformance([stale], { USD: 1 }, "USD", now), null);
  const missing = holding(2);
  missing.quote = undefined;
  assert.equal(dailyPerformance([missing], {}, "USD", now), null);
});
test("zero movement is valid, loss stays negative and missing FX is unavailable", () => {
  assert.equal(dailyPerformance([holding(0)], {}, "USD", now)!.gain, 0);
  assert.equal(dailyPerformance([holding(-2)], {}, "USD", now)!.gain, -4);
  assert.throws(
    () => dailyPerformance([holding(2)], {}, "MYR", now),
    /Exchange rate unavailable/,
  );
});
