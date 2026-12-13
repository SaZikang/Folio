import Decimal from "decimal.js";
import { convert, type Entry } from "./finance";
import type { Budget } from "./models";

export const MONTHLY_BUDGET = "Monthly total";
export const TRANSACTION_PAGE_SIZE = 10;

export function expenseCategories(
  entries: Entry[],
  currency: string,
  rates: Record<string, number>,
) {
  const groups = new Map<string, Decimal>();
  for (const entry of entries) {
    if (entry.asset !== "cash" || entry.kind !== "expense") continue;
    groups.set(
      entry.category,
      (groups.get(entry.category) || new Decimal(0)).plus(
        convert(entry.price, entry.currency, currency, rates),
      ),
    );
  }
  const total = [...groups.values()].reduce(
    (sum, amount) => sum.plus(amount),
    new Decimal(0),
  );
  return [...groups]
    .map(([category, amount]) => ({
      category,
      amount: amount.toNumber(),
      percentage: total.isZero() ? 0 : amount.div(total).mul(100).toNumber(),
    }))
    .sort(
      (a, b) => b.amount - a.amount || a.category.localeCompare(b.category),
    );
}

/** Entry dates determine the month; save time determines order within it. */
export function newestCashEntries(entries: Entry[]): Entry[] {
  return [...entries].sort(
    (a, b) =>
      (b.created_at || "").localeCompare(a.created_at || "") ||
      (b.sequence ?? 0) - (a.sequence ?? 0) ||
      b.id.localeCompare(a.id),
  );
}

export type CashMonth = {
  month: string;
  entries: Entry[];
  income: number;
  expenses: number;
  net: number;
};

export function cashMonth(
  entries: Entry[],
  month: string,
  currency: string,
  rates: Record<string, number>,
  asOf: string,
): CashMonth {
  const rows = newestCashEntries(
    entries.filter(
      (e) => e.asset === "cash" && e.date.startsWith(month) && e.date <= asOf,
    ),
  );
  const sum = (kind: Entry["kind"]) => {
    try {
      return rows
        .filter((e) => e.kind === kind)
        .reduce(
          (total, e) =>
            total.plus(convert(e.price, e.currency, currency, rates)),
          new Decimal(0),
        )
        .toNumber();
    } catch {
      return NaN;
    }
  };
  const income = sum("income"),
    expenses = sum("expense");
  return {
    month,
    entries: rows,
    income,
    expenses,
    net:
      Number.isFinite(income) && Number.isFinite(expenses)
        ? new Decimal(income).minus(expenses).toNumber()
        : NaN,
  };
}

/** Derive archives from the durable ledger so edits and backdated entries stay accurate. */
export function previousCashMonths(
  entries: Entry[],
  currency: string,
  rates: Record<string, number>,
  asOf: string,
): CashMonth[] {
  const current = asOf.slice(0, 7);
  const first = entries
    .filter((e) => e.asset === "cash" && e.date < `${current}-01`)
    .map((e) => e.date.slice(0, 7))
    .sort()[0];
  if (!first) return [];
  const result: CashMonth[] = [];
  let month = first;
  while (month < current) {
    result.push(cashMonth(entries, month, currency, rates, asOf));
    const [year, number] = month.split("-").map(Number);
    month =
      number === 12
        ? `${year + 1}-01`
        : `${year}-${String(number + 1).padStart(2, "0")}`;
  }
  return result.reverse();
}

export function monthLabel(month: string): string {
  return new Date(`${month}-01T12:00:00`).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
}

/** Existing category limits are displayed as one combined limit until next saved. */
export function monthlyBudget(
  budgets: Budget[],
  currency: string,
  rates: Record<string, number>,
): { amount: number; currency: string } | null {
  if (!budgets.length) return null;
  const total = budgets.find((b) => b.category === MONTHLY_BUDGET);
  if (total) return { amount: total.amount, currency: total.currency };
  try {
    return {
      amount: budgets
        .reduce(
          (amount, b) =>
            amount.plus(convert(b.amount, b.currency, currency, rates)),
          new Decimal(0),
        )
        .toNumber(),
      currency,
    };
  } catch {
    return { amount: NaN, currency };
  }
}

export function monthlySpending(
  entries: Entry[],
  currency: string,
  rates: Record<string, number>,
): number {
  return entries
    .filter((e) => e.asset === "cash" && e.kind === "expense")
    .reduce(
      (amount, e) => amount.plus(convert(e.price, e.currency, currency, rates)),
      new Decimal(0),
    )
    .toNumber();
}

/** Calendar-day allowance includes today; an exceeded budget permits no further spending. */
export function cashBudgetAllowance(
  budgets: Budget[],
  expenses: number,
  currency: string,
  rates: Record<string, number>,
  asOf: string,
) {
  const [year, month, day] = asOf.split("-").map(Number);
  const daysLeft = new Date(Date.UTC(year, month, 0)).getUTCDate() - day + 1;
  const unavailable = { budget: null, remaining: null, daily: null, daysLeft };
  const configured = monthlyBudget(budgets, currency, rates);
  if (!configured) return unavailable;
  try {
    const budget = convert(
      configured.amount,
      configured.currency,
      currency,
      rates,
    );
    if (!Number.isFinite(budget) || !Number.isFinite(expenses))
      return unavailable;
    const remaining = new Decimal(budget).minus(expenses).toNumber();
    return {
      budget,
      remaining,
      daily: Math.max(0, remaining) / daysLeft,
      daysLeft,
    };
  } catch {
    return unavailable;
  }
}
