import test from "node:test";
import assert from "node:assert/strict";
import {
  accountOverview,
  overviewActivity,
  spendingForecast,
  weeklyAssetChange,
} from "../lib/overview";
import type { Entry, Quote } from "../lib/finance";
import type { DailyClose } from "../lib/history";

const row = (values: Partial<Entry> = {}): Entry => ({
  id: "one",
  asset: "cash",
  kind: "income",
  date: "2026-11-01",
  quantity: 1,
  price: 1000,
  currency: "MYR",
  symbol: "",
  name: "",
  category: "Other",
  description: "",
  ...values,
});
const base = {
  entries: [row()],
  asOf: "2026-12-10",
  currency: "MYR",
  rates: { MYR: 4, USD: 1 },
  availableCash: 1000,
  budgets: [],
};
const week = {
  entries: [row()],
  quotes: [] as Quote[],
  dailyCloses: [] as DailyClose[],
  rates: base.rates,
  currency: "MYR",
  asOf: base.asOf,
  total: 1200,
};

test("total assets include all four account balances and allocation sums to 100%", () => {
  const result = accountOverview(
    { cash: 5000, stocks: 3000, gold: 1500, pokemon: 500 },
    {},
  );
  assert.equal(result.total, 10000);
  assert.deepEqual(
    result.accounts.map((a) => a.percentage),
    [50, 30, 15, 5],
  );
  const missing = accountOverview(
    { cash: 5000, stocks: 0, gold: 1500, pokemon: 500 },
    { stocks: "Missing quote" },
  );
  assert.equal(missing.total, null);
  assert.equal(missing.accounts[1].value, null);
  assert.ok(missing.accounts.every((a) => a.percentage === null));
  assert.ok(
    accountOverview(
      { cash: -500, stocks: 1000, gold: 0, pokemon: 0 },
      {},
    ).accounts.every((a) => a.percentage === null),
  );
});

test("weekly change uses all historical cash and does not reset on the first of the month", () => {
  assert.deepEqual(weeklyAssetChange(week), {
    day: "2026-12-03",
    percentage: 20,
    change: 200,
  });
  assert.equal(
    weeklyAssetChange({ ...week, asOf: "2026-12-03" }).percentage,
    20,
  );
  assert.equal(
    weeklyAssetChange({ ...week, entries: [row({ date: "2026-12-09" })] })
      .percentage,
    null,
  );
  assert.equal(
    weeklyAssetChange({ ...week, entries: [row({ price: 0 })] }).percentage,
    null,
  );
});

test("weekly comparison includes investment prices and historical FX without using future quotes", () => {
  const stock = row({
    asset: "stocks",
    kind: "buy",
    symbol: "ABC",
    currency: "USD",
    quantity: 10,
    price: 5,
  });
  const quote: Quote = {
    asset: "stocks",
    symbol: "ABC",
    price: 10,
    currency: "USD",
    change: null,
    updated_at: "2026-12-03T12:00:00Z",
  };
  const close: DailyClose = {
    day: "2026-12-03",
    cutoff_at: "2026-12-03T15:59:00Z",
    closed_at: "2026-12-03T15:59:01Z",
    errors: [],
    rates: { MYR: 4, USD: 1 },
    quotes: [quote],
  };
  const args = {
    ...week,
    entries: [row(), stock],
    total: 1540,
    dailyCloses: [close],
  };
  assert.equal(weeklyAssetChange(args).percentage, 10);
  assert.equal(
    weeklyAssetChange({
      ...args,
      dailyCloses: [],
      quotes: [{ ...quote, price: 99, fetched_at: "2026-12-10T00:00:00Z" }],
    }).percentage,
    null,
  );
  assert.equal(weeklyAssetChange({ ...week, total: null }).percentage, null);
});

test("forecast uses trailing seven days of expenses, cash only, and remaining calendar days", () => {
  const entries = [
    row(),
    ...Array.from({ length: 7 }, (_, n) =>
      row({
        id: `expense-${n}`,
        kind: "expense",
        price: 100,
        date: `2026-12-${String(n + 4).padStart(2, "0")}`,
      }),
    ),
    row({ id: "old", kind: "expense", price: 900, date: "2026-11-20" }),
    row({ id: "future", kind: "expense", price: 5000, date: "2026-12-11" }),
    row({
      id: "stock",
      asset: "stocks",
      kind: "buy",
      price: 10000,
      date: "2026-12-10",
    }),
  ];
  const result = spendingForecast({
    ...base,
    entries,
    availableCash: 5300,
    budgets: [
      {
        id: "budget",
        user_id: "owner",
        category: "Monthly total",
        amount: 3000,
        currency: "MYR",
      },
    ],
  });
  assert.equal(result.sampleDays, 7);
  assert.equal(result.weeklyExpenses, 700);
  assert.equal(result.dailyAverage, 100);
  assert.equal(result.remainingDays, 21);
  assert.equal(result.projectedSpending, 2100);
  assert.equal(result.remainingCash, 3200);
  assert.equal(result.budgetRemaining, 200);
  assert.equal(result.points[0].balance, 5300);
  assert.equal(result.points.at(-1)!.balance, result.remainingCash);
  assert.equal(result.points.at(-1)!.day, "2026-12-31");
});

test("forecast handles new tracking history, a deficit and month-end without inventing income", () => {
  const result = spendingForecast({
    ...base,
    entries: [
      row({ date: "2026-12-09" }),
      row({ id: "spent", kind: "expense", price: 100, date: "2026-12-10" }),
    ],
    availableCash: 50,
  });
  assert.equal(result.sampleDays, 2);
  assert.equal(result.dailyAverage, 50);
  assert.equal(result.remainingCash, -1000);
  const end = spendingForecast({ ...base, asOf: "2028-02-29" });
  assert.equal(end.remainingDays, 0);
  assert.equal(end.remainingCash, 1000);
  assert.equal(end.points.length, 1);
  assert.equal(spendingForecast({ ...base, entries: [] }).remainingCash, null);
});

test("forecast converts currencies and treats missing FX as unavailable", () => {
  const entries = [
    row(),
    row({ kind: "expense", date: "2026-12-10", price: 175, currency: "USD" }),
  ];
  assert.equal(spendingForecast({ ...base, entries }).weeklyExpenses, 700);
  assert.equal(
    spendingForecast({ ...base, entries, rates: {} }).remainingCash,
    null,
  );
  assert.equal(
    spendingForecast({ ...base, availableCash: null }).remainingCash,
    null,
  );
});

test("homepage activity is current-month only and newest-added first, regardless of transaction date", () => {
  const entries = [
    row({
      id: "saved-later",
      date: "2026-12-01",
      created_at: "2026-12-10T10:00:00Z",
    }),
    row({
      id: "saved-earlier",
      date: "2026-12-10",
      created_at: "2026-12-10T09:00:00Z",
    }),
    row({ id: "past-month", created_at: "2026-12-10T11:00:00Z" }),
    row({ id: "future", date: "2026-12-11" }),
  ];
  assert.deepEqual(
    overviewActivity(entries, base.asOf).map((e) => e.id),
    ["saved-later", "saved-earlier"],
  );
});
