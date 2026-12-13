"use client";

import { useState, type ReactNode } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  CheckCheck,
  Plus,
  Wallet,
  ChartNoAxesCombined,
  Layers,
  Gem,
} from "lucide-react";
import { convert, type Entry, type Holding, type Quote } from "@/lib/finance";
import type { Budget, Notification, Snapshot } from "@/lib/models";
import type { DailyClose } from "@/lib/history";
import {
  cashBudgetAllowance,
  expenseCategories,
  monthLabel,
  type CashMonth,
} from "@/lib/cash-flow";
import { accountOverview, spendingForecast } from "@/lib/overview";
import { DailyGain, History, Range, safeGain } from "./financial-widgets";
import { ExpenseOverview } from "./cash-flow";
import { Money, Empty } from "./primitives";
import { importReviewPath } from "@/lib/import-categories";

export function MetricCards({
  items,
}: {
  items: { label: string; value: ReactNode; detail?: ReactNode }[];
}) {
  return (
    <div className="metric-card-grid">
      {items.map((item) => (
        <section className="panel metric-card" key={item.label}>
          <span className="metric-caption">{item.label}</span>
          <strong>{item.value}</strong>
          {item.detail && <small>{item.detail}</small>}
        </section>
      ))}
    </div>
  );
}

export type FinancialHeroProps = {
  asset: "cash" | "stocks" | "gold" | "pokemon";
  entries: Entry[];
  quotes: Quote[];
  holdings: Holding[];
  totals: Record<string, number>;
  errors: Record<string, string>;
  currency: string;
  rates: Record<string, number>;
  monthlyCash: CashMonth;
  dailyCloses: DailyClose[];
  snapshots: Snapshot[];
  range: string;
  setRange: (value: string) => void;
  budgets: Budget[];
  asOf: string;
  add: () => void;
  income: () => void;
  expense: () => void;
  allActivity: () => void;
  budgetControls?: ReactNode;
};

export function MobilePageActions(props: FinancialHeroProps) {
  return props.asset === "cash" ? null : <AssetPageActions {...props} />;
}
function AssetPageActions(props: FinancialHeroProps) {
  return (
    <div className="mobile-page-actions">
      {props.asset === "cash" ? (
        <>
          <button className="primary" onClick={props.income}>
            + Income
          </button>
          <button onClick={props.expense}>− Expense</button>
        </>
      ) : (
        <button className="primary" onClick={props.add}>
          + {props.asset === "pokemon" ? "Add card" : "Add holding"}
        </button>
      )}
      <button onClick={props.allActivity}>Filter activity</button>
    </div>
  );
}

export function portfolioSummary(
  positions: Holding[],
  rates: Record<string, number>,
  currency: string,
) {
  try {
    const active = positions.filter((h) => h.quantity > 0);
    const cost = active.reduce(
      (sum, h) =>
        sum + convert(h.quantity * h.average, h.currency, currency, rates),
      0,
    );
    if (active.some((h) => !h.quote))
      return { cost, value: null, gain: null, percent: null };
    const value = active.reduce(
      (sum, h) =>
        sum +
        convert(
          h.quantity * h.quote!.price,
          h.quote!.currency,
          currency,
          rates,
        ),
      0,
    );
    return {
      cost,
      value,
      gain: value - cost,
      percent: cost > 0 ? ((value - cost) / cost) * 100 : null,
    };
  } catch {
    return { cost: null, value: null, gain: null, percent: null };
  }
}

export function CashExpenseHero(props: FinancialHeroProps) {
  const { monthlyCash, currency, rates, budgets, asOf } = props;
  const allowance = cashBudgetAllowance(
    budgets,
    monthlyCash.expenses,
    currency,
    rates,
    asOf,
  );
  const money = (amount: number | null) =>
    amount !== null && Number.isFinite(amount) ? (
      <Money value={amount} currency={currency} />
    ) : (
      "—"
    );
  return (
    <div className="hero-bento cash-expense-bento">
      <section className="hero-card cash-expense-chart panel">
        <span className="hero-eyebrow">{monthLabel(monthlyCash.month)}</span>
        <h2>Monthly expenses</h2>
        <div className="hero-figure">{money(monthlyCash.expenses)}</div>
        <ExpenseOverview
          entries={monthlyCash.entries}
          currency={currency}
          rates={rates}
          month={monthlyCash.month}
          embedded
        />
      </section>
      <section
        className="hero-card cash-budget-summary panel"
        aria-label="Monthly cash and budget summary"
      >
        <span className="hero-eyebrow">Your month, at a glance</span>
        <div className="cash-summary-grid">
          <div>
            <span>Money in</span>
            <strong>{money(monthlyCash.income)}</strong>
            <small>Income this month</small>
          </div>
          <div>
            <span>Net cash flow</span>
            <strong>{money(monthlyCash.net)}</strong>
            <small>Income minus expenses</small>
          </div>
          <div>
            <span>Remaining budget</span>
            <strong
              className={
                allowance.remaining !== null && allowance.remaining < 0
                  ? "loss"
                  : ""
              }
            >
              {money(allowance.remaining)}
            </strong>
            <small>
              {allowance.budget === null
                ? "Set a monthly budget below"
                : allowance.remaining! < 0
                  ? "Over your monthly budget"
                  : "Monthly budget minus expenses"}
            </small>
          </div>
          <div>
            <span>Daily allowance</span>
            <strong>{money(allowance.daily)}</strong>
            <small>{allowance.daysLeft} days left · including today</small>
          </div>
        </div>
        {props.budgetControls}
        <p className="hero-footnote">
          Daily allowance divides your remaining budget across the days left
          this month.{" "}
          {allowance.remaining !== null && allowance.remaining < 0
            ? "You are over budget; the daily allowance is zero."
            : "It updates as you record expenses."}
        </p>
      </section>
    </div>
  );
}

export function FinancialHero(props: FinancialHeroProps) {
  return props.asset === "cash" ? (
    <CashExpenseHero {...props} />
  ) : (
    <AssetFinancialHero {...props} />
  );
}
function AssetFinancialHero(props: FinancialHeroProps) {
  const {
    asset,
    holdings,
    totals,
    errors,
    currency,
    monthlyCash,
    entries,
    quotes,
    dailyCloses,
    snapshots,
    rates,
    range,
    setRange,
  } = props;
  const cash = asset === "cash";
  const positions = holdings.filter((h) => h.asset === asset && h.quantity > 0);
  const summary = portfolioSummary(positions, rates, currency);
  const money = (value: number | null) =>
    value !== null && Number.isFinite(value) ? (
      <Money value={value} currency={currency} />
    ) : (
      "—"
    );
  const categories = expenseCategoriesSafe(
    monthlyCash.entries,
    currency,
    rates,
  );
  const ranked = positions
    .map((h) => ({ holding: h, stats: portfolioSummary([h], rates, currency) }))
    .sort(
      (a, b) => (b.stats.percent ?? -Infinity) - (a.stats.percent ?? -Infinity),
    )
    .slice(0, 3);
  const title = cash ? "Monthly net cash flow" : "Portfolio value";
  const name = {
    cash: "Cash flow",
    stocks: "Stocks",
    gold: "Gold",
    pokemon: "Pokémon",
  }[asset];
  return (
    <div className="hero-bento financial-hero">
      <section className="hero-card hero-chart-card panel">
        <span className="hero-eyebrow">
          {cash ? monthLabel(monthlyCash.month) : `${name} portfolio`}
        </span>
        <h2>{title}</h2>
        <div className="hero-figure">
          {money(cash ? monthlyCash.net : errors[asset] ? null : totals[asset])}
        </div>
        {!cash && (
          <div className="glass-pill hero-return">
            <span>Unrealized gain / loss</span>
            {safeGain(positions, rates, currency, (v) =>
              new Intl.NumberFormat(undefined, {
                style: "currency",
                currency,
              }).format(v),
            )}
          </div>
        )}
        <div className="hero-chart-controls">
          <span>{cash ? "Income & expenses" : "Performance"}</span>
          <Range value={range} change={setRange} />
        </div>
        <div className="hero-chart">
          <History
            entries={cash ? monthlyCash.entries : entries}
            quotes={quotes}
            rates={rates}
            currency={currency}
            dailyCloses={dailyCloses}
            snapshots={snapshots}
            range={range}
            asset={asset}
            startAction={
              <button onClick={props.add}>
                Add your first {cash ? "transaction" : "holding"}
              </button>
            }
          />
        </div>
      </section>
      <section className="hero-card hero-side-card panel">
        <span className="hero-eyebrow">
          {cash ? "This month’s cash movement" : "Your portfolio, at a glance"}
        </span>
        <div className="hero-comparison">
          <div>
            <span>{cash ? "Money in" : "Cost basis"}</span>
            <strong>{money(cash ? monthlyCash.income : summary.cost)}</strong>
          </div>
          <div>
            <span>{cash ? "Money out" : "Market value"}</span>
            <strong>
              {money(
                cash
                  ? monthlyCash.expenses
                  : errors[asset]
                    ? null
                    : summary.value,
              )}
            </strong>
          </div>
        </div>
        {!cash && (
          <div className="glass-pill hero-return">
            <span>Today’s gain / loss</span>
            <DailyGain holdings={positions} rates={rates} currency={currency} />
          </div>
        )}
        <div className="hero-quick-actions">
          {cash ? (
            <>
              <button onClick={props.income}>
                <Plus size={15} />
                Income
              </button>
              <button
                onClick={props.allActivity}
                aria-label="Show all transaction types"
              >
                <ArrowDownLeft size={16} />
                All activity
              </button>
              <button onClick={props.expense}>− Expense</button>
            </>
          ) : (
            <>
              <button onClick={props.add}>
                <Plus size={15} />
                {asset === "pokemon" ? "Add card" : "Buy / Add"}
              </button>
              <button
                disabled={!positions.length}
                onClick={() =>
                  document.getElementById("holding-list")?.scrollIntoView({
                    behavior: matchMedia("(prefers-reduced-motion: reduce)")
                      .matches
                      ? "auto"
                      : "smooth",
                  })
                }
              >
                − Sell / Log
              </button>
            </>
          )}
        </div>
        <div className="hero-stack">
          <header>
            <h3>{cash ? "Spending by category" : "Top performers"}</h3>
            <span>{cash ? "Share of spending" : "Return"}</span>
          </header>
          {cash ? (
            categories.length ? (
              categories.slice(0, 3).map((category) => (
                <div className="glass-row" key={category.category}>
                  <span className="glass-row-icon">
                    <Wallet size={17} />
                  </span>
                  <div>
                    <strong>{category.category}</strong>
                    <small>{money(category.amount)}</small>
                  </div>
                  <b>{category.percentage.toFixed(1)}%</b>
                </div>
              ))
            ) : (
              <div className="glass-row hero-stack-empty">
                Your spending categories appear after your first expense.
              </div>
            )
          ) : ranked.length ? (
            ranked.map(({ holding, stats }) => (
              <div className="glass-row" key={holding.symbol}>
                {holding.image ? (
                  <img src={holding.image} alt="" width={32} height={38} />
                ) : (
                  <span className="glass-row-icon">
                    <ChartNoAxesCombined size={17} />
                  </span>
                )}
                <div>
                  <strong>{holding.name || holding.symbol}</strong>
                  <small>{holding.symbol}</small>
                </div>
                <b>
                  {stats.percent === null
                    ? "—"
                    : `${stats.percent >= 0 ? "+" : ""}${stats.percent.toFixed(1)}%`}
                </b>
              </div>
            ))
          ) : (
            <div className="glass-row hero-stack-empty">
              Add a holding to see its market value and performance here.
            </div>
          )}
        </div>
        <p className="hero-footnote">
          {cash
            ? "Only this month’s recorded income and expenses count here."
            : "Values use your saved market prices and exchange rates. Missing prices stay unavailable."}
        </p>
      </section>
    </div>
  );
}

function expenseCategoriesSafe(
  entries: Entry[],
  currency: string,
  rates: Record<string, number>,
) {
  try {
    return expenseCategories(entries, currency, rates);
  } catch {
    return [];
  }
}

export function FinancialMetrics(props: FinancialHeroProps) {
  return props.asset === "cash" ? null : <AssetFinancialMetrics {...props} />;
}
function AssetFinancialMetrics(props: FinancialHeroProps) {
  const { asset, holdings, currency, rates, totals, errors, monthlyCash } =
    props;
  const money = (value: number | null) =>
    value !== null && Number.isFinite(value) ? (
      <Money value={value} currency={currency} />
    ) : (
      "—"
    );
  const summary = portfolioSummary(
    holdings.filter((h) => h.asset === asset),
    rates,
    currency,
  );
  const accounts = accountOverview(totals, errors);
  const share = accounts.accounts.find((a) => a.asset === asset)?.percentage;
  const forecast = spendingForecast({
    entries: props.entries,
    asOf: props.asOf,
    currency,
    rates,
    availableCash: errors.cash ? null : totals.cash,
    budgets: props.budgets,
  });
  return (
    <aside className="ledger-secondary">
      <MetricCards
        items={
          asset === "cash"
            ? [
                {
                  label: "Income",
                  value: money(monthlyCash.income),
                  detail: "This month",
                },
                {
                  label: "Expenses",
                  value: money(monthlyCash.expenses),
                  detail: "This month",
                },
                {
                  label: "Savings rate",
                  value:
                    Number.isFinite(monthlyCash.net) && monthlyCash.income > 0
                      ? `${((monthlyCash.net / monthlyCash.income) * 100).toFixed(1)}%`
                      : "—",
                  detail: "Net cash flow / income",
                },
                {
                  label: "Projected month-end",
                  value: money(forecast.remainingCash),
                  detail: "At your recent spending pace",
                },
              ]
            : [
                {
                  label: "Total invested",
                  value: money(summary.cost),
                  detail: "Cost of current holdings",
                },
                {
                  label: "Current value",
                  value: money(errors[asset] ? null : totals[asset]),
                  detail: "Saved market prices",
                },
                {
                  label: "Total return",
                  value: money(errors[asset] ? null : summary.gain),
                  detail:
                    summary.percent === null
                      ? "No comparison available"
                      : `${summary.percent >= 0 ? "+" : ""}${summary.percent.toFixed(2)}% unrealized`,
                },
                {
                  label: "Portfolio share",
                  value: share == null ? "—" : `${share.toFixed(1)}%`,
                  detail: "Of all tracked assets",
                },
              ]
        }
      />
      {asset !== "cash" && (
        <section className="panel allocation-bubble-card">
          <span>Room to grow</span>
          <div
            className="allocation-bubble"
            style={
              {
                "--bubble-share": `${Math.max(0, Math.min(share || 0, 100))}%`,
              } as React.CSSProperties
            }
          >
            <strong>{share == null ? "—" : `${share.toFixed(0)}%`}</strong>
          </div>
          <p>
            Your{" "}
            {asset === "stocks"
              ? "stock investments"
              : asset === "pokemon"
                ? "Pokémon collection"
                : "gold holdings"}{" "}
            as a share of total net assets.
          </p>
        </section>
      )}
    </aside>
  );
}

const notificationCategory = (notification: Notification) =>
  /price|market|quote|stock|gold|pok[eé]mon/i.test(
    `${notification.title} ${notification.body}`,
  )
    ? "Price alerts"
    : /budget|cash|expense|income|payment|spending/i.test(
          `${notification.title} ${notification.body}`,
        )
      ? "Cash flow"
      : "System";
export function NotificationCenter({
  notifications,
  read,
  readAll,
  busy,
}: {
  notifications: Notification[];
  read: (n: Notification) => Promise<void>;
  readAll: () => Promise<void>;
  busy: boolean;
}) {
  const [filter, setFilter] = useState("All");
  const unread = notifications.filter((n) => !n.read_at).length;
  const visible = notifications.filter(
    (n) => filter === "All" || notificationCategory(n) === filter,
  );
  return (
    <>
      <section className="hero-card panel compact-hero">
        <div>
          <span className="hero-eyebrow">Your workspace inbox</span>
          <h2>
            <span className="hero-figure">{unread}</span> unread{" "}
            {unread === 1 ? "alert" : "alerts"}
          </h2>
          <div className="glass-filter-pills">
            {["All", "Price alerts", "Cash flow", "System"].map((label) => (
              <button
                key={label}
                className={filter === label ? "selected" : ""}
                aria-pressed={filter === label}
                onClick={() => setFilter(label)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <button disabled={busy || !unread} onClick={() => void readAll()}>
          <CheckCheck size={16} />
          Mark all read
        </button>
      </section>
      <section className="panel notification-center">
        <div className="mobile-page-actions">
          <button
            className="primary"
            disabled={busy || !unread}
            onClick={() => void readAll()}
          >
            <CheckCheck size={15} />
            Mark all read
          </button>
        </div>
        <div className="section-heading">
          <h2>{filter === "All" ? "All notifications" : filter}</h2>
          <small>
            {visible.length}{" "}
            {visible.length === 1 ? "notification" : "notifications"}
          </small>
        </div>
        {visible.length ? (
          visible.map((n) => (
            <details
              className="notification-pill"
              key={n.id}
              onToggle={(event) => {
                if (event.currentTarget.open && !n.read_at) void read(n);
              }}
            >
              <summary>
                <span className="notification-category-icon">
                  <Bell size={18} />
                </span>
                <span className="notification-copy">
                  <strong>{n.title}</strong>
                  <small>
                    {notificationCategory(n)} ·{" "}
                    {new Date(n.created_at).toLocaleString()}
                  </small>
                </span>
                <span
                  className={`notification-status ${n.read_at ? "" : "is-unread"}`}
                >
                  {n.read_at ? "Read" : "New"}
                </span>
                <ArrowUpRight size={16} />
              </summary>
              <p>{n.body}</p>
              {importReviewPath(n.dedupe) && (
                <p>
                  <a className="button" href={importReviewPath(n.dedupe)!}>
                    Choose Yes / No and category
                  </a>
                </p>
              )}
            </details>
          ))
        ) : (
          <Empty
            title="You’re all caught up"
            body={
              filter === "All"
                ? "Budget alerts, market updates and important account activity appear here for 30 days."
                : "No notifications in this category."
            }
          />
        )}
      </section>
    </>
  );
}
