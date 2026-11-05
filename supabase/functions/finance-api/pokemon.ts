import { PkmnPrices, PkmnPricesError } from "npm:@pkmnprices/sdk@4.1.0";
import { createHash } from "node:crypto";
import { admin, ApiError } from "./server.ts";
import {
  usdPrices,
  samePrinting,
  cardSearchParams,
  legacyCardIdentity,
  dailyMarketChange,
  type PokemonCard,
  type PokemonPrice,
} from "./pokemon-model.ts";
const client = (key: string) =>
  new PkmnPrices({ apiKey: key, maxRetries: 0, timeoutMs: 12000 });
const scope = (key: string) => createHash("sha256").update(key).digest("hex");
const symbolFor = (id: number, p: PokemonPrice) =>
  `pkmn:${id}:${createHash("sha256")
    .update(`${p.condition || ""}|${p.variant || ""}`)
    .digest("hex")
    .slice(0, 16)}`;
export async function pkmnCached<T>(
  uid: string,
  key: string,
  request: string,
  ttl: number,
  load: () => Promise<T>,
  force = false,
): Promise<T> {
  const hashed = scope(key);
  const { data: cached, error: cacheError } = await admin
    .from("provider_cache")
    .select("payload,expires_at")
    .eq("user_id", uid)
    .eq("scope", hashed)
    .eq("request", request)
    .maybeSingle();
  if (cacheError)
    throw new ApiError(
      "The card cache is unavailable. Your saved values are preserved.",
      503,
    );
  if (!force && cached && Date.parse(cached.expires_at) > Date.now())
    return cached.payload as T;
  const { data: cooldown, error: cooldownError } = await admin
    .from("provider_cooldowns")
    .select("until_at,reason")
    .eq("user_id", uid)
    .eq("scope", hashed)
    .maybeSingle();
  if (cooldownError)
    throw new ApiError("The provider limit could not be checked.", 503);
  if (cooldown && Date.parse(cooldown.until_at) > Date.now())
    throw new ApiError(cooldown.reason, 429, "provider_limit");
  try {
    const value = await load();
    const { error } = await admin.from("provider_cache").upsert({
      user_id: uid,
      scope: hashed,
      request,
      payload: value,
      expires_at: new Date(Date.now() + ttl).toISOString(),
    });
    if (error)
      throw new ApiError(
        "Card data was received but could not be cached. Retry.",
        503,
      );
    return value;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (e instanceof PkmnPricesError) {
      if (e.status === 429) {
        const daily = e.code === "credit_limit_exceeded";
        const nextUtc = new Date();
        nextUtc.setUTCHours(24, 0, 0, 0);
        const duration = daily
          ? nextUtc.getTime() - Date.now()
          : Math.max(e.retryAfterMs || 60000, 1000);
        const message = daily
          ? "PkmnPrices daily credits are used up. They reset at 00:00 UTC. Saved prices are preserved."
          : "PkmnPrices request limit reached. Wait a minute before retrying. Saved prices are preserved.";
        await admin.from("provider_cooldowns").upsert({
          user_id: uid,
          scope: hashed,
          until_at: new Date(Date.now() + duration).toISOString(),
          reason: message,
        });
        throw new ApiError(message, 429, "provider_limit");
      }
      if (e.status === 403)
        throw new ApiError(
          "This data is not included in your PkmnPrices plan. No upgrade has been made.",
          403,
          "plan_restricted",
        );
      if (e.status === 401)
        throw new ApiError(
          "PkmnPrices rejected this API key. Test a valid key in Settings.",
          400,
          "key_problem",
        );
      if (e.status === 404)
        throw new ApiError(
          "PkmnPrices could not find this card. Link the correct card before refreshing.",
          404,
          "card_not_found",
        );
    }
    throw new ApiError(
      "PkmnPrices is unavailable. Your last saved prices are preserved. Retry later.",
      502,
      "provider_error",
    );
  }
}
export async function validatePkmnKey(uid: string, key: string) {
  await pkmnCached(
    uid,
    key,
    "validate",
    60000,
    () =>
      client(key).cards.list({
        name: "Pikachu",
        per_page: 1,
        language: "English",
        currency: "usd",
      }),
    true,
  );
}
async function getCard(
  uid: string,
  key: string,
  id: number,
  force = false,
): Promise<PokemonCard> {
  return pkmnCached(
    uid,
    key,
    `card:${id}`,
    900000,
    () => client(key).cards.get(id, { currency: "usd" }),
    force,
  );
}
export async function pokemonSets(uid: string, key: string, query: string) {
  const sets = await pkmnCached(
    uid,
    key,
    `sets:${query.toLowerCase()}`,
    86400000,
    () =>
      client(key).sets.list({ name: query, language: "English", per_page: 5 }),
  );
  return sets.data.map((s) => ({
    symbol: String(s.id),
    name: s.name,
    currency: "USD",
  }));
}
async function mappedChoices(uid: string, card: PokemonCard) {
  const prices = usdPrices(card);
  const { data: existing, error } = await admin
    .from("pokemon_mappings")
    .select("*")
    .eq("user_id", uid)
    .eq("card_id", card.id);
  if (error)
    throw new ApiError("Saved card identities could not be loaded.", 503);
  const mappings = prices.map((p) => ({
    user_id: uid,
    symbol:
      existing?.find(
        (m) =>
          m.condition === (p.condition || "") &&
          m.variant === (p.variant || ""),
      )?.symbol || symbolFor(card.id, p),
    card_id: card.id,
    condition: p.condition || "",
    variant: p.variant || "",
    name: card.name,
    set_name: card.set.name,
    number: card.number || "",
    rarity: card.rarity,
    image: card.image_url,
  }));
  if (mappings.length) {
    const { error: saveError } = await admin
      .from("pokemon_mappings")
      .upsert(mappings);
    if (saveError) throw new ApiError("Card details could not be saved.", 503);
  }
  return prices.map((p, i) => ({
    symbol: mappings[i].symbol,
    price: p.market_price,
    condition: p.condition || "",
    variant: p.variant || "",
    updated_at: p.created_at,
  }));
}
export async function pokemonSearch(
  uid: string,
  key: string,
  query: string,
  setId?: number,
) {
  const params = cardSearchParams(query, setId);
  const search = await pkmnCached(
    uid,
    key,
    `search:${JSON.stringify(params)}`,
    900000,
    async () => {
      const direct = query.match(/^(?:id:|pkmn:)(\d+)(?::[a-f0-9]+)?$/i);
      if (direct) return { data: [await getCard(uid, key, Number(direct[1]))] };
      return client(key).cards.list(params);
    },
  );
  const cards: PokemonCard[] = [];
  // Five results bound credit cost; never auto-paginate an entire catalog.
  for (let i = 0; i < search.data.length; i += 2)
    cards.push(
      ...(await Promise.all(
        search.data.slice(i, i + 2).map((c) => getCard(uid, key, c.id)),
      )),
    );
  return Promise.all(
    cards.map(async (c) => {
      const prices = await mappedChoices(uid, c),
        p = prices[0];
      return {
        symbol: p?.symbol || `pkmn:${c.id}:unpriced`,
        name: `${c.name} · ${c.set.name} #${c.number || ""}`,
        currency: "USD",
        image: c.image_url || undefined,
        price: p?.price,
        updated_at: p?.updated_at,
        set: c.set.name,
        number: c.total_set_number
          ? `${c.number}/${c.total_set_number}`
          : c.number,
        rarity: c.rarity,
        condition: p?.condition,
        variant: p?.variant,
        prices,
      };
    }),
  );
}
async function mappingFor(
  uid: string,
  key: string,
  symbol: string,
): Promise<any> {
  const { data, error } = await admin
    .from("pokemon_mappings")
    .select("*")
    .eq("user_id", uid)
    .eq("symbol", symbol)
    .maybeSingle();
  if (error) throw new ApiError("Saved card identity could not be read.", 503);
  if (data) return data;
  const { data: entry } = await admin
    .from("entries")
    .select("name")
    .eq("user_id", uid)
    .eq("asset", "pokemon")
    .eq("symbol", symbol)
    .limit(1)
    .maybeSingle();
  const identity = entry && legacyCardIdentity(entry.name, symbol);
  if (identity) {
    const sets = await pkmnCached(
      uid,
      key,
      `legacy-set:${identity.set}`,
      86400000,
      () =>
        client(key).sets.list({
          name: identity.set,
          language: "English",
          per_page: 5,
        }),
    );
    const exactSets = sets.data.filter(
      (s) => s.name.toLowerCase() === identity.set.toLowerCase(),
    );
    if (exactSets.length === 1) {
      const result = await pkmnCached(
        uid,
        key,
        `legacy-card:${exactSets[0].id}:${identity.number}`,
        900000,
        () =>
          client(key).cards.list({
            set_id: exactSets[0].id,
            number: identity.number,
            language: "English",
            per_page: 5,
          }),
      );
      const matches = result.data.filter(
        (c) => c.name.toLowerCase() === identity.name.toLowerCase(),
      );
      if (matches.length === 1) {
        const card = await getCard(uid, key, matches[0].id),
          prices = usdPrices(card);
        // Never guess between multiple printings on an old provider's holding.
        const nearMint = prices.filter((p) => p.condition === "Near Mint");
        if (nearMint.length === 1) {
          const choices = await mappedChoices(uid, card);
          const target = choices.find(
            (p) =>
              p.condition === nearMint[0].condition &&
              p.variant === nearMint[0].variant,
          )!.symbol;
          await linkPokemon(uid, symbol, target);
          return mappingFor(uid, key, symbol);
        }
      }
    }
  }
  throw new ApiError(
    "Link this saved holding to its PkmnPrices card and printing. Your quantities, cost basis and cached prices are preserved.",
    409,
    "card_link_required",
  );
}
export async function linkPokemon(uid: string, symbol: string, target: string) {
  const { data: entry, error: entryError } = await admin
    .from("entries")
    .select("id")
    .eq("user_id", uid)
    .eq("asset", "pokemon")
    .eq("symbol", symbol)
    .limit(1)
    .maybeSingle();
  if (entryError || !entry)
    throw new ApiError("Select one of your saved Pokemon holdings.");
  const { data: m, error } = await admin
    .from("pokemon_mappings")
    .select("*")
    .eq("user_id", uid)
    .eq("symbol", target)
    .single();
  if (error || !m)
    throw new ApiError(
      "Search and select the correct PkmnPrices printing first.",
    );
  const { error: saveError } = await admin
    .from("pokemon_mappings")
    .upsert({ ...m, symbol, updated_at: new Date().toISOString() });
  if (saveError) throw new ApiError("The card link could not be saved.", 503);
  // Financial entries and all original amounts/identifiers stay untouched.
  await admin.from("provider_cache").delete().eq("user_id", uid);
  await admin
    .from("pokemon_market_history")
    .delete()
    .eq("user_id", uid)
    .eq("symbol", symbol);
}
export async function pokemonHistory(
  uid: string,
  key: string,
  symbol: string,
  days = 7,
) {
  const m = await mappingFor(uid, key, symbol);
  const result = await pkmnCached<any>(
    uid,
    key,
    `history:${m.card_id}:${m.condition}:${m.variant}:${days}`,
    86400000,
    async () => {
      try {
        const page = await client(key).cards.priceHistory(m.card_id, {
          currency: "usd",
          period: `${days}d`,
          ...(m.condition ? { condition: m.condition } : {}),
          ...(m.variant ? { variant: m.variant } : {}),
          limit: Math.min(days + 1, 365),
          page: 1,
        });
        const points = page.data
          .filter(
            (p) =>
              p.source === "tcgplayer" &&
              p.currency === "USD" &&
              samePrinting(p, m) &&
              Number.isFinite(p.avg) &&
              p.avg > 0,
          )
          .map((p) => ({ date: p.date, price: p.avg }));
        return {
          status: "available",
          points,
          ...(m.condition ? { condition: m.condition } : {}),
          ...(m.variant ? { variant: m.variant } : {}),
          source: "TCGPlayer daily average",
          currency: "USD",
          fetched_at: new Date().toISOString(),
          partial: page.pagination.total_pages > 1,
        };
      } catch (e) {
        if (e instanceof PkmnPricesError && e.status === 403)
          return {
            status: "plan_restricted",
            points: [],
            currency: "USD",
            source: "TCGPlayer",
            condition: m.condition,
            variant: m.variant,
          };
        throw e;
      }
    },
  );
  if (result.status === "available" && result.points.length) {
    const { error } = await admin.from("pokemon_market_history").upsert(
      result.points.map((p: any) => ({
        user_id: uid,
        symbol,
        date: p.date,
        price: p.price,
        currency: "USD",
        condition: m.condition,
        variant: m.variant,
        fetched_at: result.fetched_at,
      })),
      { onConflict: "user_id,symbol,date" },
    );
    if (error) throw new ApiError("Market history could not be saved.", 503);
  }
  return result;
}
export async function pokemonQuote(
  uid: string,
  key: string,
  symbol: string,
  force = false,
) {
  const m = await mappingFor(uid, key, symbol),
    card = await getCard(uid, key, m.card_id, force);
  const price = usdPrices(card).find(
    (p) =>
      (p.condition || "") === m.condition && (p.variant || "") === m.variant,
  );
  if (!price)
    throw new ApiError(
      "No TCGPlayer USD price is available for this condition and printing. Your saved quote is preserved.",
      502,
      "missing_price",
    );
  const history = await pokemonHistory(uid, key, symbol, 2).catch(() => null);
  const change =
    history?.status === "available"
      ? dailyMarketChange(price.market_price, price.created_at, history.points)
      : null;
  return {
    price: price.market_price,
    currency: "USD",
    change,
    updated_at: price.created_at,
    image: card.image_url,
    name: `${card.name} · ${card.set.name} #${card.number}`,
    metadata: {
      provider: "pkmnprices",
      identity: symbolFor(card.id, price),
      card_id: card.id,
      set: card.set.name,
      number: card.number,
      rarity: card.rarity,
      condition: m.condition,
      variant: m.variant,
      source: "TCGPlayer",
      history_status: history?.status || "unavailable",
      daily_basis:
        change !== null ? "Previous TCGPlayer daily average" : undefined,
    },
  };
}
