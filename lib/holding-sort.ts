import { convert, type Entry, type Holding } from "./finance";

export const holdingSortOptions = [
  {
    value: "added-desc",
    label: "Date added: newest first",
    description: "When you first saved the holding",
  },
  {
    value: "added-asc",
    label: "Date added: oldest first",
    description: "When you first saved the holding",
  },
  { value: "price-desc", label: "Price: high to low" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "value-desc", label: "Total value: high to low" },
  { value: "value-asc", label: "Total value: low to high" },
  { value: "name-asc", label: "Name: A to Z" },
  { value: "name-desc", label: "Name: Z to A" },
  { value: "quantity-desc", label: "Quantity: high to low" },
  { value: "quantity-asc", label: "Quantity: low to high" },
  { value: "gain-desc", label: "Gain / loss: highest first" },
  { value: "gain-asc", label: "Gain / loss: lowest first" },
] as const;
export type HoldingSort = (typeof holdingSortOptions)[number]["value"];
const names = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
const key = (item: { asset: string; symbol: string }) =>
  `${item.asset}:${item.symbol}`;

/** Sorting changes presentation only. Unknown valuations stay last in either
 * direction; monetary comparisons use one currency rather than native amounts. */
export function sortHoldings(
  rows: Holding[],
  entries: Entry[],
  order: HoldingSort,
  currency: string,
  rates: Record<string, number>,
): Holding[] {
  const added = new Map<string, number>();
  for (const e of entries) {
    if (e.kind !== "buy") continue;
    const time = Date.parse(e.created_at || e.date);
    if (!Number.isFinite(time)) continue;
    const identity = key(e);
    added.set(identity, Math.min(added.get(identity) ?? Infinity, time));
  }
  const [field, direction] = order.split("-");
  const sign = direction === "asc" ? 1 : -1;
  const safe = (fn: () => number) => {
    try {
      const n = fn();
      return Number.isFinite(n) ? n : null;
    } catch {
      return null;
    }
  };
  const name = (h: Holding) => h.name.trim() || h.symbol;
  const tie = (a: Holding, b: Holding) =>
    names.compare(name(a), name(b)) || names.compare(key(a), key(b));
  return rows
    .map((h) => {
      let value: number | null = null;
      if (field === "added") value = added.get(key(h)) ?? null;
      else if (field === "quantity") value = h.quantity;
      else if (field !== "name" && h.quote) {
        value = safe(() => {
          const price = convert(
            h.quote!.price,
            h.quote!.currency,
            currency,
            rates,
          );
          if (field === "price") return price;
          const total = h.quantity * price;
          return field === "gain"
            ? total -
                convert(h.quantity * h.average, h.currency, currency, rates)
            : total;
        });
      }
      return { h, value };
    })
    .sort((a, b) => {
      if (field === "name")
        return sign * names.compare(name(a.h), name(b.h)) || tie(a.h, b.h);
      if (a.value === null) return b.value === null ? tie(a.h, b.h) : 1;
      if (b.value === null) return -1;
      return sign * (a.value - b.value) || tie(a.h, b.h);
    })
    .map((row) => row.h);
}
