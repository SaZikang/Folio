/** User-requested catalog additions. These are dated reference valuations,
 * not a live feed, purchase cost, or a history of observed daily prices. */
export const referenceCheckedAt = "2026-11-05T09:00:24Z";
export const pokemonCatalog = [
  {
    symbol: "folio:sealed:astral-radiance-etb",
    name: "Astral Radiance Elite Trainer Box",
    set: "SWSH10: Astral Radiance",
    setId: 582,
    image:
      "https://images.pkmnprices.com/sealed_products/a97ac71647e164f941c4.webp",
    price: 123.81,
    condition: "Unopened",
    variant: "English · Regular ETB",
    rarity: "Sealed product",
    number: "",
    source: "TCGplayer via PkmnPrices public catalog",
    source_url: "https://www.pkmnprices.com/catalog/sealed/1570",
    aliases: ["astral radiance etb", "astral radiance elite trainer box"],
    api_note:
      "Sealed-product API prices require a paid PkmnPrices plan. This reference price stays fixed until updated.",
  },
  {
    symbol: "folio:sealed:pitch-black-booster-box",
    name: "Pitch Black Booster Box",
    set: "ME05: Pitch Black",
    setId: 1129,
    image:
      "https://images.pkmnprices.com/sealed_products/d81c7c51936d2e9d863f.webp",
    price: 176.9,
    condition: "Unopened",
    variant: "English · 36 booster packs",
    rarity: "Sealed product",
    number: "",
    source: "TCGplayer via PkmnPrices public catalog",
    source_url: "https://www.pkmnprices.com/catalog/sealed/6342",
    aliases: ["pitch black booster box", "putch black booster box"],
    api_note:
      "Sealed-product API prices require a paid PkmnPrices plan. This reference price stays fixed until updated.",
  },
  {
    symbol: "folio:sealed:prismatic-evolutions-etb",
    name: "Prismatic Evolutions Elite Trainer Box",
    set: "SV: Prismatic Evolutions",
    setId: 494,
    image:
      "https://images.pkmnprices.com/sealed_products/d68c0c12a825b73d6320.webp",
    price: 121.77,
    condition: "Unopened",
    variant: "English · Regular ETB",
    rarity: "Sealed product",
    number: "",
    source: "TCGplayer via PkmnPrices public catalog",
    source_url: "https://www.pkmnprices.com/catalog/sealed/572",
    aliases: [
      "prismatic evolutions etb",
      "prismatic evolution etb",
      "prisnatic evolution etb",
    ],
    api_note:
      "Sealed-product API prices require a paid PkmnPrices plan. This reference price stays fixed until updated.",
  },
  {
    symbol: "folio:card:sm12a-052-jp-ungraded",
    name: "Mewtwo & Mew-GX · Japanese #052/173",
    set: "TAG TEAM GX: Tag All Stars (SM12a)",
    setId: null,
    image:
      "https://storage.googleapis.com/images.pricecharting.com/o5e2blknky6shk3j/1600.jpg",
    price: 34.99,
    condition: "Ungraded",
    variant: "Japanese · Holofoil",
    rarity: "Double Rare",
    number: "052/173",
    source: "PriceCharting ungraded market value",
    source_url:
      "https://www.pricecharting.com/game/pokemon-japanese-tag-all-stars/mewtwo-%26-mew-gx-52",
    aliases: [
      "052/173",
      "52/173",
      "sm12a 052",
      "mewtwo mew jap",
      "mewtwo and mew",
      "mewtwo mew gx",
    ],
    api_note:
      "Japanese-card API coverage requires PkmnPrices Pro or above. This fixed ungraded reference is not a condition-specific Near Mint quote.",
  },
] as const;

function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9/]+/g, " ")
    .trim();
}
export function catalogMatch(item: (typeof pokemonCatalog)[number]) {
  return {
    ...item,
    currency: "USD",
    updated_at: referenceCheckedAt,
    reference_price: true,
    prices: [],
  };
}
export function searchPokemonCatalog(query: string, setId?: number) {
  const term = normalize(query).replace(/\s*\/\s*/g, "/");
  return pokemonCatalog
    .filter((item) => {
      if (setId && item.setId !== setId) return false;
      const names = [item.name, item.set, ...item.aliases].map(normalize);
      return (
        !term ||
        names.some((name) => name.includes(term)) ||
        term
          .split(" ")
          .every((word) => names.some((name) => name.includes(word)))
      );
    })
    .map(catalogMatch);
}
export function catalogReference(symbol: string) {
  const item = pokemonCatalog.find((item) => item.symbol === symbol);
  return item ? catalogMatch(item) : null;
}
export function catalogReferenceQuote(symbol: string) {
  const item = catalogReference(symbol);
  if (!item) return null;
  return {
    price: item.price,
    currency: item.currency,
    change: null,
    updated_at: item.updated_at,
    image: item.image,
    name: item.name,
    metadata: {
      identity: item.symbol,
      provider: "folio_reference",
      reference_price: true,
      checked_at: referenceCheckedAt,
      condition: item.condition,
      variant: item.variant,
      set: item.set,
      number: item.number,
      rarity: item.rarity,
      source: item.source,
      source_url: item.source_url,
      history_status: "reference_only",
      api_note: item.api_note,
    },
  };
}
