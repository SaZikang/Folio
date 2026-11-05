import Decimal from "decimal.js";
import { type Entry, type Quote, convert } from "./finance";
import {
  malaysiaDay,
  closingTimestamp,
  openingTimestamp,
} from "./closing-time";
export type DailyClose = {
  id?: string;
  day: string;
  quotes: Quote[];
  rates: Record<string, number>;
  cutoff_at: string;
  closed_at: string;
  errors: string[];
};
export type HistoryPoint = {
  date: string;
  timestamp: number;
  cash: number;
  stocks: number;
  gold: number;
  pokemon: number;
  /** Month-to-date cash flows, resetting on each calendar month's first day. */
  income: number;
  expense: number;
  baseline?: boolean;
};
const daysByRange: Record<string, number> = {
  "1D": 1,
  "1W": 7,
  "1M": 30,
  "3M": 90,
  "1Y": 365,
};
function shift(day: string, days: number) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
/** Effective dates determine quantities; immutable closes determine daily prices.
 * Never use a price fetched after a historical day's cutoff. */
export function ledgerHistory({
  entries,
  quotes,
  rates,
  currency,
  dailyCloses = [],
  range = "1W",
  end = malaysiaDay(),
  start,
  asset,
}: {
  entries: Entry[];
  quotes: Quote[];
  rates: Record<string, number>;
  currency: string;
  dailyCloses?: DailyClose[];
  range?: string;
  end?: string;
  start?: string;
  asset?: string;
}): HistoryPoint[] {
  const ordered = entries
    .filter((e) => e.date <= end && (!asset || e.asset === asset))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (a.sequence ?? 0) - (b.sequence ?? 0) ||
        (a.created_at || "").localeCompare(b.created_at || "") ||
        a.id.localeCompare(b.id),
    );
  const first =
    start ||
    (daysByRange[range]
      ? shift(end, 1 - daysByRange[range])
      : ordered[0]?.date || end);
  if (first > end) return [];
  const dates = new Set([first, end]);
  const closes = [...dailyCloses].sort((a, b) => a.day.localeCompare(b.day));
  const span = (Date.parse(end) - Date.parse(first)) / 86400000;
  if (span <= 366)
    for (let day = first; day <= end; day = shift(day, 1)) dates.add(day);
  else {
    for (const e of ordered) if (e.date >= first) dates.add(e.date);
    for (const c of closes)
      if (c.day >= first && c.day <= end) dates.add(c.day);
    const month = new Date(`${first.slice(0, 7)}-01T12:00:00Z`);
    while (month.toISOString().slice(0, 10) <= end) {
      const day = month.toISOString().slice(0, 10);
      if (day >= first) dates.add(day);
      month.setUTCMonth(month.getUTCMonth() + 1);
    }
  }
  const cashByCurrency = new Map<string, Decimal>();
  const monthlyFlows = new Map<
    string,
    {
      income: Map<string, Decimal>;
      expense: Map<string, Decimal>;
    }
  >();
  const positions = new Map<
    string,
    {
      asset: "stocks" | "gold" | "pokemon";
      symbol: string;
      quantity: Decimal;
      average: Decimal;
      currency: string;
    }
  >();
  const saved = new Map<string, Quote>();
  let index = 0,
    closeIndex = 0,
    dayRates = rates;
  const points: HistoryPoint[] = [];
  for (const date of [...dates].sort()) {
    let locked = false;
    while (closeIndex < closes.length && closes[closeIndex].day <= date) {
      const c = closes[closeIndex++];
      if (Object.keys(c.rates).length) dayRates = c.rates;
      for (const q of c.quotes) saved.set(`${q.asset || ""}:${q.symbol}`, q);
      if (c.day === date) locked = true;
    }
    const available = new Map(saved);
    if (!locked)
      for (const q of quotes) {
        // fetched_at is the observation time; a provider's older trading date
        // does not make a newly observed quote historical data.
        if (Date.parse(q.fetched_at || q.updated_at) <= closingTimestamp(date))
          available.set(`${q.asset || ""}:${q.symbol}`, q);
      }
    // Today stays live until the scheduled close. Past FX uses the latest
    // available close; legacy dates without captured FX use the saved rate set.
    const fx = !locked && date === malaysiaDay() ? rates : dayRates;
    while (index < ordered.length && ordered[index].date <= date) {
      const e = ordered[index++];
      if (e.asset === "cash") {
        const amount = new Decimal(e.price).mul(e.kind === "income" ? 1 : -1);
        cashByCurrency.set(
          e.currency,
          (cashByCurrency.get(e.currency) || new Decimal(0)).plus(amount),
        );
        const month = e.date.slice(0, 7);
        const flows = monthlyFlows.get(month) || {
          income: new Map<string, Decimal>(),
          expense: new Map<string, Decimal>(),
        };
        const kind = e.kind === "income" ? "income" : "expense";
        flows[kind].set(
          e.currency,
          (flows[kind].get(e.currency) || new Decimal(0)).plus(e.price),
        );
        monthlyFlows.set(month, flows);
      } else {
        const key = `${e.asset}:${e.symbol}`;
        const p = positions.get(key) || {
          asset: e.asset,
          symbol: e.symbol,
          quantity: new Decimal(0),
          average: new Decimal(0),
          currency: e.valuation_currency || e.currency,
        };
        const qty = new Decimal(e.quantity);
        if (e.kind === "buy") {
          const price = convert(
            e.normalized_price ?? e.price,
            e.valuation_currency || e.currency,
            p.currency,
            fx,
          );
          p.average = p.average
            .mul(p.quantity)
            .plus(qty.mul(price))
            .div(p.quantity.plus(qty));
          p.quantity = p.quantity.plus(qty);
        } else {
          if (qty.gt(p.quantity))
            throw new Error(
              `Sale exceeds available ${e.symbol} quantity on ${e.date}.`,
            );
          p.quantity = p.quantity.minus(qty);
        }
        positions.set(key, p);
      }
    }
    const point: HistoryPoint = {
      date,
      timestamp: closingTimestamp(date),
      cash: 0,
      stocks: 0,
      gold: 0,
      pokemon: 0,
      income: 0,
      expense: 0,
    };
    const monthFlows = monthlyFlows.get(date.slice(0, 7));
    if (monthFlows) {
      for (const kind of ["income", "expense"] as const) {
        let total = new Decimal(0);
        for (const [c, amount] of monthFlows[kind])
          total = total.plus(convert(amount.toNumber(), c, currency, fx));
        point[kind] = total.toNumber();
      }
    }
    for (const [c, v] of cashByCurrency)
      point.cash += convert(v.toNumber(), c, currency, fx);
    for (const p of positions.values()) {
      if (p.quantity.lte(0)) continue;
      const q =
        available.get(`${p.asset}:${p.symbol}`) ||
        available.get(`:${p.symbol}`);
      point[p.asset] += convert(
        p.quantity.mul(q?.price ?? p.average).toNumber(),
        q?.currency || p.currency,
        currency,
        fx,
      );
    }
    // Only the first ever activity gets a zero opening point. Later ranges
    // retain their actual carried opening balances.
    if (date === first && ordered[0]?.date === first)
      points.push({
        ...point,
        timestamp: openingTimestamp(date),
        cash: 0,
        stocks: 0,
        gold: 0,
        pokemon: 0,
        income: 0,
        expense: 0,
        baseline: true,
      });
    points.push(point);
  }
  return points;
}
export function historyDateLabel(value: string, full = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(full ? { year: "numeric" as const } : {}),
  });
}
