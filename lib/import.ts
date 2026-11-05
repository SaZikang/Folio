import { Entry, validateEntry, holdings } from "./finance";
export function importFields(asset: string) {
  return asset === "cash"
    ? ["kind", "price", "currency", "date", "category", "description"]
    : asset === "gold"
      ? ["kind", "price", "invested", "quantity", "currency", "date"]
      : ["kind", "symbol", "name", "quantity", "price", "currency", "date"];
}
export function mapImportRows(
  raw: Record<string, string>[],
  mapping: Record<string, string>,
  asset: string,
  currency: string,
  existing: Entry[] = [],
  rates: Record<string, number> = {},
) {
  const errors: string[] = [];
  const fields = importFields(asset);
  const rows = raw.map((r, i) => {
    const e: Record<string, unknown> = {
      asset,
      quantity: asset === "cash" || asset === "pokemon" ? 1 : undefined,
      currency,
      category: "Other",
      symbol: asset === "gold" ? "XAU" : "",
      name: asset === "gold" ? "Gold" : "",
      kind: asset === "cash" ? "expense" : "buy",
      description: "",
    };
    for (const f of fields) if (mapping[f]) e[f] = r[mapping[f]]?.trim();
    if (asset === "stocks") e.symbol = String(e.symbol || "").toUpperCase();
    if (asset === "pokemon") e.symbol = String(e.symbol || "").toLowerCase();
    e.price = Number(e.price);
    if (asset === "gold" && mapping.invested && !mapping.quantity)
      e.quantity = Number(e.invested) / Number(e.price);
    e.quantity = Number(e.quantity);
    delete e.invested;
    try {
      validateEntry(e as unknown as Entry);
    } catch (err) {
      errors.push(`Row ${i + 2}: ${(err as Error).message}`);
    }
    return e;
  });
  if (asset !== "cash" && !errors.length) {
    const lastSequence = existing.reduce(
      (n, e) => Math.max(n, e.sequence || 0),
      0,
    );
    try {
      holdings(
        [
          ...existing,
          ...(rows.map((r, i) => ({
            ...r,
            id: `import-${i}`,
            sequence: lastSequence + i + 1,
          })) as Entry[]),
        ],
        [],
        rates,
      );
    } catch (e) {
      errors.push(`Portfolio validation: ${(e as Error).message}`);
    }
  }
  return { rows, errors };
}
