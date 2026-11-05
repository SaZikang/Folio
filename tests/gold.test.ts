import test from "node:test";
import assert from "node:assert/strict";
import { goldGrams, goldPricePerGram, goldTradeFromGrams } from "../lib/gold";
import { holdings } from "../lib/finance";

test("gram purchases preserve invested cost and use ounce market quotes correctly", () => {
  const trade = goldTradeFromGrams(10, 450);
  assert.ok(Math.abs(trade.quantity * trade.price - 4500) < 1e-9);
  assert.ok(Math.abs(goldGrams(trade.quantity) - 10) < 1e-9);
  assert.ok(Math.abs(goldPricePerGram(trade.price) - 450) < 1e-9);
  const [holding] = holdings(
    [
      {
        id: "buy",
        asset: "gold",
        kind: "buy",
        symbol: "XAU",
        name: "Gold",
        date: "2026-01-01",
        currency: "MYR",
        category: "Other",
        description: "",
        ...trade,
      },
    ],
    [
      {
        asset: "gold",
        symbol: "XAU",
        price: 15551.7384,
        change: null,
        currency: "MYR",
        updated_at: "2026-01-01T00:00:00Z",
      },
    ],
    { MYR: 1 },
  );
  assert.ok(Math.abs(holding.quantity * holding.quote!.price - 5000) < 1e-8);
});

test("gold input rejects invalid quantities or unit prices", () => {
  for (const [grams, price] of [
    [0, 100],
    [-1, 100],
    [1, 0],
    [Infinity, 100],
    [1, NaN],
  ])
    assert.throws(() => goldTradeFromGrams(grams, price));
});
