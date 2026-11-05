import { test } from "node:test";
import assert from "node:assert/strict";
import {
  usdPrices,
  samePrinting,
  cardSearchParams,
  dailyMarketChange,
  legacyCardIdentity,
  type PokemonCard,
} from "../lib/pokemon";
import { holdings, convert, valuePortfolio } from "../lib/finance";
const card: PokemonCard = {
  id: 789,
  name: "Charizard",
  number: "006",
  total_set_number: "197",
  rarity: "Double Rare",
  image_url: "https://images.pkmnprices.com/cards/789.jpg",
  set: { id: 123, name: "Obsidian Flames" },
  prices: [
    {
      source: "cardmarket",
      currency: "EUR",
      condition: "Near Mint",
      variant: "Holofoil",
      market_price: 200,
      created_at: "2026-11-04T00:00:00Z",
    },
    {
      source: "tcgplayer",
      currency: "USD",
      condition: "Near Mint",
      variant: "Holofoil",
      market_price: 285,
      created_at: "2026-11-04T00:00:00Z",
    },
    {
      source: "tcgplayer",
      currency: "USD",
      condition: "Damaged",
      variant: "Holofoil",
      market_price: 60,
      created_at: "2026-11-04T00:00:00Z",
    },
    {
      source: "tcgplayer",
      currency: "USD",
      condition: "Near Mint",
      variant: "Normal",
      market_price: NaN,
      created_at: "",
    },
  ],
};
test("only finite TCGPlayer USD prices are accepted and exact conditions remain separate", () => {
  const prices = usdPrices(card);
  assert.equal(prices.length, 2);
  assert.equal(prices[0].market_price, 285);
  assert.equal(prices[1].market_price, 60);
  assert.equal(usdPrices({ ...card, prices: [] }).length, 0);
});
test("card name, number and full printed code map to documented search filters", () => {
  assert.equal(cardSearchParams("Pikachu").name, "Pikachu");
  assert.equal(cardSearchParams("004").number, "004");
  const p = cardSearchParams("#006/197", 123);
  assert.equal(p.number, "006");
  assert.equal(p.total_set_number, "197");
  assert.equal(p.set_id, 123);
  assert.equal(p.per_page, 5);
});
test("daily movement requires the exact previous day, not a nearby or missing value", () => {
  assert.equal(
    dailyMarketChange(285, "2026-11-04T00:00:00Z", [
      { date: "2026-11-03", price: 280 },
    ]),
    5,
  );
  assert.equal(
    dailyMarketChange(285, "2026-11-04", [{ date: "2026-11-02", price: 100 }]),
    null,
  );
  assert.equal(dailyMarketChange(285, "2026-11-04", []), null);
});
test("legacy metadata requires name, set and number rather than guessing from a card name", () => {
  assert.deepEqual(legacyCardIdentity("Charizard · Base Set #4", "base1-4"), {
    name: "Charizard",
    set: "Base Set",
    number: "4",
  });
  assert.equal(legacyCardIdentity("Charizard", "base1-4"), null);
});
test("PkmnPrices identity preserves average cost, partial sales and currency conversion", () => {
  const base = {
    asset: "pokemon" as const,
    symbol: "pkmn:789:abcdef",
    name: "Charizard",
    currency: "USD",
    category: "Other",
    description: "",
    date: "2026-11-01",
  };
  const rows = [
    { ...base, id: "one", kind: "buy" as const, quantity: 2, price: 100 },
    {
      ...base,
      id: "two",
      kind: "buy" as const,
      quantity: 1,
      price: 160,
      date: "2026-11-02",
    },
    {
      ...base,
      id: "sale",
      kind: "sell" as const,
      quantity: 1,
      price: 200,
      date: "2026-11-03",
    },
  ];
  const h = holdings(rows, [
    {
      symbol: base.symbol,
      asset: "pokemon",
      price: 285,
      currency: "USD",
      change: 5,
      updated_at: "2026-11-04T00:00:00Z",
    },
  ])[0];
  assert.equal(h.average, 120);
  assert.equal(h.quantity, 2);
  assert.equal(h.realized, 80);
  assert.equal(
    convert(h.quantity * h.quote!.price, "USD", "MYR", { USD: 1, MYR: 4 }),
    2280,
  );
  assert.equal((h.quote!.price - h.average) * h.quantity, 330);
});

test("an unspecified condition or printing remains a real available price without inventing metadata", () => {
  const result = usdPrices({
    ...card,
    prices: [
      {
        source: "tcgplayer",
        currency: "USD",
        condition: null,
        variant: null,
        market_price: 5,
        created_at: "2026-11-04",
      },
    ],
  });
  assert.equal(result.length, 1);
  assert.equal(samePrinting(result[0], { condition: "", variant: "" }), true);
  assert.equal(
    samePrinting(result[0], { condition: "Near Mint", variant: "" }),
    false,
  );
  assert.equal(result[0].condition, null);
  assert.equal(result[0].variant, null);
  assert.equal(cardSearchParams("tcg:89356").tcg_player_id, 89356);
  assert.equal(dailyMarketChange(5, "invalid", []), null);
});
test("dashboard totals include PkmnPrices values and keep cash independent of asset trades", () => {
  const entries = [
    {
      id: "income",
      kind: "income" as const,
      asset: "cash" as const,
      symbol: "",
      name: "",
      quantity: 1,
      price: 1000,
      currency: "MYR",
      date: "2026-11-01",
      category: "Salary",
      description: "",
    },
    {
      id: "pokemon",
      kind: "buy" as const,
      asset: "pokemon" as const,
      symbol: "pkmn:10571:identity",
      name: "Charizard",
      quantity: 2,
      price: 10,
      currency: "USD",
      date: "2026-11-02",
      category: "Other",
      description: "",
    },
  ];
  const values = valuePortfolio(
    entries,
    [
      {
        asset: "pokemon",
        symbol: "pkmn:10571:identity",
        price: 12.44,
        currency: "USD",
        change: null,
        updated_at: "2026-11-04T00:00:00Z",
      },
    ],
    { USD: 1, MYR: 4 },
    "MYR",
  );
  assert.equal(values.totals.cash, 1000);
  assert.equal(values.totals.pokemon, 99.52);
  assert.equal(
    Object.values(values.totals).reduce((a, b) => a + b, 0),
    1099.52,
  );
  assert.deepEqual(values.errors, {});
});
