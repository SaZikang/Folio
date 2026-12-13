"use client";

import { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChartNoAxesCombined,
  Gem,
  Layers,
  Wallet,
  MoveUpRight,
  MoveDownRight,
} from "lucide-react";
import type { Entry, Quote } from "@/lib/finance";
import type { Budget } from "@/lib/models";
import type { DailyClose } from "@/lib/history";
import { historyDateLabel } from "@/lib/history";
import { monthLabel, type CashMonth } from "@/lib/cash-flow";
import {
  accountOverview,
  overviewActivity,
  spendingForecast,
  weeklyAssetChange,
} from "@/lib/overview";
import { BaseAmount, Money } from "./primitives";
import { TransactionIcon } from "./transaction-icon";

const accountNames = {
  cash: "Cash",
  stocks: "Investment",
  gold: "Gold",
  pokemon: "Pokémon",
};
const accountIcons = {
  cash: Wallet,
  stocks: ChartNoAxesCombined,
  gold: Gem,
  pokemon: Layers,
};
const kindNames = {
  income: "Money in",
  expense: "Money out",
  buy: "Purchase",
  sell: "Sale",
};

type Props = {
  entries: Entry[];
  quotes: Quote[];
  totals: Record<string, number>;
  valuationErrors: Record<string, string>;
  dailyCloses: DailyClose[];
  currency: string;
  rates: Record<string, number>;
  monthlyCash: CashMonth;
  asOf: string;
  budgets: Budget[];
  nav: (page: string) => void;
  addIncome: () => void;
};

export function OverviewBoard(props: Props) {
  const {
    entries,
    quotes,
    totals,
    valuationErrors,
    dailyCloses,
    currency,
    rates,
    monthlyCash,
    asOf,
    budgets,
    nav,
    addIncome,
  } = props;
  const [activityLimit, setActivityLimit] = useState(20);
  const { total, accounts } = accountOverview(totals, valuationErrors);
  const weekly = useMemo(
    () =>
      weeklyAssetChange({
        entries,
        quotes,
        dailyCloses,
        rates,
        currency,
        asOf,
        total,
      }),
    [entries, quotes, dailyCloses, rates, currency, asOf, total],
  );
  const forecast = useMemo(
    () =>
      spendingForecast({
        entries,
        asOf,
        currency,
        rates,
        availableCash: valuationErrors.cash ? null : totals.cash,
        budgets,
      }),
    [
      entries,
      asOf,
      currency,
      rates,
      totals.cash,
      valuationErrors.cash,
      budgets,
    ],
  );
  const activity = overviewActivity(entries, asOf);
  const format = (value: number) =>
    new Intl.NumberFormat(undefined, { style: "currency", currency }).format(
      value,
    );
  const display = (value: number | null) =>
    value !== null && Number.isFinite(value) ? (
      <Money value={value} currency={currency} />
    ) : (
      "—"
    );
  const percentage = (value: number) =>
    new Intl.NumberFormat(undefined, {
      maximumFractionDigits: 1,
      minimumFractionDigits: 1,
    }).format(value);
  return (
    <div className="overview-board">
      <header className="overview-heading">
        <div>
          <h1>Overview</h1>
          <p>
            {new Date(`${asOf}T12:00:00Z`).toLocaleDateString(undefined, {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
              timeZone: "Asia/Kuala_Lumpur",
            })}
          </p>
        </div>
        <div className="page-actions">
          <span className="overview-currency context-pill">
            All accounts in {currency}
          </span>
          <button className="primary" onClick={addIncome}>
            + Add income
          </button>
        </div>
      </header>

      <div className="overview-top-row">
        <section
          className="overview-wealth"
          aria-labelledby="overview-assets-heading"
        >
          <svg
            className="overview-market-art"
            viewBox="0 0 240 160"
            fill="none"
            aria-hidden="true"
          >
            <path d="M12 116H228M12 82H228M12 48H228" className="art-grid" />
            <path
              d="M16 119L52 103L78 109L111 72L143 84L179 48L214 56V132H16V119Z"
              className="art-area"
            />
            <path
              d="M16 119L52 103L78 109L111 72L143 84L179 48L214 56"
              className="art-line"
            />
            <circle cx="179" cy="48" r="4" className="art-point" />
            <rect x="28" y="130" width="12" height="18" rx="3" className="art-bar art-cash" />
            <rect x="47" y="122" width="12" height="26" rx="3" className="art-bar art-stock" />
            <rect x="66" y="126" width="12" height="22" rx="3" className="art-bar art-pokemon" />
            <rect x="85" y="114" width="12" height="34" rx="3" className="art-bar art-gold" />
            <rect x="160" y="5" width="49" height="64" rx="7" className="art-card" />
            <path d="M168 14H192M168 54H201" className="art-card-line" />
            <circle cx="184.5" cy="34" r="10" className="art-card-mark" />
            <circle cx="210" cy="111" r="25" className="art-coin" />
            <circle cx="210" cy="111" r="18" className="art-coin-inner" />
            <path d="M214 99C212 97 204 98 204 103C204 111 216 107 216 115C216 121 207 123 202 119M210 95V127" className="art-coin-mark" />
          </svg>
          <div className="overview-wealth-main">
            <h2 id="overview-assets-heading">Total net assets</h2>
            <div
              className="overview-total"
              aria-label={`Total net assets: ${total === null ? "Unavailable" : format(total)}`}
            >
              {display(total)}
            </div>
            <div
              className={`overview-weekly ${weekly.percentage === null ? "" : weekly.percentage < 0 ? "loss" : "gain"}`}
            >
              {weekly.percentage !== null ? (
                <>
                  <span className="overview-change-badge">
                    {weekly.percentage < 0 ? (
                      <MoveDownRight size={14} />
                    ) : (
                      <MoveUpRight size={14} />
                    )}
                    {weekly.percentage > 0 ? "+" : ""}
                    {percentage(weekly.percentage)}%
                  </span>
                  <span>vs 7 days ago</span>
                </>
              ) : (
                <span>
                  {total === null
                    ? "Complete asset values to see your total"
                    : "Weekly change available when comparison data exists"}
                </span>
              )}
            </div>
            <p className="overview-wealth-note">
              All tracked cash, investments, gold and Pokémon.
            </p>
          </div>

          <div className="overview-cash-metrics">
            <div>
              <span>
                <ArrowDownLeft size={16} />
                Money in
              </span>
              <strong
                aria-label={`Monthly money in: ${Number.isFinite(monthlyCash.income) ? format(monthlyCash.income) : "Unavailable"}`}
              >
                {display(monthlyCash.income)}
              </strong>
            </div>
            <div>
              <span>
                <ArrowUpRight size={16} />
                Money out
              </span>
              <strong
                aria-label={`Monthly money out: ${Number.isFinite(monthlyCash.expenses) ? format(monthlyCash.expenses) : "Unavailable"}`}
              >
                {display(monthlyCash.expenses)}
              </strong>
            </div>
            <div>
              <span>Net cash flow</span>
              <strong
                aria-label={`Monthly net cash: ${Number.isFinite(monthlyCash.net) ? format(monthlyCash.net) : "Unavailable"}`}
              >
                {display(monthlyCash.net)}
              </strong>
            </div>
          </div>
          <span className="overview-period">
            {monthLabel(monthlyCash.month)} · Month to date
          </span>
        </section>

        <section
          className="panel overview-accounts"
          aria-labelledby="overview-accounts-heading"
        >
          <header className="overview-panel-heading">
            <h2 id="overview-accounts-heading">Accounts</h2>
            <span>Share of assets</span>
          </header>
          <div className="overview-account-bar" aria-hidden="true">
            {accounts.map((account) => (
              <i
                key={account.asset}
                className={`overview-color-${account.asset}`}
                style={{ width: `${account.percentage || 0}%` }}
              />
            ))}
          </div>
          <div className="overview-account-list">
            {accounts.map((account) => {
              const Icon = accountIcons[account.asset];
              return (
                <a
                  href={`#${account.asset}`}
                  onClick={() => nav(account.asset)}
                  className="overview-account"
                  key={account.asset}
                >
                  <span
                    className={`overview-account-icon overview-color-${account.asset}`}
                  >
                    <Icon size={17} aria-hidden="true" />
                  </span>
                  <span className="overview-account-name">
                    {accountNames[account.asset]}
                    <small>
                      {account.asset === "cash"
                        ? "Available balance"
                        : account.asset === "stocks"
                          ? "Stock portfolio"
                          : "Market value"}
                    </small>
                  </span>
                  <span
                    className="overview-account-value"
                    aria-label={`${accountNames[account.asset]}: ${account.value === null ? "Unavailable" : format(account.value)}`}
                  >
                    <strong>{display(account.value)}</strong>
                    <small>
                      {account.percentage === null
                        ? "—"
                        : `${percentage(account.percentage)}%`}
                    </small>
                  </span>
                  <ArrowUpRight
                    className="overview-account-link"
                    size={14}
                    aria-hidden="true"
                  />
                </a>
              );
            })}
          </div>
          <p className="overview-account-footnote">
            {accounts.some((a) => a.value === null)
              ? "Refresh missing prices or exchange rates for complete values."
              : total !== null &&
                  total > 0 &&
                  accounts.some((a) => a.percentage === null)
                ? "Allocation percentages require non-negative balances."
                : "Cash carries your recorded balance across months."}
          </p>
        </section>
      </div>

      <div className="overview-bottom-row">
        <section
          className="panel overview-transactions"
          aria-labelledby="overview-activity-heading"
        >
          <div className="mobile-page-actions">
            <button className="primary" onClick={addIncome}>
              + Add income
            </button>
            <a className="button" href="#cash" onClick={() => nav("cash")}>
              All transactions
            </a>
          </div>
          <header className="overview-panel-heading">
            <div>
              <h2 id="overview-activity-heading">Transaction activity</h2>
              <p>{monthLabel(monthlyCash.month)} · Newest added first</p>
            </div>
            <a
              href="#cash"
              onClick={() => nav("cash")}
              aria-label="View all transactions"
            >
              <ArrowUpRight size={19} />
            </a>
          </header>
          {activity.length ? (
            <>
              <div className="overview-activity-list">
                {activity.slice(0, activityLimit).map((entry) => {
                  const incoming =
                    entry.kind === "income" || entry.kind === "sell";
                  return (
                    <a
                      key={entry.id}
                      className="overview-activity-row"
                      href={`#${entry.asset}`}
                      onClick={() => nav(entry.asset)}
                    >
                      <TransactionIcon
                        category={entry.category}
                        asset={entry.asset}
                        className={`overview-activity-icon overview-color-${entry.asset}`}
                      />
                      <span className="overview-activity-description">
                        <strong>
                          {entry.description ||
                            entry.name ||
                            entry.category ||
                            accountNames[entry.asset]}
                        </strong>
                        <small>
                          {kindNames[entry.kind]} ·{" "}
                          {entry.category || accountNames[entry.asset]} ·{" "}
                          {historyDateLabel(entry.date)}
                        </small>
                      </span>
                      <span
                        className={`overview-activity-amount ${incoming ? "gain" : ""}`}
                      >
                        {incoming ? "+" : "−"}
                        <BaseAmount
                          value={
                            entry.price *
                            (entry.asset === "cash" ? 1 : entry.quantity)
                          }
                          from={entry.currency}
                          base={currency}
                          rates={rates}
                        />
                      </span>
                    </a>
                  );
                })}
              </div>
              {activity.length > activityLimit && (
                <button
                  className="overview-expand"
                  onClick={() => setActivityLimit((n) => n + 20)}
                >
                  Show more transactions{" "}
                  <span>{activity.length - activityLimit} more</span>
                </button>
              )}
            </>
          ) : (
            <div className="overview-activity-empty">
              <Wallet size={29} strokeWidth={1.4} />
              <h3>Your month starts here</h3>
              <p>
                Your income, spending and investment activity for this month
                will appear here.
              </p>
              <button onClick={addIncome}>Add income</button>
            </div>
          )}
          <a
            className="overview-activity-footer"
            href="#cash"
            onClick={() => nav("cash")}
          >
            Find earlier months in Cash Flow <ArrowUpRight size={14} />
          </a>
        </section>

        <section
          className="panel overview-forecast"
          aria-labelledby="overview-forecast-heading"
        >
          <header className="overview-panel-heading">
            <h2 id="overview-forecast-heading">Spending forecast</h2>
            <span>{historyDateLabel(forecast.monthEnd)}</span>
          </header>
          {forecast.remainingCash !== null ? (
            <>
              <span className="overview-forecast-label">
                Estimated cash left at month-end
              </span>
              <strong
                className="overview-forecast-total"
                aria-label={`Forecast remaining cash: ${format(forecast.remainingCash)}`}
              >
                {display(forecast.remainingCash)}
              </strong>
              <p className="overview-forecast-explanation">
                {forecast.remainingDays === 0
                  ? "The month ends today. No further spending is projected."
                  : forecast.remainingCash < 0
                    ? "At this pace, spending could exceed your available cash."
                    : `After ${format(forecast.projectedSpending!)} of projected spending over ${forecast.remainingDays} days.`}
              </p>
              <ForecastChart points={forecast.points} currency={currency} />
              <div className="overview-forecast-stats">
                <div>
                  <span>
                    Last {forecast.sampleDays}{" "}
                    {forecast.sampleDays === 1 ? "day" : "days"} spent
                  </span>
                  <strong>{format(forecast.weeklyExpenses!)}</strong>
                </div>
                <div>
                  <span>Daily spending pace</span>
                  <strong>{format(forecast.dailyAverage!)}</strong>
                </div>
              </div>
              {forecast.budgetRemaining !== null && (
                <p className="overview-budget-note">
                  {forecast.budgetRemaining < 0
                    ? `${format(Math.abs(forecast.budgetRemaining))} above your monthly budget at this pace.`
                    : `${format(forecast.budgetRemaining)} of your monthly budget would remain.`}
                </p>
              )}
              <small className="overview-forecast-footnote">
                Based on recorded expenses. Future income and investment sales
                are not assumed.
                {forecast.sampleDays < 7
                  ? " Your tracking history is under one week."
                  : ""}
              </small>
            </>
          ) : (
            <div className="overview-forecast-empty">
              <ChartNoAxesCombined size={32} strokeWidth={1.3} />
              <h3>A little history, a clearer future</h3>
              <p>{forecast.issue}</p>
              <a href="#cash" onClick={() => nav("cash")}>
                Open Cash Flow <ArrowUpRight size={15} />
              </a>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function ForecastChart({
  points,
  currency,
}: {
  points: { day: string; balance: number }[];
  currency: string;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const active = points[hovered ?? points.length - 1] || points.at(-1)!;
  const high = Math.max(...points.map((p) => p.balance), 0),
    low = Math.min(...points.map((p) => p.balance), 0),
    span = high - low || 1;
  const coords = points.map((point, index) => ({
    x: 12 + (index / Math.max(1, points.length - 1)) * 296,
    y: 100 - ((point.balance - low) / span) * 86,
  }));
  const line = coords.map((p, i) => `${i ? "L" : "M"}${p.x},${p.y}`).join(" ");
  return (
    <div className="overview-forecast-chart">
      <div className="overview-forecast-tooltip" aria-live="polite">
        <span>{historyDateLabel(active.day)}</span>
        <strong>
          {new Intl.NumberFormat(undefined, {
            style: "currency",
            currency,
          }).format(active.balance)}
        </strong>
      </div>
      <svg
        viewBox="0 0 320 114"
        role="group"
        aria-label="Projected daily cash balance through month-end"
      >
        {[28, 64, 100].map((y) => (
          <line
            key={y}
            x1="12"
            x2="308"
            y1={y}
            y2={y}
            className="overview-forecast-grid"
          />
        ))}
        <path
          d={`${line} L${coords.at(-1)!.x},108 L12,108 Z`}
          className="overview-forecast-fill"
        />
        <path d={line} className="overview-forecast-line" />
        {low < 0 && (
          <line
            x1="12"
            x2="308"
            y1={100 - ((0 - low) / span) * 86}
            y2={100 - ((0 - low) / span) * 86}
            className="overview-forecast-zero"
          />
        )}
        {coords.map((point, index) => (
          <circle
            key={points[index].day}
            cx={point.x}
            cy={point.y}
            r={hovered === index ? 5 : 3}
            className="overview-forecast-point"
            tabIndex={0}
            role="img"
            aria-label={`${historyDateLabel(points[index].day, true)}: ${new Intl.NumberFormat(undefined, { style: "currency", currency }).format(points[index].balance)}`}
            onMouseEnter={() => setHovered(index)}
            onMouseLeave={() => setHovered(null)}
            onFocus={() => setHovered(index)}
            onBlur={() => setHovered(null)}
          >
            <title>{`${historyDateLabel(points[index].day)}: ${points[index].balance.toFixed(2)} ${currency}`}</title>
          </circle>
        ))}
      </svg>
      <div className="overview-forecast-axis">
        <span>Today</span>
        <span>{historyDateLabel(points.at(-1)!.day)}</span>
      </div>
    </div>
  );
}
