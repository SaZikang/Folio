export type MarketMatch = {
  symbol: string;
  name: string;
  currency: string;
  image?: string;
  price?: number;
  updated_at?: string;
  set?: string;
  number?: string;
  rarity?: string;
  condition?: string;
  variant?: string;
  reference_price?: boolean;
  source?: string;
  source_url?: string;
  api_note?: string;
  prices?: {
    symbol: string;
    price: number;
    condition: string;
    variant: string;
    updated_at: string;
  }[];
};
export type SearchState = {
  status: "idle" | "waiting" | "loading" | "success" | "error";
  results: MarketMatch[];
  error: string;
};
export const searchDelay = 400;
export const idleSearch: SearchState = {
  status: "idle",
  results: [],
  error: "",
};

export function createMarketSearch(
  request: (query: string, signal: AbortSignal) => Promise<MarketMatch[]>,
  publish: (state: SearchState) => void,
  allowSingleNumber = false,
) {
  const cache = new Map<string, { results: MarketMatch[]; at: number }>();
  let generation = 0,
    timer: ReturnType<typeof setTimeout> | undefined,
    controller: AbortController | undefined,
    lastQuery = "";
  function cancel() {
    generation++;
    clearTimeout(timer);
    controller?.abort();
  }
  function update(input: string, immediately = false) {
    cancel();
    const current = generation,
      query = input.trim();
    lastQuery = query;
    if (query.length < 2 && !(allowSingleNumber && /^\d$/.test(query))) {
      publish(idleSearch);
      return;
    }
    const key = query.toLowerCase(),
      cached = cache.get(key);
    if (cached && Date.now() - cached.at < 300_000) {
      publish({ status: "success", results: cached.results, error: "" });
      return;
    }
    publish({ status: "waiting", results: [], error: "" });
    timer = setTimeout(
      async () => {
        controller = new AbortController();
        const signal = controller.signal;
        publish({ status: "loading", results: [], error: "" });
        try {
          const results = await request(query, signal);
          if (current !== generation || signal.aborted) return;
          if (cache.size >= 24) cache.delete(cache.keys().next().value!);
          cache.set(key, { results, at: Date.now() });
          publish({ status: "success", results, error: "" });
        } catch (e) {
          if (current !== generation || signal.aborted) return;
          publish({
            status: "error",
            results: [],
            error:
              e instanceof Error
                ? e.message
                : "Search is unavailable. Try again.",
          });
        }
      },
      immediately ? 0 : searchDelay,
    );
  }
  return {
    update,
    cancel,
    retry() {
      cache.delete(lastQuery.toLowerCase());
      update(lastQuery, true);
    },
  };
}
