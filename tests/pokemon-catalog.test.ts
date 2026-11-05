import { test } from "node:test";
import assert from "node:assert/strict";
import {
  pokemonCatalog,
  searchPokemonCatalog,
  catalogReferenceQuote,
  referenceCheckedAt,
} from "../lib/pokemon-catalog";
import {
  holdings,
  valuePortfolio,
  type Entry,
  type Quote,
} from "../lib/finance";
import { ledgerHistory } from "../lib/history";

test("the four requested products are distinct from API card identities and are searchable by names, aliases and printed code", () => {
  assert.equal(pokemonCatalog.length, 4);
  assert.equal(new Set(pokemonCatalog.map((p) => p.symbol)).size, 4);
  for (const p of pokemonCatalog) {
    assert.ok(p.symbol.startsWith("folio:"));
    assert.equal(searchPokemonCatalog(p.name)[0].symbol, p.symbol);
    assert.ok(p.price > 0);
    assert.ok(p.image.startsWith("https://"));
  }
  for (const term of [
    "052/173",
    "52/173",
    "#052 / 173",
    "mewtwo mew jap",
    "SM12a 052",
  ])
    assert.equal(searchPokemonCatalog(term)[0].number, "052/173");
  assert.match(
    searchPokemonCatalog("putch black booster box")[0].name,
    /Pitch Black/,
  );
  assert.match(
    searchPokemonCatalog("prisnatic evolution etb")[0].name,
    /Prismatic/,
  );
  assert.deepEqual(searchPokemonCatalog("222/173"), []);
  assert.equal(searchPokemonCatalog("etb", 582).length, 1);
  assert.equal(searchPokemonCatalog("052/173", 582).length, 0);
});

test("reference prices retain their source and original observation date without fabricating movement or provider history", () => {
  for (const p of pokemonCatalog) {
    const q = catalogReferenceQuote(p.symbol)!;
    assert.equal(q.price, p.price);
    assert.equal(q.change, null);
    assert.equal(q.updated_at, referenceCheckedAt);
    assert.equal(q.metadata.checked_at, referenceCheckedAt);
    assert.equal(q.metadata.history_status, "reference_only");
    assert.equal(q.metadata.reference_price, true);
    assert.equal(q.metadata.source_url, p.source_url);
    assert.deepEqual(catalogReferenceQuote(p.symbol), q);
  }
  assert.equal(catalogReferenceQuote("folio:sealed:invented"), null);
  assert.equal(catalogReferenceQuote("pkmn:572:abcdef"), null);
});

test("reference holdings preserve weighted costs, partial sales and base-currency portfolio valuation", () => {
  const p = pokemonCatalog[0];
  const row = (
    id: string,
    kind: "buy" | "sell",
    quantity: number,
    price: number,
    date: string,
  ): Entry => ({
    id,
    kind,
    quantity,
    price,
    date,
    symbol: p.symbol,
    asset: "pokemon",
    name: p.name,
    currency: "USD",
    category: "Other",
    description: "",
  });
  const rows = [
    row("a", "buy", 2, 80, "2026-11-01"),
    row("b", "buy", 2, 100, "2026-11-02"),
    row("c", "sell", 1, 110, "2026-11-03"),
  ];
  const quote: Quote = {
    ...catalogReferenceQuote(p.symbol)!,
    symbol: p.symbol,
    asset: "pokemon",
    fetched_at: referenceCheckedAt,
  };
  const h = holdings(rows, [quote])[0];
  assert.equal(h.quantity, 3);
  assert.equal(h.average, 90);
  assert.equal(h.realized, 20);
  const portfolio = valuePortfolio(rows, [quote], { USD: 1, MYR: 4 }, "MYR");
  assert.equal(portfolio.totals.pokemon, 1485.72);
  assert.equal(portfolio.totals.cash, 0);
  assert.deepEqual(portfolio.errors, {});
  const history = ledgerHistory({
    entries: rows,
    quotes: [quote],
    rates: { USD: 1 },
    currency: "USD",
    range: "1W",
    end: "2026-11-05",
  });
  assert.equal(history.find((p) => p.date === "2026-11-02")!.pokemon, 360);
  assert.equal(history.find((p) => p.date === "2026-11-05")!.pokemon, 371.43);
});
