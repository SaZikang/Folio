import test from "node:test";
import assert from "node:assert/strict";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Dashboard from "../components/dashboard";
import { cashMonth } from "../lib/cash-flow";
import type { Entry } from "../lib/finance";

const entry = (changes: Partial<Entry>): Entry => ({
  id: "cash",
  asset: "cash",
  kind: "income",
  date: "2026-12-02",
  price: 1200,
  currency: "MYR",
  quantity: 1,
  symbol: "",
  name: "",
  category: "Other",
  description: "",
  ...changes,
});
const render = (entries: Entry[], errors: Record<string, string> = {}) => {
  const props: ComponentProps<typeof Dashboard> = {
    entries,
    quotes: [],
    holdings: [],
    totals: { cash: 15120, stocks: 0, gold: 0, pokemon: 0 },
    snapshots: [],
    dailyCloses: [],
    budgets: [],
    rates: { USD: 1, MYR: 4 },
    prefs: {
      base_currency: "MYR",
      theme: "light",
      avatar: "orbit",
      onboarded: true,
      timezone: "Asia/Kuala_Lumpur",
      graph_range: "1M",
      graph_ranges: {},
      layout: ["cash"],
      hidden: [],
    },
    monthlyCash: cashMonth(
      entries,
      "2026-12",
      "MYR",
      { USD: 1, MYR: 4 },
      "2026-12-09",
    ),
    asOf: "2026-12-09",
    valuationError: "",
    valuationErrors: errors,
    graphRange: "1M",
    savePrefs: async () => {},
    nav: () => {},
    busy: false,
    addIncome: () => {},
  };
  return renderToStaticMarkup(createElement(Dashboard, props));
};

test("Overview separates all-time account balances from current-month cash flow", () => {
  const html = render([
    entry({ id: "old", date: "2026-11-30", price: 15000 }),
    entry({}),
    entry({ id: "spent", kind: "expense", price: 1080 }),
    entry({ id: "future", date: "2026-12-10", price: 999 }),
  ]);
  assert.match(html, /Monthly net cash: [^"]*120\.00/);
  assert.match(html, /December 2026/);
  assert.match(html, /Total net assets: [^"]*15,120\.00/);
  assert.match(html, /Cash: [^"]*15,120\.00/);
  assert.match(html, /Monthly money in: [^"]*1,200\.00/);
  assert.match(html, /Monthly money out: [^"]*1,080\.00/);
});

test("a fresh month starts at zero and hides the previous month's sparkline, even with missing old FX", () => {
  const html = render([entry({ date: "2026-11-30", currency: "EUR" })], {
    cash: "Old exchange rate unavailable",
  });
  assert.match(html, /Monthly net cash: [^"]*0\.00/);
  assert.match(html, /Add dated entries to see your trend/);
  assert.ok(!/<svg[^>]*class="mini-history"/.test(html));
});

test("missing current-month FX is unavailable rather than a false zero or lifetime fallback", () => {
  const html = render([entry({ currency: "EUR" })], {
    cash: "Exchange rate unavailable",
  });
  assert.match(html, /Monthly net cash: Unavailable/);
  assert.ok(!html.includes("NaN"));
  assert.match(html, /Total net assets: Unavailable/);
  assert.match(html, /Cash: Unavailable/);
});
