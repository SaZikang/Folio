import test from "node:test";
import assert from "node:assert/strict";
import { holdings, cash, convert, validateEntry, Entry } from "../lib/finance";
const row = (v: Partial<Entry>): Entry => ({
  id: "1",
  kind: "buy",
  asset: "stocks",
  symbol: "IBM",
  name: "IBM",
  quantity: 10,
  price: 100,
  currency: "USD",
  date: "2026-01-01",
  category: "Other",
  description: "",
  ...v,
});
test("weighted average and partial sale retain cost basis", () => {
  const [h] = holdings([
    row({}),
    row({ id: "2", quantity: 10, price: 200, date: "2026-01-02" }),
    row({ id: "3", kind: "sell", quantity: 5, price: 180, date: "2026-01-03" }),
  ]);
  assert.equal(h.quantity, 15);
  assert.equal(h.average, 150);
  assert.equal(h.realized, 150);
});
test("sale before acquisition is rejected", () => {
  assert.throws(() => holdings([row({ kind: "sell" })]), /exceeds/);
});
test("cash excludes all investment buys and sales", () => {
  assert.equal(
    cash(
      [
        row({}),
        row({ kind: "sell", price: 120 }),
        row({ asset: "cash", kind: "income", price: 1000 }),
        row({ asset: "cash", kind: "expense", price: 125 }),
      ],
      "USD",
      { USD: 1 },
    ),
    875,
  );
});
test("currency conversion rejects missing rates", () => {
  assert.equal(convert(100, "USD", "MYR", { USD: 1, MYR: 4.2 }), 420);
  assert.throws(() => convert(100, "USD", "MYR", { USD: 1 }), /unavailable/);
});
test("future dates and invalid amounts rejected", () => {
  assert.throws(() => validateEntry(row({ date: "2999-01-01" })));
  assert.throws(() => validateEntry(row({ price: -1 })));
  assert.throws(() => validateEntry(row({ quantity: NaN })));
});
test("fractional quantities use decimal arithmetic", () => {
  const [h] = holdings([
    row({ quantity: 0.1, price: 1 }),
    row({ quantity: 0.2, price: 1, date: "2026-01-02" }),
    row({ kind: "sell", quantity: 0.3, price: 2, date: "2026-01-03" }),
  ]);
  assert.equal(h.quantity, 0);
  assert.equal(h.realized, 0.3);
});

test("unavailable cash conversion is distinct from a zero balance", async () => {
  const { valuePortfolio } = await import("../lib/finance");
  const result = valuePortfolio(
    [
      row({
        asset: "cash",
        kind: "income",
        currency: "USD",
        price: 100,
        quantity: 1,
      }),
    ],
    [],
    { USD: 1 },
    "MYR",
  );
  assert.match(result.errors.cash, /unavailable/);
  const empty = valuePortfolio([], [], {}, "MYR");
  assert.equal(empty.totals.cash, 0);
  assert.deepEqual(empty.errors, {});
});
test("a missing stock quote does not hide a known cash balance", async () => {
  const { valuePortfolio } = await import("../lib/finance");
  const result = valuePortfolio(
    [
      row({}),
      row({
        id: "cash",
        asset: "cash",
        kind: "income",
        currency: "MYR",
        price: 400,
        quantity: 1,
      }),
    ],
    [],
    { USD: 1, MYR: 4.2 },
    "MYR",
  );
  assert.equal(result.totals.cash, 400);
  assert.equal(result.errors.cash, undefined);
  assert.match(result.errors.stocks, /Refresh IBM/);
});
