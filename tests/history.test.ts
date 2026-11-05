import test from "node:test";
import assert from "node:assert/strict";
import { ledgerHistory } from "../lib/history";
import type { Entry, Quote } from "../lib/finance";
const row = (values: Partial<Entry>): Entry => ({
  id: "one",
  asset: "cash",
  kind: "income",
  date: "2026-11-02",
  created_at: "2026-11-04T15:30:00Z",
  price: 1000,
  quantity: 1,
  currency: "MYR",
  symbol: "",
  name: "",
  category: "Other",
  description: "",
  ...values,
});
const base = {
  rates: { MYR: 1, USD: 0.25 },
  currency: "MYR",
  end: "2026-11-04",
  quotes: [] as Quote[],
};
test("backdated entries land on their transaction day and fill the entire week", () => {
  const data = ledgerHistory({ ...base, entries: [row({})], range: "1W" });
  assert.equal(data.length, 7);
  assert.equal(data[0].date, "2026-10-29");
  assert.equal(data.find((p) => p.date === "2026-11-01")!.cash, 0);
  assert.equal(data.find((p) => p.date === "2026-11-02")!.cash, 1000);
  assert.equal(data.at(-1)!.cash, 1000);
  assert.equal(data.find((p) => p.date === "2026-11-02")!.income, 1000);
  assert.equal(data.at(-1)!.income, 1000);
});
test("day/week/month/year have distinct calendar bounds and prior balances carry in", () => {
  for (const [range, count] of [
    ["1D", 1],
    ["1W", 7],
    ["1M", 30],
    ["3M", 90],
    ["1Y", 365],
  ] as const) {
    const data = ledgerHistory({
      ...base,
      entries: [row({ date: "2025-01-01" })],
      range,
    });
    assert.equal(data.length, count);
    assert.equal(data[0].cash, 1000);
    assert.equal(data.at(-1)!.date, base.end);
  }
});
test("investment balances use buy/sell dates with dated saved quotes, without altering cash", () => {
  const entries = [
    row({}),
    row({
      id: "buy",
      asset: "stocks",
      kind: "buy",
      symbol: "ABC",
      quantity: 10,
      price: 10,
      currency: "USD",
      date: "2026-11-01",
    }),
    row({
      id: "sale",
      asset: "stocks",
      kind: "sell",
      symbol: "ABC",
      quantity: 4,
      price: 20,
      currency: "USD",
      date: "2026-11-03",
    }),
  ];
  const quotes: Quote[] = [
    {
      symbol: "ABC",
      asset: "stocks",
      price: 25,
      currency: "USD",
      change: null,
      updated_at: "2026-11-04T00:00:00Z",
    },
  ];
  const data = ledgerHistory({ ...base, entries, quotes, range: "1W" });
  assert.equal(data.find((p) => p.date === "2026-10-31")!.stocks, 0);
  assert.equal(data.find((p) => p.date === "2026-11-01")!.stocks, 400);
  assert.equal(data.at(-1)!.stocks, 600);
  assert.equal(data.at(-1)!.cash, 1000);
});
test("edits/deletions reconstruct history, all-time retains effective dates, future records stay excluded", () => {
  const entries = [
    row({ date: "2024-11-02" }),
    row({ id: "future", date: "2026-11-05", price: 300 }),
  ];
  const data = ledgerHistory({ ...base, entries, range: "All" });
  assert.equal(data[0].date, "2024-11-02");
  assert.equal(data[0].cash, 0);
  assert.equal(data[0].baseline, true);
  assert.equal(data[1].cash, 1000);
  assert.equal(data.at(-1)!.cash, 1000);
  const edited = ledgerHistory({
    ...base,
    entries: [row({ date: "2026-11-03", price: 700 })],
    range: "1W",
  });
  assert.equal(edited.find((p) => p.date === "2026-11-02")!.cash, 0);
  assert.equal(edited.at(-1)!.cash, 700);
  assert.equal(
    ledgerHistory({ ...base, entries: [], range: "1W" }).at(-1)!.cash,
    0,
  );
});
test("missing historical market prices use purchase cost until an observed quote", () => {
  const entries = [
    row({ asset: "gold", kind: "buy", symbol: "XAU", quantity: 2, price: 100 }),
  ];
  const data = ledgerHistory({ ...base, entries });
  assert.equal(data.at(-1)!.gold, 200);
  const observed = ledgerHistory({
    ...base,
    entries,
    quotes: [
      {
        asset: "gold",
        symbol: "XAU",
        price: 150,
        currency: "MYR",
        change: null,
        updated_at: "2026-11-01T00:00:00Z",
        fetched_at: "2026-11-04T01:00:00Z",
      },
    ],
  });
  assert.equal(observed.find((p) => p.date === "2026-11-02")!.gold, 200);
  assert.equal(observed.at(-1)!.gold, 300);
});

test("all-time and first-entry day begin at zero; later ranges retain carried balances", () => {
  const entries = [row({ date: "2026-11-04" })];
  for (const range of ["All", "1D"]) {
    const points = ledgerHistory({ ...base, entries, range });
    assert.equal(points.length, 2);
    assert.equal(points[0].cash, 0);
    assert.equal(points[1].cash, 1000);
    assert.equal(points[0].date, points[1].date);
    assert.ok(points[0].timestamp < points[1].timestamp);
    assert.equal(
      new Date(points[1].timestamp).toISOString(),
      "2026-11-04T15:59:00.000Z",
    );
  }
  const later = ledgerHistory({
    ...base,
    entries: [row({ date: "2026-11-01" })],
    range: "1D",
  });
  assert.equal(later.length, 1);
  assert.equal(later[0].cash, 1000);
});

test("frozen daily prices and FX survive future refreshes and backdated purchases", () => {
  const entries = [
    row({
      asset: "stocks",
      kind: "buy",
      symbol: "ABC",
      date: "2026-11-01",
      price: 10,
      quantity: 10,
      currency: "USD",
    }),
  ];
  const dailyCloses = [
    {
      day: "2026-11-02",
      quotes: [
        {
          symbol: "ABC",
          asset: "stocks",
          price: 20,
          currency: "USD",
          change: null,
          updated_at: "2026-11-02T15:59:00Z",
        },
      ],
      rates: { USD: 1, MYR: 4 },
      cutoff_at: "2026-11-02T15:59:00Z",
      closed_at: "2026-11-02T15:59:10Z",
      errors: [],
    },
  ];
  const fresh = {
    symbol: "ABC",
    asset: "stocks",
    price: 30,
    currency: "USD",
    change: null,
    updated_at: "2026-11-04T01:00:00Z",
    fetched_at: "2026-11-04T01:00:00Z",
  };
  const data = ledgerHistory({
    ...base,
    entries,
    dailyCloses,
    quotes: [fresh],
  });
  assert.equal(data.find((p) => p.date === "2026-11-01")!.stocks, 400);
  assert.equal(data.find((p) => p.date === "2026-11-02")!.stocks, 800);
  assert.equal(data.find((p) => p.date === "2026-11-03")!.stocks, 800);
  assert.equal(data.at(-1)!.stocks, 1200);
  const changed = ledgerHistory({
    ...base,
    entries,
    dailyCloses,
    rates: { USD: 1, MYR: 5 },
    quotes: [{ ...fresh, price: 50 }],
  });
  assert.equal(changed.find((p) => p.date === "2026-11-02")!.stocks, 800);
  // Backdated additions change historical quantities, never captured prices.
  const more = ledgerHistory({
    ...base,
    entries: [
      ...entries,
      row({
        ...entries[0],
        id: "more",
        date: "2026-11-02",
        quantity: 2,
        price: 15,
      }),
    ],
    dailyCloses,
    quotes: [fresh],
  });
  assert.equal(more.find((p) => p.date === "2026-11-02")!.stocks, 960);
});

test("purchase-cost fallback uses weighted average and average-cost sales", () => {
  const entries = [
    row({
      asset: "gold",
      kind: "buy",
      symbol: "XAU",
      quantity: 2,
      price: 100,
      date: "2026-11-01",
    }),
    row({
      id: "two",
      asset: "gold",
      kind: "buy",
      symbol: "XAU",
      quantity: 2,
      price: 200,
      date: "2026-11-02",
    }),
    row({
      id: "sale",
      asset: "gold",
      kind: "sell",
      symbol: "XAU",
      quantity: 1,
      price: 300,
      date: "2026-11-03",
    }),
  ];
  const points = ledgerHistory({ ...base, entries });
  assert.equal(points.find((p) => p.date === "2026-11-01")!.gold, 200);
  assert.equal(points.find((p) => p.date === "2026-11-02")!.gold, 600);
  assert.equal(points.at(-1)!.gold, 450);
  assert.equal(points.at(-1)!.cash, 0);
});

test("monthly income and expenses carry forward through quiet days and accumulate separately", () => {
  const entries = [
    row({ id: "salary", price: 1200 }),
    row({ id: "food", kind: "expense", date: "2026-11-04", price: 80 }),
    row({ id: "extra", date: "2026-11-10", price: 300 }),
    row({ id: "bill", kind: "expense", date: "2026-11-11", price: 20 }),
  ];
  const points = ledgerHistory({
    ...base,
    entries,
    start: "2026-11-01",
    end: "2026-11-30",
  });
  const at = (date: string) => points.find((p) => p.date === date)!;
  assert.equal(at("2026-11-01").income, 0);
  assert.equal(at("2026-11-02").income, 1200);
  assert.equal(at("2026-11-03").income, 1200);
  assert.equal(at("2026-11-03").expense, 0);
  assert.equal(at("2026-11-09").income, 1200);
  assert.equal(at("2026-11-09").expense, 80);
  assert.equal(at("2026-11-10").income, 1500);
  assert.equal(at("2026-11-30").income, 1500);
  assert.equal(at("2026-11-30").expense, 100);
  assert.equal(at("2026-11-30").cash, 1400);
});

test("monthly cash-flow totals reset across years while lifetime cash carries forward", () => {
  const entries = [
    row({ id: "dec-income", date: "2025-12-10", price: 1200 }),
    row({ id: "dec-expense", kind: "expense", date: "2025-12-20", price: 100 }),
    row({ id: "jan-income", date: "2026-01-03", price: 200 }),
  ];
  const points = ledgerHistory({
    ...base,
    entries,
    range: "1W",
    end: "2026-01-05",
  });
  assert.equal(points[0].date, "2025-12-30");
  assert.equal(points[0].income, 1200);
  assert.equal(points[0].expense, 100);
  for (const p of points.filter((p) =>
    ["2026-01-01", "2026-01-02"].includes(p.date),
  )) {
    assert.equal(p.income, 0);
    assert.equal(p.expense, 0);
    assert.equal(p.cash, 1100);
  }
  assert.equal(points.at(-1)!.income, 200);
  assert.equal(points.at(-1)!.expense, 0);
  assert.equal(points.at(-1)!.cash, 1300);
});

test("every chart range includes earlier month-to-date entries, currencies, and no investment cash flows", () => {
  const entries = [
    row({ id: "salary", date: "2026-11-01", price: 1200 }),
    row({ id: "usd-income", date: "2026-11-02", currency: "USD", price: 10 }),
    row({
      id: "usd-expense",
      kind: "expense",
      date: "2026-11-03",
      currency: "USD",
      price: 2,
    }),
    row({
      id: "buy",
      asset: "stocks",
      kind: "buy",
      symbol: "ABC",
      date: "2026-11-04",
      price: 10,
    }),
    row({
      id: "sell",
      asset: "stocks",
      kind: "sell",
      symbol: "ABC",
      date: "2026-11-05",
      price: 20,
    }),
  ];
  for (const range of ["1D", "1W", "1M", "3M", "1Y", "All"]) {
    const points = ledgerHistory({
      ...base,
      entries,
      range,
      end: "2026-11-20",
    });
    assert.equal(points.at(-1)!.income, 1240, range);
    assert.equal(points.at(-1)!.expense, 8, range);
    assert.equal(points.at(-1)!.cash, 1232, range);
  }
});

test("sparse all-time flows retain month resets and reconstruct backdated edits/deletions without future entries", () => {
  const entries = [
    row({ id: "old", date: "2024-11-02", price: 500 }),
    row({ id: "current", date: "2026-11-01", price: 1200 }),
    row({ id: "expense", kind: "expense", date: "2026-11-02", price: 25 }),
    row({ id: "future", date: "2026-11-04", price: 999 }),
  ];
  const options = { ...base, entries, range: "All", end: "2026-11-03" };
  const points = ledgerHistory(options);
  assert.equal(points[0].baseline, true);
  assert.equal(points[0].income, 0);
  assert.equal(
    points.find((p) => p.date === "2024-11-02" && !p.baseline)!.income,
    500,
  );
  assert.equal(points.find((p) => p.date === "2024-12-01")!.income, 0);
  assert.equal(points.at(-1)!.income, 1200);
  assert.equal(points.at(-1)!.expense, 25);
  const edited = ledgerHistory({
    ...options,
    entries: entries.map((e) =>
      e.id === "current" ? { ...e, price: 800, date: "2026-11-02" } : e,
    ),
  });
  assert.equal(edited.find((p) => p.date === "2026-11-01")!.income, 0);
  assert.equal(edited.at(-1)!.income, 800);
  const deleted = ledgerHistory({
    ...options,
    entries: entries.filter((e) => e.id !== "current"),
  });
  assert.equal(deleted.at(-1)!.income, 0);
  assert.equal(deleted.at(-1)!.expense, 25);
  assert.equal(deleted.at(-1)!.cash, 475);
});
