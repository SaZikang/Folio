import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CurrencyDigits } from "../components/primitives";
import { portfolioSummary } from "../components/page-system";
import { createReportCsv } from "../lib/report-csv";
import { buildReport } from "../lib/report";
import type { Holding, Entry } from "../lib/finance";
import Papa from "papaparse";

test("split-opacity currency preserves the complete localized amount", () => {
  const html = renderToStaticMarkup(
    createElement(CurrencyDigits, { value: -1234.56, currency: "MYR" }),
  );
  const text = html.replace(/<[^>]*>/g, "").replace(/<!--.*?-->/g, "");
  assert.equal(
    text,
    new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: "MYR",
      minimumFractionDigits: 2,
    }).format(-1234.56),
  );
  assert.match(html, /money-decimal/);
});

test("shared asset summaries convert cost and quotes independently and exclude sold-out holdings", () => {
  const holding = {
    asset: "gold",
    symbol: "XAU",
    name: "Gold",
    currency: "USD",
    quantity: 2,
    average: 100,
    realized: 0,
    sales: [],
    quote: {
      asset: "gold",
      symbol: "XAU",
      currency: "USD",
      price: 125,
      change: null,
      updated_at: "2026-12-10T00:00:00Z",
    },
  } satisfies Holding;
  const result = portfolioSummary(
    [holding, { ...holding, symbol: "OLD", quantity: 0 }],
    { USD: 1, MYR: 4 },
    "MYR",
  );
  assert.deepEqual(result, { cost: 800, value: 1000, gain: 200, percent: 25 });
  assert.equal(
    portfolioSummary(
      [{ ...holding, quote: undefined }],
      { USD: 1, MYR: 4 },
      "MYR",
    ).value,
    null,
  );
  assert.equal(portfolioSummary([holding], {}, "MYR").cost, null);
});

test("report CSV includes summary and activity, escapes formulas, and rejects incomplete reports", () => {
  const entry: Entry = {
    id: "one",
    asset: "cash",
    kind: "expense",
    price: 12.5,
    quantity: 1,
    currency: "MYR",
    symbol: "",
    name: "",
    description: '=HYPERLINK("bad")',
    category: "Food",
    date: "2026-12-10",
  };
  const report = buildReport({
    entries: [entry],
    quotes: [],
    rates: {},
    currency: "MYR",
    budgets: [],
    snapshots: [],
    period: "Monthly",
    end: "2026-12-10",
  });
  const csv = createReportCsv(report);
  const rows = Papa.parse<string[]>(csv.replace(/^\uFEFF/, "")).data;
  assert.equal(rows[0][0], "Section");
  assert.equal(rows.at(-1)![4], `'${entry.description}`);
  assert.equal(rows.at(-1)![7], "12.5");
  assert.throws(
    () => createReportCsv({ ...report, issue: "Missing market price" }),
    /Missing market price/,
  );
});

test("CSV totals preserve quantities and normalized investment cost currencies", () => {
  const entry: Entry = {
    id: "gold",
    asset: "gold",
    kind: "buy",
    date: "2026-12-10",
    price: 700,
    currency: "MYR",
    normalized_price: 2000,
    valuation_currency: "USD",
    quantity: 0.1,
    symbol: "XAU",
    name: "Gold",
    category: "Other",
    description: "Gold purchase",
  };
  const report = buildReport({
    entries: [entry],
    quotes: [
      {
        asset: "gold",
        symbol: "XAU",
        price: 2100,
        currency: "USD",
        change: null,
        updated_at: "2026-12-10T00:00:00Z",
      },
    ],
    rates: { USD: 1, MYR: 4 },
    currency: "MYR",
    budgets: [],
    snapshots: [],
    period: "Monthly",
    end: "2026-12-10",
  });
  const rows = Papa.parse<string[]>(
    createReportCsv(report).replace(/^\uFEFF/, ""),
  ).data;
  assert.equal(rows.at(-1)![5], "0.1");
  assert.equal(rows.at(-1)![6], "2000");
  assert.equal(rows.at(-1)![7], "200");
  assert.equal(rows.at(-1)![8], "USD");
  assert.equal(rows.at(-1)![9], "troy oz");
});

test("stock logos use bundled company assets and reject non-ticker input", async () => {
  const { stockLogoSource } = await import("../components/holding-icon");
  const { readFileSync } = await import("node:fs");
  for (const ticker of ["APLD", "IREN", "MU", "NOW", "NVDA", "ORCL", "SOFI"]) {
    const src = stockLogoSource(` ${ticker.toLowerCase()} `);
    assert.equal(src, `/stock-logos/${ticker}.png`);
    assert.deepEqual(
      [...readFileSync(`public${src}`).subarray(0, 8)],
      [137, 80, 78, 71, 13, 10, 26, 10],
    );
  }
  assert.equal(
    stockLogoSource("BRK.B"),
    "https://images.financialmodelingprep.com/symbol/BRK.B.png",
  );
  for (const invalid of ["", "../MU", "https://example.com", "AAPL?key=x"]) {
    assert.equal(stockLogoSource(invalid), null);
  }
  const { HoldingIcon } = await import("../components/holding-icon");
  const html = renderToStaticMarkup(
    createElement(HoldingIcon, {
      holding: { asset: "stocks", symbol: "../MU", name: "Invalid symbol" },
    }),
  );
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /Invalid symbol logo/);
});
