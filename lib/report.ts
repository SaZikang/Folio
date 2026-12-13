import type { DailyClose, HistoryPoint } from "../lib/history";
import { ledgerHistory } from "./history";
import {
  Entry,
  Quote,
  Holding,
  cash,
  convert,
  holdings,
  dateKey,
} from "./finance";
import { Budget, Snapshot } from "./models";
import { MONTHLY_BUDGET } from "./cash-flow";
export type ReportPeriod = "Daily" | "Weekly" | "Monthly" | "Yearly";
export type ReportData = {
  period: ReportPeriod;
  start: string;
  end: string;
  currency: string;
  assets: Record<string, number>;
  marketValues: Record<string, number>;
  total: number;
  income: number;
  expenses: number;
  realized: number;
  unrealized: number;
  categories: { name: string; value: number }[];
  budgets: {
    category: string;
    limit: number;
    spent: number;
    currency: string;
  }[];
  holdings: Holding[];
  activity: Entry[];
  history: HistoryPoint[];
  issue: string;
};
export function reportWindow(period: ReportPeriod, end: string) {
  const d = new Date(end + "T12:00:00");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(end) ||
    !Number.isFinite(d.getTime()) ||
    dateKey(d) !== end
  )
    throw new Error("Select a valid report date.");
  const start = new Date(d);
  if (period === "Weekly") start.setDate(start.getDate() - 6);
  if (period === "Monthly") start.setDate(1);
  if (period === "Yearly") {
    start.setMonth(0);
    start.setDate(1);
  }
  return { start: dateKey(start), end };
}
export function buildReport({
  period,
  end,
  currency,
  entries,
  quotes,
  rates,
  budgets,
  snapshots,
  dailyCloses = [],
}: {
  period: ReportPeriod;
  end: string;
  currency: string;
  entries: Entry[];
  quotes: Quote[];
  rates: Record<string, number>;
  budgets: Budget[];
  snapshots: Snapshot[];
  dailyCloses?: DailyClose[];
}): ReportData {
  const window = reportWindow(period, end);
  const all = entries.filter((e) => e.date <= end),
    activity = all.filter((e) => e.date >= window.start);
  const result: ReportData = {
    period,
    ...window,
    currency,
    assets: { cash: 0, stocks: 0, gold: 0, pokemon: 0 },
    marketValues: {},
    total: 0,
    income: 0,
    expenses: 0,
    realized: 0,
    unrealized: 0,
    categories: [],
    budgets: [],
    holdings: [],
    activity,
    history: [],
    issue: "",
  };
  try {
    result.assets.cash = cash(all, currency, rates);
    result.holdings = holdings(all, quotes, rates);
    const categories: Record<string, number> = {};
    for (const e of activity.filter((e) => e.asset === "cash")) {
      const value = convert(e.price, e.currency, currency, rates);
      if (e.kind === "income") result.income += value;
      else {
        result.expenses += value;
        categories[e.category] = (categories[e.category] || 0) + value;
      }
    }
    for (const h of result.holdings) {
      if (h.quantity > 0 && !h.quote)
        throw new Error(
          `Refresh ${h.symbol} before generating a complete report.`,
        );
      if (h.quote) {
        const value = convert(
          h.quantity * h.quote.price,
          h.quote.currency,
          currency,
          rates,
        );
        result.assets[h.asset] += value;
        result.marketValues[`${h.asset}:${h.symbol}`] = value;
        result.unrealized +=
          value - convert(h.quantity * h.average, h.currency, currency, rates);
      }
      result.realized += h.sales
        .filter((s) => s.date >= window.start)
        .reduce(
          (n, s) => n + convert(s.realized, s.currency, currency, rates),
          0,
        );
    }
    result.total = Object.values(result.assets).reduce((n, v) => n + v, 0);
    result.categories = Object.entries(categories)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
    const month = end.slice(0, 7);
    result.budgets = budgets.map((b) => ({
      category: b.category,
      limit: b.amount,
      currency: b.currency,
      spent: all
        .filter(
          (e) =>
            e.kind === "expense" &&
            (b.category === MONTHLY_BUDGET || e.category === b.category) &&
            e.date.startsWith(month),
        )
        .reduce(
          (n, e) => n + convert(e.price, e.currency, b.currency, rates),
          0,
        ),
    }));
    result.history = ledgerHistory({
      dailyCloses,
      entries: all,
      quotes,
      rates,
      currency,
      start: window.start,
      end,
    });
  } catch (e) {
    result.issue =
      e instanceof Error ? e.message : "Report values could not be calculated.";
  }
  return result;
}
