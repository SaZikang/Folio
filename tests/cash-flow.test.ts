import test from "node:test";
import assert from "node:assert/strict";
import {
  cashMonth,
  cashBudgetAllowance,
  previousCashMonths,
  newestCashEntries,
  monthlyBudget,
  monthlySpending,
  MONTHLY_BUDGET,
  expenseCategories,
} from "../lib/cash-flow";
import type { Entry } from "../lib/finance";
import type { Budget } from "../lib/models";
import { buildReport } from "../lib/report";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  CashTransactions,
  PreviousCashMonths,
  ExpenseOverview,
} from "../components/cash-flow";

const entry = (changes: Partial<Entry> = {}): Entry => ({
  id: "one",
  asset: "cash",
  kind: "expense",
  date: "2026-10-10",
  created_at: "2026-10-10T10:00:00+00:00",
  sequence: 1,
  price: 1080,
  quantity: 1,
  currency: "MYR",
  category: "Food",
  description: "Lunch",
  name: "",
  symbol: "",
  ...changes,
});
const budget = (changes: Partial<Budget> = {}): Budget => ({
  id: "budget",
  user_id: "owner",
  category: "Food",
  amount: 300,
  currency: "MYR",
  ...changes,
});
const rates = { USD: 1, MYR: 4 };

test("category overview calculates amounts and shares from expenses in one common currency", () => {
  const rows = [
    entry({ price: 0.1 }),
    entry({ price: 0.2 }),
    entry({ id: "travel", category: "Travel", price: 0.3, currency: "USD" }),
    entry({ kind: "income", price: 500 }),
    entry({ asset: "gold", kind: "buy", price: 500 }),
  ];
  const result = expenseCategories(rows, "MYR", rates);
  assert.deepEqual(result, [
    { category: "Travel", amount: 1.2, percentage: 80 },
    { category: "Food", amount: 0.3, percentage: 20 },
  ]);
  assert.deepEqual(expenseCategories([], "MYR", rates), []);
  assert.throws(() => expenseCategories(rows, "EUR", rates), /Exchange rate/);
});

test("expense overview exposes every category's amount and percentage, with no invented empty-state categories", () => {
  const props = {
    entries: [entry({ price: 100 }), entry({ category: "Travel", price: 300 })],
    currency: "MYR",
    rates,
    month: "2026-10",
  };
  const html = renderToStaticMarkup(createElement(ExpenseOverview, props));
  assert.match(html, /Spending by category/);
  assert.match(html, /Food/);
  assert.match(html, /100\.00/);
  assert.match(html, /25\.0/);
  assert.match(html, /Travel/);
  assert.match(html, /300\.00/);
  assert.match(html, /75\.0/);
  const empty = renderToStaticMarkup(
    createElement(ExpenseOverview, { ...props, entries: [] }),
  );
  assert.ok(!empty.includes("Food"));
  assert.ok(!empty.includes("Travel"));
});

test("October keeps 120 net, 1200 income and 1080 expenses while November starts at zero", () => {
  const rows = [entry(), entry({ id: "income", kind: "income", price: 1200 })];
  assert.deepEqual(cashMonth(rows, "2026-11", "MYR", rates, "2026-11-01"), {
    month: "2026-11",
    income: 0,
    expenses: 0,
    net: 0,
    entries: [],
  });
  const [october] = previousCashMonths(rows, "MYR", rates, "2026-11-01");
  assert.equal(october.month, "2026-10");
  assert.equal(october.income, 1200);
  assert.equal(october.expenses, 1080);
  assert.equal(october.net, 120);
  assert.equal(
    october.entries.find((e) => e.id === "one")?.description,
    "Lunch",
  );
  assert.equal(rows.length, 2);
});

test("calendar months cross years, keep empty intervening months and exclude future entries and investments", () => {
  const rows = [
    entry({ date: "2025-12-31", price: 0.1 }),
    entry({ id: "feb", date: "2026-02-01", kind: "income", price: 0.3 }),
    entry({
      id: "stocks",
      date: "2026-02-01",
      asset: "stocks",
      kind: "buy",
      price: 999,
    }),
    entry({ id: "future", date: "2026-02-02", price: 999 }),
  ];
  const current = cashMonth(rows, "2026-02", "MYR", rates, "2026-02-01");
  assert.equal(current.net, 0.3);
  assert.deepEqual(
    current.entries.map((e) => e.id),
    ["feb"],
  );
  const previous = previousCashMonths(rows, "MYR", rates, "2026-02-01");
  assert.deepEqual(
    previous.map((m) => [m.month, m.net]),
    [
      ["2026-01", 0],
      ["2025-12", -0.1],
    ],
  );
});

test("a newly saved backdated transaction appears first in its month, with sequence breaking import timestamp ties", () => {
  const rows = [
    entry({ id: "old", date: "2026-10-29" }),
    entry({
      id: "new",
      date: "2026-10-01",
      created_at: "2026-11-10T00:00:00+00:00",
      sequence: 2,
    }),
    entry({
      id: "newer",
      date: "2026-10-02",
      created_at: "2026-11-10T00:00:00+00:00",
      sequence: 3,
    }),
  ];
  assert.deepEqual(
    newestCashEntries(rows).map((e) => e.id),
    ["newer", "new", "old"],
  );
  assert.deepEqual(
    rows.map((e) => e.id),
    ["old", "new", "newer"],
  );
  assert.equal(
    cashMonth(rows, "2026-11", "MYR", rates, "2026-11-10").entries.length,
    0,
  );
  assert.deepEqual(
    previousCashMonths(rows, "MYR", rates, "2026-11-10")[0].entries.map(
      (e) => e.id,
    ),
    ["newer", "new", "old"],
  );
});

test("archive totals follow backdated edits and deletions, use common-currency amounts and preserve decimal precision", () => {
  const rows = [
    entry({ price: 0.1 }),
    entry({ id: "two", price: 0.2 }),
    entry({ id: "usd", kind: "income", price: 1, currency: "USD" }),
  ];
  assert.equal(cashMonth(rows, "2026-10", "MYR", rates, "2026-11-01").net, 3.7);
  const edited = rows.map((e) => (e.id === "two" ? { ...e, price: 0.4 } : e));
  assert.equal(
    previousCashMonths(edited, "MYR", rates, "2026-11-01")[0].net,
    3.5,
  );
  assert.equal(
    previousCashMonths(
      edited.filter((e) => e.id !== "two"),
      "MYR",
      rates,
      "2026-11-01",
    )[0].net,
    3.9,
  );
  assert.ok(
    Number.isNaN(cashMonth(rows, "2026-10", "EUR", rates, "2026-11-01").net),
  );
});

test("one monthly budget includes every expense category and converts existing limits before combining", () => {
  const combined = monthlyBudget(
    [
      budget(),
      budget({ id: "two", category: "Travel", amount: 50, currency: "USD" }),
    ],
    "MYR",
    rates,
  );
  assert.deepEqual(combined, { amount: 500, currency: "MYR" });
  const rows = [
    entry({ price: 100 }),
    entry({ category: "Travel", price: 25, currency: "USD" }),
    entry({ kind: "income", price: 9999 }),
    entry({ asset: "gold", kind: "buy", price: 9999 }),
  ];
  assert.equal(monthlySpending(rows, "MYR", rates), 200);
  assert.deepEqual(
    monthlyBudget(
      [budget(), budget({ category: MONTHLY_BUDGET, amount: 600 })],
      "MYR",
      rates,
    ),
    { amount: 600, currency: "MYR" },
  );
  assert.equal(monthlyBudget([], "MYR", rates), null);
  assert.throws(() => monthlySpending(rows, "EUR", rates), /Exchange rate/);
});

test("reports count every category against a monthly total while retaining legacy category accounting", () => {
  const result = buildReport({
    period: "Monthly",
    end: "2026-10-31",
    currency: "MYR",
    quotes: [],
    rates,
    snapshots: [],
    entries: [
      entry({ price: 100 }),
      entry({ id: "travel", category: "Travel", price: 50 }),
      entry({ date: "2026-09-01", price: 1000 }),
    ],
    budgets: [budget({ category: MONTHLY_BUDGET }), budget()],
  });
  assert.equal(result.issue, "");
  assert.equal(result.budgets[0].spent, 150);
  assert.equal(result.budgets[1].spent, 100);
});

test("transaction history renders only 10 newest saved rows and offers expansion for the remaining entries", () => {
  const rows = Array.from({ length: 45 }, (_, index) =>
    entry({
      id: String(index),
      sequence: index,
      description: `Receipt ${index}`,
      created_at: "2026-10-31T10:00:00+00:00",
      date: index === 44 ? "2026-10-01" : "2026-10-30",
    }),
  );
  const html = renderToStaticMarkup(
    createElement(CashTransactions, {
      entries: rows,
      currency: "MYR",
      rates,
      edit: () => {},
      remove: () => {},
    }),
  );
  assert.equal((html.match(/aria-label="Edit entry"/g) || []).length, 10);
  assert.ok(html.indexOf("Receipt 44") < html.indexOf("Receipt 43"));
  assert.ok(html.includes("Receipt 35"));
  assert.ok(!html.includes("Receipt 34"));
  assert.match(html, /Show 10 more/);
});

test("previous months show summary totals while their transaction details stay hidden until opened", () => {
  const html = renderToStaticMarkup(
    createElement(PreviousCashMonths, {
      entries: [
        entry({ description: "Hidden old receipt" }),
        entry({ id: "income", kind: "income", price: 1200 }),
      ],
      asOf: "2026-11-01",
      currency: "MYR",
      rates,
      edit: () => {},
      remove: () => {},
    }),
  );
  assert.match(html, /October 2026/);
  assert.match(html, /120\.00/);
  assert.match(html, /1,200\.00/);
  assert.match(html, /1,080\.00/);
  assert.ok(!html.includes("Hidden old receipt"));
  assert.ok(!html.includes("cash-transactions"));
});

test("remaining budget and daily allowance use converted limits and inclusive calendar days", () => {
  const check = (
    amount: number,
    expenses: number,
    asOf: string,
    currency = "MYR",
  ) =>
    cashBudgetAllowance(
      [budget({ category: MONTHLY_BUDGET, amount, currency })],
      expenses,
      "MYR",
      rates,
      asOf,
    );
  assert.deepEqual(check(1000, 400, "2026-12-14"), {
    budget: 1000,
    remaining: 600,
    daily: 600 / 18,
    daysLeft: 18,
  });
  assert.equal(check(1000, 400, "2026-12-31").daily, 600);
  assert.equal(check(1000, 400, "2028-02-28").daysLeft, 2);
  assert.equal(check(1000, 400, "2027-02-28").daysLeft, 1);
  assert.deepEqual(check(100, 125, "2026-12-14"), {
    budget: 100,
    remaining: -25,
    daily: 0,
    daysLeft: 18,
  });
  assert.equal(check(100, 50, "2026-12-14", "USD").remaining, 350);
  assert.equal(
    cashBudgetAllowance([], 400, "MYR", rates, "2026-12-14").daily,
    null,
  );
  assert.equal(check(100, NaN, "2026-12-14").remaining, null);
  assert.equal(check(100, 50, "2026-12-14", "EUR").daily, null);
  assert.equal(check(0, 0, "2026-12-14").daily, 0);
});
