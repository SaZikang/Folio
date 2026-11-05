import Decimal from "npm:decimal.js@10.6.0";

export type Entry = {
  id: string;
  kind: "income" | "expense" | "buy" | "sell";
  asset: "cash" | "stocks" | "pokemon" | "gold";
  symbol: string;
  name: string;
  quantity: number;
  price: number;
  currency: string;
  date: string;
  category: string;
  description: string;
  image?: string;
  import_id?: string;
  created_at?: string;
  sequence?: number;
  valuation_currency?: string | null;
  normalized_price?: number | null;
};
export type Quote = {
  symbol: string;
  asset?: string;
  price: number;
  currency: string;
  change: number | null;
  updated_at: string;
  fetched_at?: string;
  metadata?: {
    provider?: string;
    condition?: string;
    variant?: string;
    set?: string;
    number?: string;
    rarity?: string;
    source?: string;
    history_status?: string;
    daily_basis?: string;
    reference_price?: boolean;
    checked_at?: string;
    source_url?: string;
    api_note?: string;
  };
  image?: string | null;
  name?: string | null;
};
export type Sale = {
  id: string;
  date: string;
  symbol: string;
  asset: string;
  quantity: number;
  proceeds: number;
  cost: number;
  realized: number;
  currency: string;
};
export type Holding = {
  symbol: string;
  name: string;
  asset: string;
  currency: string;
  quantity: number;
  average: number;
  realized: number;
  image?: string;
  quote?: Quote;
  sales: Sale[];
};

/** Server-normalized prices preserve the FX conversion recorded with each trade.
 * Original amounts remain available for history and editing. */
export function holdings(
  entries: Entry[],
  quotes: Quote[] = [],
  rates: Record<string, number> = {},
): Holding[] {
  const map = new Map<string, Holding>();
  const ordered = [...entries].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.sequence != null && b.sequence != null
        ? a.sequence - b.sequence
        : 0) ||
      (a.created_at || "").localeCompare(b.created_at || "") ||
      a.id.localeCompare(b.id),
  );
  for (const e of ordered) {
    if (e.asset === "cash") continue;
    const id = `${e.asset}:${e.symbol}`;
    const h = map.get(id) || {
      symbol: e.symbol,
      name: e.name,
      asset: e.asset,
      currency: e.valuation_currency || e.currency,
      quantity: 0,
      average: 0,
      realized: 0,
      image: e.image,
      sales: [],
    };
    const q = new Decimal(e.quantity);
    const p = new Decimal(
      convert(
        e.normalized_price ?? e.price,
        e.valuation_currency || e.currency,
        h.currency,
        rates,
      ),
    );
    if (e.kind === "buy") {
      h.average = new Decimal(h.quantity)
        .mul(h.average)
        .add(q.mul(p))
        .div(new Decimal(h.quantity).add(q))
        .toNumber();
      h.quantity = new Decimal(h.quantity).add(q).toNumber();
    } else {
      if (q.gt(h.quantity))
        throw new Error(
          `Sale exceeds available ${e.symbol} quantity on ${e.date}.`,
        );
      const realized = p.minus(h.average).mul(q).toNumber();
      h.sales.push({
        id: e.id,
        date: e.date,
        symbol: e.symbol,
        asset: e.asset,
        quantity: e.quantity,
        proceeds: p.mul(q).toNumber(),
        cost: new Decimal(h.average).mul(q).toNumber(),
        realized,
        currency: h.currency,
      });
      h.realized = new Decimal(h.realized).add(realized).toNumber();
      h.quantity = new Decimal(h.quantity).minus(q).toNumber();
    }
    h.quote = quotes.find(
      (x) => x.symbol === e.symbol && (!x.asset || x.asset === e.asset),
    );
    if (!h.image && h.quote?.image) h.image = h.quote.image;
    if (!h.name && h.quote?.name) h.name = h.quote.name;
    map.set(id, h);
  }
  return [...map.values()];
}
export function convert(
  amount: number,
  from: string,
  to: string,
  rates: Record<string, number>,
) {
  if (from === to || amount === 0) return amount;
  if (!rates[from] || !rates[to])
    throw new Error(
      `Exchange rate unavailable for ${from}/${to}. Refresh rates to calculate totals.`,
    );
  return new Decimal(amount).div(rates[from]).mul(rates[to]).toNumber();
}
export function cash(
  entries: Entry[],
  base: string,
  rates: Record<string, number>,
) {
  return entries
    .filter((e) => e.asset === "cash")
    .reduce(
      (v, e) =>
        v +
        convert(e.price, e.currency, base, rates) *
          (e.kind === "income" ? 1 : -1),
      0,
    );
}
export function dateKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function today() {
  return dateKey(new Date());
}
export function validateEntry(e: Entry) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(e.date) ||
    e.date > today() ||
    !Number.isFinite(Date.parse(e.date)) ||
    new Date(e.date + "T12:00:00Z").toISOString().slice(0, 10) !== e.date
  )
    throw new Error("Choose a valid date today or earlier.");
  if (
    !Number.isFinite(e.price) ||
    e.price <= 0 ||
    !Number.isFinite(e.quantity) ||
    e.quantity <= 0
  )
    throw new Error("Price and quantity must be positive numbers.");
  if (!/^[A-Z]{3}$/.test(e.currency))
    throw new Error("Choose a three-letter currency.");
  if (e.asset !== "cash" && !e.symbol)
    throw new Error("Select an asset first.");
  if (e.asset === "cash" && e.quantity !== 1)
    throw new Error("Cash entries use one amount per transaction.");
  if (e.asset === "cash" && !["income", "expense"].includes(e.kind))
    throw new Error("Cash entries must be income or expenses.");
  if (e.asset !== "cash" && !["buy", "sell"].includes(e.kind))
    throw new Error("Investment entries must be purchases or sales.");
}

export function valuePortfolio(
  entries: Entry[],
  quotes: Quote[],
  rates: Record<string, number>,
  base: string,
) {
  const totals: Record<string, number> = {
    cash: 0,
    stocks: 0,
    gold: 0,
    pokemon: 0,
  };
  const errors: Record<string, string> = {};
  let positions: Holding[] = [];
  try {
    totals.cash = cash(entries, base, rates);
  } catch (e) {
    errors.cash = (e as Error).message;
  }
  try {
    positions = holdings(entries, quotes, rates);
  } catch (e) {
    for (const asset of new Set(
      entries.filter((e) => e.asset !== "cash").map((e) => e.asset),
    ))
      errors[asset] = (e as Error).message;
  }
  for (const h of positions) {
    if (!h.quantity) continue;
    if (!h.quote) {
      errors[h.asset] =
        `Refresh ${h.symbol} on its portfolio page to calculate its market value.`;
      continue;
    }
    try {
      totals[h.asset] += convert(
        h.quantity * h.quote.price,
        h.quote.currency,
        base,
        rates,
      );
    } catch (e) {
      errors[h.asset] = (e as Error).message;
    }
  }
  return { totals, holdings: positions, errors };
}
