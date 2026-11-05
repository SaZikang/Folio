/** PkmnPrices identity is specific to the card, printing and condition. */
export type PokemonPrice = {
  source: string;
  currency: string;
  condition: string | null;
  variant: string | null;
  market_price: number;
  created_at: string;
};
export type PokemonCard = {
  id: number;
  name: string;
  image_url: string | null;
  number: string | null;
  total_set_number: string | null;
  rarity: string | null;
  set: { id: number; name: string };
  prices: PokemonPrice[];
};
export function usdPrices(card: PokemonCard) {
  return card.prices
    .filter(
      (p) =>
        p.source === "tcgplayer" &&
        p.currency.toUpperCase() === "USD" &&
        Number.isFinite(p.market_price) &&
        p.market_price > 0,
    )
    .sort(
      (a, b) =>
        (a.condition === "Near Mint" ? -1 : 0) -
          (b.condition === "Near Mint" ? -1 : 0) ||
        (a.variant || "").localeCompare(b.variant || ""),
    );
}
export function cardSearchParams(query: string, setId?: number) {
  const term = query.trim();
  const params: {
    name?: string;
    number?: string;
    total_set_number?: string;
    set_id?: number;
    tcg_player_id?: number;
    per_page: number;
    language: string;
  } = { per_page: 5, language: "English", ...(setId ? { set_id: setId } : {}) };
  const tcg = term.match(/^(?:tcg|tcgplayer):(\d+)$/i);
  if (tcg) {
    params.tcg_player_id = Number(tcg[1]);
    return params;
  }
  const number = term.match(/^#?([\w]*\d[\w]*)(?:\s*\/\s*(\d+))?$/);
  if (number) {
    params.number = number[1];
    if (number[2]) params.total_set_number = number[2];
  } else params.name = term;
  return params;
}
export function dailyMarketChange(
  current: number,
  currentDate: string,
  history: { date: string; price: number }[],
) {
  if (
    typeof currentDate !== "string" ||
    !/^\d{4}-\d{2}-\d{2}/.test(currentDate)
  )
    return null;
  const day = new Date(currentDate.slice(0, 10) + "T12:00:00Z");
  if (!Number.isFinite(day.getTime())) return null;
  day.setUTCDate(day.getUTCDate() - 1);
  const previous = history.find(
    (p) => p.date === day.toISOString().slice(0, 10),
  );
  return previous && previous.price > 0 ? current - previous.price : null;
}
export function legacyCardIdentity(name: string, symbol: string) {
  const match = name.match(/^(.*?)\s*·\s*(.*?)\s*#([^\s]+)$/);
  if (!match) return null;
  return {
    name: match[1].trim(),
    set: match[2].trim(),
    number: match[3] || symbol.split("-").at(-1),
  };
}

export function samePrinting(
  a: { condition?: string | null; variant?: string | null },
  b: { condition?: string | null; variant?: string | null },
) {
  return (
    (a.condition || "") === (b.condition || "") &&
    (a.variant || "") === (b.variant || "")
  );
}
