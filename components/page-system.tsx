"use client";

import { useState, type ReactNode } from "react";
import { ArrowUpRight, Bell, CheckCheck } from "lucide-react";
import { convert, type Entry, type Holding, type Quote } from "@/lib/finance";
import type { Budget, Notification, Snapshot } from "@/lib/models";
import type { DailyClose } from "@/lib/history";
import {
  cashBudgetAllowance,
  monthLabel,
  type CashMonth,
} from "@/lib/cash-flow";
import { accountOverview } from "@/lib/overview";
import { DailyGain, History, Range } from "./financial-widgets";
import { ExpenseOverview } from "./cash-flow";
import { Money, Empty } from "./primitives";
import { HoldingIcon } from "./holding-icon";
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
    entries,
    quotes,
    dailyCloses,
    snapshots,
    rates,
    range,
    setRange,
  } = props;
  const positions = holdings.filter((h) => h.asset === asset && h.quantity > 0);
  const summary = portfolioSummary(positions, rates, currency);
  const accounts = accountOverview(totals, errors);
  const share = accounts.accounts.find(
    (account) => account.asset === asset,
  )?.percentage;
  const money = (value: number | null) =>
    value !== null && Number.isFinite(value) ? (
      <Money value={value} currency={currency} />
    ) : (
      "—"
    );
  const ranked = positions
    .map((holding) => ({
      holding,
      stats: portfolioSummary([holding], rates, currency),
    }))
    .sort(
      (a, b) => (b.stats.percent ?? -Infinity) - (a.stats.percent ?? -Infinity),
    )
    .slice(0, 3);
  const name = {
    cash: "Cash flow",
    stocks: "Stocks",
    gold: "Gold",
    pokemon: "Pokémon",
  }[asset];
  return (
    <div className="hero-bento financial-hero cash-expense-bento asset-workspace-bento">
      <section className="hero-card hero-chart-card cash-expense-chart asset-performance-card panel">
        <span className="hero-eyebrow">{name} portfolio</span>
        <h2>Portfolio value</h2>
        <div className="hero-figure">
          {money(errors[asset] ? null : summary.value)}
        </div>
        <div className="glass-pill hero-return asset-daily-return">
          <span>Today’s gain / loss</span>
          <DailyGain holdings={positions} rates={rates} currency={currency} />
        </div>
        <div className="hero-chart-controls">
          <span>Performance</span>
          <Range value={range} change={setRange} />
        </div>
        <div className="hero-chart">
          <History
            entries={entries}
            quotes={quotes}
            rates={rates}
            currency={currency}
            dailyCloses={dailyCloses}
            snapshots={snapshots}
            range={range}
            asset={asset}
            startAction={
              <button onClick={props.add}>Add your first holding</button>
            }
          />
        </div>
      </section>
      <section className="hero-card cash-budget-summary asset-summary-card panel">
        <span className="hero-eyebrow">Your portfolio, at a glance</span>
        <div className="cash-summary-grid">
          <div>
            <span>Total invested</span>
            <strong>{money(summary.cost)}</strong>
            <small>Cost of current holdings</small>
          </div>
          <div>
            <span>Current value</span>
            <strong>{money(errors[asset] ? null : summary.value)}</strong>
            <small>Saved market prices</small>
          </div>
          <div>
            <span>Unrealized return</span>
            <strong>{money(errors[asset] ? null : summary.gain)}</strong>
            <small>
              {summary.percent === null || errors[asset]
                ? "Comparison unavailable"
                : `${summary.percent >= 0 ? "+" : ""}${summary.percent.toFixed(2)}% on current holdings`}
            </small>
          </div>
          <div>
            <span>Portfolio share</span>
            <strong>{share == null ? "—" : `${share.toFixed(1)}%`}</strong>
            <small>Of all tracked assets</small>
          </div>
        </div>
        <div className="hero-stack asset-performer-stack">
          <header>
            <h3>Top performers</h3>
            <span>Return</span>
          </header>
          {ranked.length ? (
            ranked.map(({ holding, stats }) => (
              <div
                className="glass-row"
                key={`${holding.symbol}:${holding.currency}`}
              >
                <HoldingIcon holding={holding} />
                <div>
                  <strong>{holding.name || holding.symbol}</strong>
                  <small>{holding.symbol}</small>
                </div>
                <b
                  className={
                    stats.percent === null
                      ? ""
                      : stats.percent >= 0
                        ? "positive"
                        : "negative"
                  }
                >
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
          Values use your saved market prices and exchange rates. Missing prices
          stay unavailable.
        </p>
      </section>
    </div>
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
