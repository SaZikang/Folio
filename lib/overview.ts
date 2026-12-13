import Decimal from "decimal.js";
import {
  convert,
  holdings,
  valuePortfolio,
  type Entry,
  type Quote,
} from "./finance";
import { closingTimestamp } from "./closing-time";
import type { DailyClose } from "./history";
import { monthlyBudget, newestCashEntries } from "./cash-flow";
import type { Budget } from "./models";

export const overviewAssets = ["cash", "stocks", "gold", "pokemon"] as const;

export function shiftDay(day: string, days: number) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function accountOverview(
  totals: Record<string, number>,
  errors: Record<string, string>,
) {
  const complete = overviewAssets.every(
    (asset) => !errors[asset] && Number.isFinite(totals[asset]),
  );
  const total = complete
    ? overviewAssets
        .reduce((sum, asset) => sum.plus(totals[asset]), new Decimal(0))
        .toNumber()
    : null;
  const canAllocate =
    total !== null &&
    total > 0 &&
    overviewAssets.every((asset) => totals[asset] >= 0);
  return {
    total,
    accounts: overviewAssets.map((asset) => ({
      asset,
      value:
        errors[asset] || !Number.isFinite(totals[asset]) ? null : totals[asset],
      percentage: canAllocate
        ? new Decimal(totals[asset]).div(total!).mul(100).toNumber()
        : null,
    })),
  };
}

/** Revalue the actual holdings seven calendar days ago using prices observed by
 * that day's Malaysia close. Never present purchase cost as a historical quote. */
export function weeklyAssetChange({
  entries,
  quotes,
  dailyCloses,
  rates,
  currency,
  asOf,
  total,
}: {
  entries: Entry[];
  quotes: Quote[];
  dailyCloses: DailyClose[];
  rates: Record<string, number>;
  currency: string;
  asOf: string;
  total: number | null;
}) {
  const day = shiftDay(asOf, -7);
  const unavailable = { day, percentage: null, change: null };
  if (total === null) return unavailable;
  const previousEntries = entries.filter((e) => e.date <= day);
  if (!previousEntries.length) return unavailable;
  try {
    const cutoff = closingTimestamp(day);
    const closes = dailyCloses
      .filter((c) => c.day <= day)
      .sort((a, b) => a.day.localeCompare(b.day));
    const historicalRates = [...closes]
      .reverse()
      .find((c) => Object.keys(c.rates).length)?.rates;
    // Foreign balances need captured FX to make a genuine historical comparison.
    if (
      !historicalRates &&
      previousEntries.some(
        (e) =>
          e.currency !== currency ||
          (e.valuation_currency && e.valuation_currency !== currency),
      )
    )
      return unavailable;
    const fx = historicalRates || rates;
    const available = new Map<string, Quote>();
    for (const c of closes)
      for (const q of c.quotes)
        available.set(`${q.asset || ""}:${q.symbol}`, q);
    for (const q of quotes) {
      const observed = Date.parse(q.fetched_at || q.updated_at);
      if (!Number.isFinite(observed) || observed > cutoff) continue;
      const key = `${q.asset || ""}:${q.symbol}`;
      const saved = available.get(key);
      if (!saved || observed > Date.parse(saved.fetched_at || saved.updated_at))
        available.set(key, q);
    }
    const historicalQuotes = [...available.values()];
    const positions = holdings(previousEntries, historicalQuotes, fx);
    if (
      positions.some(
        (h) => h.quantity > 0 && (!h.quote || !Number.isFinite(h.quote.price)),
      )
    )
      return unavailable;
    const previous = valuePortfolio(
      previousEntries,
      historicalQuotes,
      fx,
      currency,
    );
    if (Object.keys(previous.errors).length) return unavailable;
    const before = overviewAssets.reduce(
      (sum, asset) => sum.plus(previous.totals[asset]),
      new Decimal(0),
    );
    if (before.lte(0)) return unavailable;
    const change = new Decimal(total).minus(before);
    return {
      day,
      percentage: change.div(before).mul(100).toNumber(),
      change: change.toNumber(),
    };
  } catch {
    return unavailable;
  }
}

export function overviewActivity(entries: Entry[], asOf: string) {
  return newestCashEntries(
    entries.filter(
      (e) => e.date <= asOf && e.date.startsWith(asOf.slice(0, 7)),
    ),
  );
}

/** Cash-only forecast. No assumed income or sale of investments. Today's ledger
 * is the starting balance; the daily pace is projected from tomorrow onward. */
export function spendingForecast({
  entries,
  asOf,
  currency,
  rates,
  availableCash,
  budgets,
}: {
  entries: Entry[];
  asOf: string;
  currency: string;
  rates: Record<string, number>;
  availableCash: number | null;
  budgets: Budget[];
}) {
  const end = new Date(`${asOf.slice(0, 7)}-01T12:00:00Z`);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  const monthEnd = end.toISOString().slice(0, 10);
  const remainingDays = Math.round(
    (Date.parse(monthEnd) - Date.parse(asOf)) / 86400000,
  );
  const first = entries
    .filter((e) => e.asset === "cash" && e.date <= asOf)
    .map((e) => e.date)
    .sort()[0];
  const start =
    first && first > shiftDay(asOf, -6) ? first : shiftDay(asOf, -6);
  const sampleDays = first
    ? Math.min(
        7,
        Math.round((Date.parse(asOf) - Date.parse(start)) / 86400000) + 1,
      )
    : 0;
  const result = {
    start,
    monthEnd,
    remainingDays,
    sampleDays,
    weeklyExpenses: null as number | null,
    dailyAverage: null as number | null,
    projectedSpending: null as number | null,
    remainingCash: null as number | null,
    budgetRemaining: null as number | null,
    points: [] as { day: string; balance: number }[],
    issue: "",
  };
  if (availableCash === null || !Number.isFinite(availableCash))
    return {
      ...result,
      issue: "Refresh exchange rates to calculate your cash forecast.",
    };
  if (!first)
    return {
      ...result,
      issue: "Add income and expenses to start your spending forecast.",
    };
  try {
    let week = new Decimal(0),
      month = new Decimal(0);
    for (const e of entries) {
      if (e.asset !== "cash" || e.kind !== "expense" || e.date > asOf) continue;
      if (e.date >= start || e.date.startsWith(asOf.slice(0, 7))) {
        const amount = convert(e.price, e.currency, currency, rates);
        if (e.date >= start) week = week.plus(amount);
        if (e.date.startsWith(asOf.slice(0, 7))) month = month.plus(amount);
      }
    }
    const daily = week.div(sampleDays),
      projected = daily.mul(remainingDays);
    result.weeklyExpenses = week.toNumber();
    result.dailyAverage = daily.toNumber();
    result.projectedSpending = projected.toNumber();
    result.remainingCash = new Decimal(availableCash)
      .minus(projected)
      .toNumber();
    for (let day = 0; day <= remainingDays; day++)
      result.points.push({
        day: shiftDay(asOf, day),
        balance: new Decimal(availableCash).minus(daily.mul(day)).toNumber(),
      });
    const budget = monthlyBudget(budgets, currency, rates);
    if (budget) {
      const limit = convert(budget.amount, budget.currency, currency, rates);
      if (!Number.isFinite(limit))
        throw new Error("Budget exchange rate unavailable.");
      result.budgetRemaining = new Decimal(limit)
        .minus(month)
        .minus(projected)
        .toNumber();
    }
    return result;
  } catch {
    return {
      ...result,
      weeklyExpenses: null,
      dailyAverage: null,
      projectedSpending: null,
      remainingCash: null,
      budgetRemaining: null,
      points: [],
      issue: "Refresh exchange rates to calculate the complete forecast.",
    };
  }
}
