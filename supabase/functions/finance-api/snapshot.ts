import { authorize, readAll, failure, ApiError } from "./server.ts";
import { cash, holdings, convert, Entry, Quote } from "./finance.ts";
export async function POST(req: Request) {
  try {
    const { admin, user } = await authorize(req);
    const [entries, quotes, prefs, fx] = await Promise.all(
      ["entries", "quotes", "preferences", "fx"].map((t) =>
        readAll(admin, t, user.id),
      ),
    );
    const currency = prefs[0]?.base_currency || "MYR",
      rates = fx[0]?.rates || { USD: 1 };
    const values: Record<string, number> = {
      cash: cash(entries as Entry[], currency, rates),
      stocks: 0,
      pokemon: 0,
      gold: 0,
    };
    for (const h of holdings(entries as Entry[], quotes as Quote[], rates)) {
      if (!h.quantity) continue;
      if (!h.quote)
        throw new ApiError(
          "Refresh market prices to record a complete valuation.",
        );
      values[h.asset] += convert(
        h.quantity * h.quote.price,
        h.quote.currency,
        currency,
        rates,
      );
    }
    const { data: recent } = await admin
      .from("snapshots")
      .select("values,currency")
      .eq("user_id", user.id)
      .order("recorded_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (
      !recent ||
      recent.currency !== currency ||
      Object.keys(values).some(
        (k) => Math.abs(Number(recent.values[k]) - values[k]) > 0.000001,
      )
    ) {
      const { error } = await admin
        .from("snapshots")
        .insert({ user_id: user.id, values, currency });
      if (error) throw new ApiError("The valuation could not be saved.", 503);
    }
    return Response.json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
