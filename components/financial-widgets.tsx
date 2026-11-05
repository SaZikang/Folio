"use client";
import type { DailyClose } from "@/lib/history";
import { dailyPerformance } from "@/lib/daily-performance";
import { ledgerHistory } from "@/lib/history";
import { goldPricePerGram } from "@/lib/gold";
import type { ReactNode } from "react";
import { Entry, Quote, Holding, convert, today } from "@/lib/finance";
import { Chart, Empty, Money, BaseAmount } from "./primitives";
export function Range({
  value,
  change,
}: {
  value: string;
  change: (v: string) => void;
}) {
  return (
    <div className="range" aria-label="Chart period">
      {["1D", "1W", "1M", "3M", "1Y", "All"].map((r) => (
        <button
          key={r}
          className={value === r ? "selected" : ""}
          aria-pressed={value === r}
          onClick={() => change(r)}
        >
          {r}
        </button>
      ))}
    </div>
  );
}
export function History({
  snapshots,
  dailyCloses = [],
  entries,
  quotes,
  rates,
  currency,
  range,
  asset,
  startAction,
}: {
  snapshots: any[];
  dailyCloses?: DailyClose[];
  entries: Entry[];
  quotes: Quote[];
  rates: Record<string, number>;
  currency: string;
  range: string;
  asset?: string;
  startAction?: ReactNode;
}) {
  const relevant = entries.filter((e) => !asset || e.asset === asset);
  if (!relevant.length)
    return (
      <Empty
        title="Your history starts with your first entry"
        body="Add an entry with its transaction date to start your history."
        action={startAction}
      />
    );
  try {
    const data = ledgerHistory({
      dailyCloses,
      entries,
      quotes,
      rates,
      currency,
      range,
      asset,
    });
    return (
      <>
        <Chart
          data={data}
          currency={currency}
          series={
            asset === "cash"
              ? ["income", "expense"]
              : asset
                ? [asset]
                : undefined
          }
        />
        <p className="chart-note">
          {asset === "cash"
            ? "Running totals for each month, based on transaction dates. Totals carry forward between entries and reset on the first day of each month."
            : "Daily close at 11:59 PM Malaysia time. Today stays live until close. Earlier dates use purchase cost until a saved market price is available. Historical FX uses saved closing rates where available."}
        </p>
        {asset !== "cash" &&
          dailyCloses.some((c) =>
            c.errors.some(
              (error) => !error.startsWith("Last saved observation recovered"),
            ),
          ) && (
            <p className="chart-note">
              Some daily closes use last-known prices. Check Notifications for
              refresh failures.
            </p>
          )}
      </>
    );
  } catch (error) {
    return (
      <p role="status" className="chart-note">
        {error instanceof Error
          ? error.message
          : "Refresh prices and exchange rates to display history."}
      </p>
    );
  }
}

export function safeGain(
  hs: Holding[],
  rates: Record<string, number>,
  currency: string,
  fmt: (v: number) => string,
) {
  try {
    if (hs.some((h) => h.quantity > 0 && !h.quote)) return "—";
    const v = hs.reduce(
      (v, h) =>
        v +
        (h.quote
          ? convert(
              h.quantity * h.quote.price,
              h.quote.currency,
              currency,
              rates,
            ) - convert(h.quantity * h.average, h.currency, currency, rates)
          : 0),
      0,
    );
    const basis = hs.reduce(
      (n, h) =>
        n + convert(h.quantity * h.average, h.currency, currency, rates),
      0,
    );
    return (
      <span className={v >= 0 ? "gain" : "loss"}>
        <Money value={v} currency={currency} />
        {basis > 0 && (
          <small className="gain-percent">
            {v >= 0 ? "+" : ""}
            {((v / basis) * 100).toFixed(2)}%
          </small>
        )}
      </span>
    );
  } catch {
    return "—";
  }
}
export function DailyGain({
  holdings,
  rates,
  currency,
}: {
  holdings: Holding[];
  rates: Record<string, number>;
  currency: string;
}) {
  let result;
  try {
    result = dailyPerformance(holdings, rates, currency);
  } catch {
    result = null;
  }
  if (!result)
    return (
      <span aria-label="Daily gain or loss unavailable">
        —
        <small className="gain-percent daily-unavailable">
          Daily movement unavailable
        </small>
      </span>
    );
  return (
    <span className={result.gain >= 0 ? "gain" : "loss"}>
      <Money value={result.gain} currency={currency} />
      <small className="gain-percent">
        {result.gain >= 0 ? "+" : ""}
        {result.percent.toFixed(2)}%
      </small>
    </span>
  );
}

export function safeRealized(
  hs: Holding[],
  rates: Record<string, number>,
  currency: string,
  fmt: (v: number) => string,
) {
  try {
    const v = hs.reduce(
      (v, h) => v + convert(h.realized, h.currency, currency, rates),
      0,
    );
    return (
      <span className={v >= 0 ? "gain" : "loss"}>
        <Money value={v} currency={currency} />
      </span>
    );
  } catch {
    return "—";
  }
}
export function BudgetList({
  budgets,
  entries,
  rates,
}: {
  budgets: any[];
  entries: Entry[];
  rates: Record<string, number>;
}) {
  return budgets.length ? (
    <>
      {budgets.map((b) => {
        let spent = 0,
          missing = false;
        try {
          spent = entries
            .filter((e) => e.kind === "expense" && e.category === b.category)
            .reduce(
              (v, e) => v + convert(e.price, e.currency, b.currency, rates),
              0,
            );
        } catch {
          missing = true;
        }
        const p = (spent / b.amount) * 100;
        return (
          <div className="budget" key={b.id}>
            <div>
              <strong>{b.category}</strong>
              <span>
                {missing
                  ? "Refresh rates"
                  : `${spent.toFixed(2)} / ${b.amount} ${b.currency}`}
              </span>
            </div>
            <progress
              aria-label={`${b.category} budget`}
              max={100}
              value={Math.min(p, 100)}
            />
            <small
              className={p >= 100 ? "loss" : p >= 80 ? "warning" : "muted"}
            >
              {missing
                ? "Exchange rate missing"
                : `${p.toFixed(0)}% used${p >= 100 ? " · Budget exceeded" : p >= 80 ? " · Approaching your limit" : ""}`}
            </small>
          </div>
        );
      })}
    </>
  ) : (
    <Empty
      title="Give your spending a plan"
      body="Set monthly limits for the categories that matter to you."
    />
  );
}

export function RealizedHistory({
  holdings,
  asset,
  from,
  to,
  query,
  currency,
  rates,
}: {
  holdings: Holding[];
  asset: string;
  from: string;
  to: string;
  query: string;
  currency: string;
  rates: Record<string, number>;
}) {
  const sales = holdings
    .filter((h) => h.asset === asset)
    .flatMap((h) => h.sales)
    .filter(
      (s) =>
        (!from || s.date >= from) &&
        s.date <= to &&
        s.symbol.toLowerCase().includes(query.toLowerCase()),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  const money = (v: number, c = currency) =>
    new Intl.NumberFormat(undefined, { style: "currency", currency: c }).format(
      v,
    );
  let total: number | null = 0;
  try {
    total = sales.reduce(
      (n, s) => n + convert(s.realized, s.currency, currency, rates),
      0,
    );
  } catch {
    total = null;
  }
  return (
    <section className="panel">
      <div className="section-heading">
        <h2>Realized gain / loss history</h2>
        <strong>
          {total == null ? "Refresh exchange rates" : money(total)}
        </strong>
      </div>
      {sales.length ? (
        <div className="table-wrap">
          <table>
            <caption className="sr-only">
              Average-cost realized gains for the selected date range
            </caption>
            <thead>
              <tr>
                <th>Date</th>
                <th>Asset</th>
                <th>Quantity sold</th>
                <th>Cost basis</th>
                <th>Proceeds</th>
                <th>Realized gain / loss</th>
              </tr>
            </thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.id}>
                  <td>{new Date(s.date + "T12:00:00").toLocaleDateString()}</td>
                  <td>{s.symbol}</td>
                  <td>
                    {s.quantity.toLocaleString(undefined, {
                      maximumFractionDigits: 8,
                    })}
                  </td>
                  <td>
                    <BaseAmount
                      value={s.cost}
                      from={s.currency}
                      base={currency}
                      rates={rates}
                    />
                  </td>
                  <td>
                    <BaseAmount
                      value={s.proceeds}
                      from={s.currency}
                      base={currency}
                      rates={rates}
                    />
                  </td>
                  <td className={s.realized >= 0 ? "gain" : "loss"}>
                    <BaseAmount
                      value={s.realized}
                      from={s.currency}
                      base={currency}
                      rates={rates}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty
          title="Every sale has a story"
          body="Your average-cost realized gains appear here after your first sale, within the selected date range."
        />
      )}
    </section>
  );
}

export function SpendingBreakdown({
  entries,
  currency,
  rates,
}: {
  entries: Entry[];
  currency: string;
  rates: Record<string, number>;
}) {
  let data: { category: string; amount: number }[] = [];
  try {
    const groups: Record<string, number> = {};
    for (const e of entries.filter((e) => e.kind === "expense"))
      groups[e.category] =
        (groups[e.category] || 0) +
        convert(e.price, e.currency, currency, rates);
    data = Object.entries(groups)
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);
  } catch {
    return (
      <section className="panel">
        <h2>Category spending</h2>
        <p>
          Refresh exchange rates in Settings to show your category breakdown.
        </p>
      </section>
    );
  }
  const total = data.reduce((n, d) => n + d.amount, 0);
  return (
    <section className="panel">
      <h2>Category spending</h2>
      {data.length ? (
        <div className="spending-breakdown">
          {data.map((d, i) => (
            <div className="spending-category" key={d.category}>
              <span
                className="category-dot"
                style={{
                  background: [
                    "#356ae6",
                    "#167d57",
                    "#a46b0a",
                    "#8754be",
                    "#b23862",
                    "#247c8a",
                  ][i % 6],
                }}
              />
              <div>
                <div className="report-line">
                  <strong>{d.category}</strong>
                  <span>
                    {new Intl.NumberFormat(undefined, {
                      style: "currency",
                      currency,
                    }).format(d.amount)}{" "}
                    <small>{((d.amount / total) * 100).toFixed(1)}%</small>
                  </span>
                </div>
                <progress
                  value={d.amount}
                  max={total}
                  aria-label={`${d.category}: ${((d.amount / total) * 100).toFixed(1)} percent of spending`}
                />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty
          title="See where your money goes"
          body="Your expense categories will appear here as you add transactions."
        />
      )}
    </section>
  );
}

export function GoldSpot({
  quote,
  currency,
  rates,
}: {
  quote: Quote | undefined;
  currency: string;
  rates: Record<string, number>;
}) {
  let price: number | null = null;
  try {
    if (quote)
      price = goldPricePerGram(
        convert(quote.price, quote.currency, currency, rates),
      );
  } catch {}
  return (
    <section className="panel gold-spot">
      <h2>Gold spot price</h2>
      {quote ? (
        <>
          <div className="summary-value">
            {price === null ? (
              "Refresh exchange rates"
            ) : (
              <Money value={price} currency={currency} />
            )}
            <small>per gram</small>
          </div>
          <div className="setting-row">
            <p className="muted">
              Last updated {new Date(quote.updated_at).toLocaleString()}
              {Date.now() - Date.parse(quote.updated_at) > 86400000
                ? " · Stale"
                : ""}
            </p>
            <span
              className={
                quote.change != null && quote.change >= 0 ? "gain" : "loss"
              }
            >
              {quote.change != null && quote.price - quote.change > 0
                ? `${quote.change >= 0 ? "+" : ""}${((quote.change / (quote.price - quote.change)) * 100).toFixed(2)}% daily`
                : "Daily movement needs a prior-day saved price"}
            </span>
          </div>
        </>
      ) : (
        <p className="muted">Refresh prices to load the current spot price.</p>
      )}
    </section>
  );
}
