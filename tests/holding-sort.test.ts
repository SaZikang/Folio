import { test } from "node:test";
import assert from "node:assert/strict";
import {
  sortHoldings,
  holdingSortOptions,
  type HoldingSort,
} from "../lib/holding-sort";
import type { Holding, Entry } from "../lib/finance";

const rows: Holding[] = [
  {
    symbol: "a",
    name: "Alpha",
    asset: "pokemon",
    currency: "USD",
    quantity: 2,
    average: 90,
    realized: 0,
    sales: [],
    quote: {
      symbol: "a",
      price: 100,
      currency: "USD",
      change: null,
      updated_at: "2026-11-05",
    },
  },
  {
    symbol: "b",
    name: "Card 2",
    asset: "pokemon",
    currency: "MYR",
    quantity: 10,
    average: 250,
    realized: 0,
    sales: [],
    quote: {
      symbol: "b",
      price: 200,
      currency: "MYR",
      change: null,
      updated_at: "2026-11-05",
    },
  },
  {
    symbol: "c",
    name: "Card 10",
    asset: "pokemon",
    currency: "EUR",
    quantity: 100,
    average: 0.5,
    realized: 0,
    sales: [],
    quote: {
      symbol: "c",
      price: 1,
      currency: "EUR",
      change: null,
      updated_at: "2026-11-05",
    },
  },
];
const entry = (
  symbol: string,
  created_at: string,
  date = "2026-10-01",
  asset = "pokemon",
  kind = "buy",
): Entry =>
  ({
    id: `${symbol}-${created_at}`,
    symbol,
    name: symbol,
    asset,
    kind,
    created_at,
    date,
    quantity: 1,
    price: 1,
    currency: "USD",
    category: "Other",
    description: "",
  }) as Entry;
const entries = [
  entry("a", "2026-11-03T10:00:00Z", "2026-01-01"),
  entry("b", "2026-11-01T10:00:00Z"),
  entry("c", "2026-11-02T10:00:00Z"),
  entry("b", "2026-11-04T10:00:00Z"),
];
const rates = { USD: 1, MYR: 4, EUR: 0.8 };
const sorted = (order: HoldingSort, list = rows) =>
  sortHoldings(list, entries, order, "MYR", rates).map((h) => h.symbol);

test("all holding sort choices order prices, values, quantities, names and gains in both directions", () => {
  const expected: Record<HoldingSort, string[]> = {
    "price-desc": ["a", "b", "c"],
    "price-asc": ["c", "b", "a"],
    "value-desc": ["b", "a", "c"],
    "value-asc": ["c", "a", "b"],
    "quantity-desc": ["c", "b", "a"],
    "quantity-asc": ["a", "b", "c"],
    "gain-desc": ["c", "a", "b"],
    "gain-asc": ["b", "a", "c"],
    "name-asc": ["a", "b", "c"],
    "name-desc": ["c", "b", "a"],
    "added-desc": ["a", "c", "b"],
    "added-asc": ["b", "c", "a"],
  };
  for (const option of holdingSortOptions)
    assert.deepEqual(
      sorted(option.value),
      expected[option.value],
      option.value,
    );
  assert.deepEqual(
    rows.map((h) => h.symbol),
    ["a", "b", "c"],
  );
});

test("date added uses the earliest saved purchase, independently of backdated trade dates, sales and same-symbol assets", () => {
  const data = [
    ...entries,
    entry("b", "2026-10-01T00:00:00Z", "2026-10-01", "stocks"),
    entry("a", "2026-10-01T00:00:00Z", "2026-10-01", "pokemon", "sell"),
  ];
  assert.deepEqual(
    sortHoldings(rows, data, "added-asc", "MYR", rates).map((h) => h.symbol),
    ["b", "c", "a"],
  );
});

test("missing market data and missing FX stay last in both price, value and gain directions", () => {
  const missing = {
    ...rows[0],
    symbol: "missing",
    name: "No price",
    quote: undefined,
  };
  const unknownFx = {
    ...rows[0],
    symbol: "fx",
    quote: { ...rows[0].quote!, currency: "JPY" },
  };
  for (const order of [
    "price-asc",
    "price-desc",
    "value-asc",
    "value-desc",
    "gain-asc",
    "gain-desc",
  ] as const) {
    const result = sorted(order, [missing, unknownFx, ...rows]);
    assert.deepEqual(new Set(result.slice(-2)), new Set(["missing", "fx"]));
  }
});

test("sorting works on filtered and empty lists and uses deterministic ties", () => {
  assert.deepEqual(sorted("price-asc", []), []);
  assert.deepEqual(sorted("name-asc", [rows[2]]), ["c"]);
  const tied = [
    { ...rows[0], symbol: "z", name: "Same" },
    { ...rows[0], symbol: "x", name: "Same" },
  ];
  assert.deepEqual(sorted("price-desc", tied), ["x", "z"]);
});
