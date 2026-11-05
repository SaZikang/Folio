import test from "node:test";
import assert from "node:assert/strict";
import { Entry, holdings } from "../lib/finance";
import { buildReport, reportWindow } from "../lib/report";
import { mapImportRows } from "../lib/import";
const entry = (changes: Partial<Entry>): Entry => ({
  id: "a",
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
  sequence: 1,
  ...changes,
});
test("same-day ledger sequence takes precedence over random IDs", () => {
  const h = holdings([
    entry({ id: "a", kind: "sell", sequence: 2, quantity: 5, price: 120 }),
    entry({ id: "z", sequence: 1 }),
  ])[0];
  assert.equal(h.quantity, 5);
  assert.equal(h.realized, 100);
});
test("server-recorded cost conversions stay fixed after FX changes", () => {
  const rows = [
    entry({ valuation_currency: "USD", normalized_price: 100 }),
    entry({
      id: "b",
      sequence: 2,
      currency: "MYR",
      price: 420,
      valuation_currency: "USD",
      normalized_price: 100,
    }),
    entry({
      id: "c",
      sequence: 3,
      kind: "sell",
      quantity: 5,
      price: 120,
      valuation_currency: "USD",
      normalized_price: 120,
    }),
  ];
  const [h] = holdings(rows, [], { USD: 1, MYR: 5 });
  assert.equal(h.average, 100);
  assert.equal(h.quantity, 15);
  assert.equal(h.realized, 100);
  assert.equal(h.sales[0].cost, 500);
});
test("cross-currency purchases combine into one holding", () => {
  const [h, ...rest] = holdings(
    [entry({}), entry({ id: "b", sequence: 2, currency: "MYR", price: 840 })],
    [],
    { USD: 1, MYR: 4.2 },
  );
  assert.equal(rest.length, 0);
  assert.equal(h.quantity, 20);
  assert.equal(h.average, 150);
});
test("weekly report boundaries cross years and monthly bounds honor leap day", () => {
  assert.deepEqual(reportWindow("Weekly", "2026-01-03"), {
    start: "2025-12-28",
    end: "2026-01-03",
  });
  assert.deepEqual(reportWindow("Monthly", "2024-02-29"), {
    start: "2024-02-01",
    end: "2024-02-29",
  });
  assert.throws(() => reportWindow("Daily", "2026-02-30"));
});
test("report filters period income and realized P/L while preserving end holdings", () => {
  const report = buildReport({
    period: "Monthly",
    end: "2026-02-28",
    currency: "USD",
    rates: { USD: 1 },
    budgets: [],
    snapshots: [],
    quotes: [
      {
        asset: "stocks",
        symbol: "IBM",
        price: 140,
        currency: "USD",
        change: 2,
        updated_at: "2026-02-28T12:00:00Z",
      },
    ],
    entries: [
      entry({}),
      entry({
        id: "b",
        kind: "sell",
        date: "2026-01-10",
        quantity: 2,
        price: 110,
        sequence: 2,
      }),
      entry({
        id: "c",
        kind: "sell",
        date: "2026-02-10",
        quantity: 3,
        price: 120,
        sequence: 3,
      }),
      entry({
        id: "d",
        kind: "income",
        asset: "cash",
        date: "2026-01-20",
        price: 500,
        quantity: 1,
      }),
      entry({
        id: "e",
        kind: "income",
        asset: "cash",
        date: "2026-02-20",
        price: 800,
        quantity: 1,
      }),
      entry({
        id: "f",
        kind: "expense",
        asset: "cash",
        date: "2026-02-20",
        price: 100,
        quantity: 1,
      }),
    ],
  });
  assert.equal(report.issue, "");
  assert.equal(report.income, 800);
  assert.equal(report.expenses, 100);
  assert.equal(report.realized, 60);
  assert.equal(report.assets.cash, 1200);
  assert.equal(report.assets.stocks, 700);
  assert.equal(report.total, 1900);
});
test("CSV gold investment derives ounces without accepting a missing stock quantity", () => {
  const gold = mapImportRows(
    [{ cost: "4000", unit: "2000", date: "2026-01-01" }],
    { invested: "cost", price: "unit", date: "date" },
    "gold",
    "USD",
  );
  assert.deepEqual(gold.errors, []);
  assert.equal(gold.rows[0].quantity, 2);
  const stock = mapImportRows(
    [{ symbol: "IBM", price: "100", date: "2026-01-01" }],
    { symbol: "symbol", price: "price", date: "date" },
    "stocks",
    "USD",
  );
  assert.equal(stock.errors.length, 1);
});
test("CSV preview catches oversells and keeps Pokémon default quantity one", () => {
  const sale = mapImportRows(
    [
      {
        ticker: "IBM",
        price: "120",
        date: "2026-01-03",
        kind: "sell",
        qty: "20",
      },
    ],
    {
      symbol: "ticker",
      price: "price",
      date: "date",
      kind: "kind",
      quantity: "qty",
    },
    "stocks",
    "USD",
    [entry({})],
  );
  assert.match(sale.errors[0], /Portfolio validation/);
  const card = mapImportRows(
    [{ id: "base1-4", price: "100", date: "2026-01-03" }],
    { symbol: "id", price: "price", date: "date" },
    "pokemon",
    "USD",
  );
  assert.equal(card.rows[0].quantity, 1);
  assert.equal(card.errors.length, 0);
});
test("missing quotes prevent exporting incomplete report totals", () => {
  const report = buildReport({
    period: "Daily",
    end: "2026-01-01",
    currency: "USD",
    rates: { USD: 1 },
    budgets: [],
    snapshots: [],
    quotes: [],
    entries: [entry({})],
  });
  assert.match(report.issue, /Refresh IBM/);
});

test("stock CSV identifiers are normalized before combining purchases", () => {
  const imported = mapImportRows(
    [{ ticker: "ibm", price: "100", qty: "2", date: "2026-01-03" }],
    { symbol: "ticker", price: "price", quantity: "qty", date: "date" },
    "stocks",
    "USD",
  );
  assert.equal(imported.errors.length, 0);
  assert.equal(imported.rows[0].symbol, "IBM");
});
