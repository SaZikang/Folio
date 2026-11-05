import { malaysiaDay } from "./closing-time.ts";
import { catalogReference, catalogReferenceQuote } from "./pokemon-catalog.ts";
import {
  pokemonSearch,
  pokemonQuote,
  pokemonHistory,
  pokemonSets,
  linkPokemon,
} from "./pokemon.ts";
import { z } from "npm:zod@4";
import {
  authorize,
  providerKey,
  jsonFetch,
  failure,
  ApiError,
  notifyFailure,
} from "./server.ts";
const input = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("sets"),
    provider: z.literal("pokemon"),
    query: z.string().trim().min(2).max(80),
  }),
  z.object({
    action: z.literal("history"),
    provider: z.literal("pokemon"),
    symbol: z.string().min(1).max(100),
    days: z.union([z.literal(7), z.literal(30), z.literal(90), z.literal(365)]),
  }),
  z.object({
    action: z.literal("link"),
    provider: z.literal("pokemon"),
    symbol: z.string().min(1).max(100),
    target: z.string().min(1).max(100),
  }),
  z.object({ action: z.literal("fx") }),
  z.object({
    action: z.literal("search"),
    provider: z.enum(["stocks", "pokemon"]),
    query: z.string().trim().min(1).max(80),
    set_id: z.number().int().positive().optional(),
  }),
  z.object({
    action: z.literal("quote"),
    provider: z.enum(["stocks", "pokemon", "gold"]),
    symbol: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .regex(/^[\w.:-]+$/)
      .optional(),
  }),
]);
type Match = {
  symbol: string;
  name: string;
  currency: string;
  image?: string;
  price?: number;
  scale?: number;
};
function timestamp(value: unknown, fallback: string) {
  const date = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(date) ? new Date(date).toISOString() : fallback;
}
export async function POST(req: Request, trustedUserId?: string) {
  let userId = "",
    provider = "fx";
  try {
    const { admin, user } = await authorize(req, trustedUserId);
    userId = user.id;
    const parsed = input.safeParse(await req.json());
    if (!parsed.success)
      throw new ApiError("Enter a valid search term or asset identifier.");
    const body = parsed.data;
    if (body.action === "fx") {
      const d = await jsonFetch("https://open.er-api.com/v6/latest/USD");
      if (
        d.result !== "success" ||
        !d.rates?.USD ||
        Object.values(d.rates).some(
          (v) => !Number.isFinite(Number(v)) || Number(v) <= 0,
        )
      )
        throw new ApiError(
          "The exchange-rate provider returned incomplete rates.",
          502,
        );
      const { error } = await admin.from("fx").upsert({
        user_id: user.id,
        rates: d.rates,
        updated_at: timestamp(d.time_last_update_utc, new Date().toISOString()),
      });
      if (error) throw new ApiError("Exchange rates could not be saved.", 503);
      return Response.json({ ok: true });
    }
    provider = body.provider;
    if (body.action === "link") {
      await linkPokemon(user.id, body.symbol, body.target);
      return Response.json({ ok: true });
    }
    // Reference valuations are public, server-controlled catalog data. They
    // still require the same authenticated account and quote ownership checks.
    const reference =
      provider === "pokemon" && body.action === "quote" && body.symbol
        ? catalogReferenceQuote(body.symbol)
        : null;
    if (body.action === "history" && catalogReference(body.symbol))
      return Response.json({
        status: "reference_only",
        points: [],
        currency: "USD",
      });
    const key = reference ? "" : await providerKey(user.id, provider);
    if (body.action === "sets")
      return Response.json({
        results: await pokemonSets(user.id, key, body.query),
      });
    if (body.action === "history")
      return Response.json(
        await pokemonHistory(user.id, key, body.symbol, body.days),
      );
    const fetched = new Date().toISOString();
    let updatedAt = fetched,
      price = NaN,
      change: number | null = null,
      currency = "USD";
    let matches: Match[] = [];
    let metadata: Record<string, unknown> = {};
    let cardImage: string | null = null,
      cardName: string | null = null;
    if (provider === "stocks") {
      const search = async (term: string) => {
        const d = await jsonFetch(
          `https://www.alphavantage.co/query?function=SYMBOL_SEARCH&keywords=${encodeURIComponent(term)}&apikey=${encodeURIComponent(key)}`,
        );
        return (d.bestMatches || []).map((r: Record<string, string>) => ({
          symbol: r["1. symbol"],
          name: r["2. name"],
          currency: r["8. currency"] === "GBX" ? "GBP" : r["8. currency"],
          scale: r["8. currency"] === "GBX" ? 0.01 : 1,
        })) as Match[];
      };
      if (body.action === "search") matches = await search(body.query);
      else {
        if (!body.symbol) throw new ApiError("Select a stock first.");
        let { data: instrument } = await admin
          .from("instruments")
          .select("currency,price_scale")
          .eq("user_id", user.id)
          .eq("asset", provider)
          .eq("symbol", body.symbol)
          .maybeSingle();
        if (!instrument) {
          const found = (await search(body.symbol)).find(
            (r) => r.symbol === body.symbol,
          );
          if (!found)
            throw new ApiError(
              "Stock currency could not be verified. Search and select the stock again.",
            );
          instrument = {
            currency: found.currency,
            price_scale: found.scale || 1,
          };
          const { error } = await admin.from("instruments").upsert({
            user_id: user.id,
            asset: provider,
            symbol: found.symbol,
            currency: found.currency,
            name: found.name,
            price_scale: found.scale || 1,
          });
          if (error)
            throw new ApiError("Stock details could not be saved.", 503);
        }
        currency = instrument.currency;
        const d = await jsonFetch(
          `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(body.symbol)}&apikey=${encodeURIComponent(key)}`,
        );
        const q = d["Global Quote"];
        price = Number(q?.["05. price"]) * instrument.price_scale;
        const movement = Number(q?.["09. change"]) * instrument.price_scale;
        if (Number.isFinite(movement)) change = movement;
        if (q?.["07. latest trading day"])
          updatedAt = timestamp(
            q["07. latest trading day"] + "T23:59:00Z",
            fetched,
          );
        if (Date.parse(updatedAt) > Date.now()) updatedAt = fetched;
      }
    }
    if (provider === "pokemon") {
      if (body.action === "search")
        matches = await pokemonSearch(user.id, key, body.query, body.set_id);
      else {
        if (!body.symbol) throw new ApiError("Select a card first.");
        const q =
          reference ||
          (await pokemonQuote(user.id, key, body.symbol, !!trustedUserId));
        price = q.price;
        currency = q.currency;
        change = q.change;
        updatedAt = timestamp(q.updated_at, fetched);
        cardImage = q.image;
        cardName = q.name;
        metadata = q.metadata;
      }
    }
    if (provider === "gold") {
      const d = await jsonFetch("https://api.gold-api.com/price/XAU");
      price = Number(d.price);
      updatedAt = timestamp(d.updatedAt, fetched);
    }
    if (body.action === "search") {
      if (provider === "stocks" && matches.length) {
        const { error } = await admin.from("instruments").upsert(
          matches.map((r) => ({
            user_id: user.id,
            asset: provider,
            symbol: r.symbol,
            name: r.name,
            currency: r.currency,
            price_scale: r.scale || 1,
          })),
        );
        if (error)
          throw new ApiError("Search results could not be saved. Retry.", 503);
      }
      return Response.json({ results: matches });
    }
    if (!Number.isFinite(price) || price <= 0)
      throw new ApiError(
        "No market price is available for this asset. Your saved price is preserved.",
        502,
        "missing_price",
      );
    const symbol = provider === "gold" ? "XAU" : body.symbol!;
    if (
      provider === "pokemon" &&
      change === null &&
      !metadata.reference_price
    ) {
      const previous = new Date(`${malaysiaDay()}T12:00:00Z`);
      previous.setUTCDate(previous.getUTCDate() - 1);
      const day = previous.toISOString().slice(0, 10);
      const { data: close } = await admin
        .from("daily_closes")
        .select("quotes")
        .eq("user_id", user.id)
        .eq("day", day)
        .maybeSingle();
      const prior = close?.quotes?.find(
        (q: any) =>
          q.asset === "pokemon" &&
          q.symbol === symbol &&
          q.currency === "USD" &&
          q.metadata?.identity === metadata.identity,
      );
      if (prior && Number(prior.price) > 0) {
        change = price - Number(prior.price);
        metadata.daily_basis = "Previous Malaysia daily close";
      }
    }
    if (provider === "gold" && change === null) {
      let priorQuery = admin
        .from("quote_history")
        .select("price,currency")
        .eq("user_id", user.id)
        .eq("asset", provider)
        .eq("symbol", symbol)
        .lte("recorded_at", new Date(Date.now() - 20 * 3600000).toISOString())
        .gte("recorded_at", new Date(Date.now() - 28 * 3600000).toISOString())
        .order("recorded_at", { ascending: false })
        .limit(1);
      const { data: prior } = await priorQuery.maybeSingle();
      if (prior && prior.currency === currency)
        change = price - Number(prior.price);
    }
    const quote = {
      user_id: user.id,
      symbol,
      asset: provider,
      price,
      currency,
      change,
      updated_at: updatedAt,
      fetched_at: metadata.reference_price
        ? String(metadata.checked_at)
        : fetched,
      image: cardImage,
      name: cardName,
      metadata,
    };
    const { data: old } = await admin
      .from("quotes")
      .select("price,currency,updated_at,metadata")
      .eq("user_id", user.id)
      .eq("symbol", symbol)
      .eq("asset", provider)
      .maybeSingle();
    const sameSource =
      provider !== "pokemon" || old?.metadata?.identity === metadata.identity;
    if (old && sameSource && Date.parse(old.updated_at) > Date.parse(updatedAt))
      throw new ApiError(
        "The provider returned an older price. Your newer saved price is preserved.",
        502,
        "stale_provider",
      );
    const { error } = await admin
      .from("quotes")
      .upsert(quote, { onConflict: "user_id,asset,symbol" });
    if (error)
      throw new ApiError(
        "The price was fetched but could not be saved. Retry.",
        503,
      );
    // Re-reading a fixed reference is not a new market observation.
    const { error: historyError } = metadata.reference_price
      ? { error: null }
      : await admin.from("quote_history").insert({
          user_id: user.id,
          asset: provider,
          symbol,
          price,
          currency,
          provider:
            provider === "pokemon" ? String(metadata.identity) : provider,
        });
    if (historyError) console.error("Quote history could not be persisted.");
    if (
      old &&
      sameSource &&
      old.currency === currency &&
      Number(old.price) > 0 &&
      Math.abs(price / Number(old.price) - 1) >= 0.1
    )
      await admin.from("notifications").insert({
        user_id: user.id,
        title: "Large portfolio movement",
        body: `${symbol} moved at least 10% since your last refresh.`,
      });
    return Response.json({ quote });
  } catch (e) {
    if (userId) await notifyFailure(userId, provider, e);
    return failure(e);
  }
}
