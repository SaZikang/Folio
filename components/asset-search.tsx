"use client";

import { useEffect, useMemo, useState, useRef } from "react";
import { Check, TrendingUp } from "lucide-react";
import { convert } from "@/lib/finance";
import { api } from "@/lib/api";
import { searchPokemonCatalog } from "@/lib/pokemon-catalog";
import {
  createMarketSearch,
  idleSearch,
  type MarketMatch,
} from "@/lib/market-search";
import { Combobox, SelectField } from "./form-controls";

export default function AssetSearch({
  provider,
  selected,
  onSelect,
  baseCurrency = "USD",
  rates = { USD: 1 },
  allowReferences = true,
}: {
  provider: "stocks" | "pokemon";
  baseCurrency?: string;
  rates?: Record<string, number>;
  allowReferences?: boolean;
  selected: MarketMatch | null;
  onSelect: (match: MarketMatch | null) => void;
}) {
  const [query, setQuery] = useState(""),
    [setTerm, setSetQuery] = useState(""),
    [selectedSet, setSelectedSet] = useState<MarketMatch | null>(null),
    [setStateResult, setSetStateResult] = useState(idleSearch),
    [state, setState] = useState(idleSearch),
    [refreshing, setRefreshing] = useState(false),
    [quoteMessage, setQuoteMessage] = useState("");
  const selectedSymbol = useRef(selected?.symbol);
  selectedSymbol.current = selected?.symbol;
  useEffect(() => setQuoteMessage(""), [selected?.symbol]);
  const basePrice = (price: number) => {
    try {
      return new Intl.NumberFormat(undefined, {
        style: "currency",
        currency: baseCurrency,
      }).format(convert(price, "USD", baseCurrency, rates));
    } catch {
      return "Refresh exchange rates";
    }
  };
  const search = useMemo(
    () =>
      createMarketSearch(
        async (term, signal) => {
          // These explicitly requested references do not consume API credits.
          // Broad card-name searches still return the regular provider catalog.
          if (
            provider === "pokemon" &&
            allowReferences &&
            searchPokemonCatalog(
              term,
              selectedSet ? Number(selectedSet.symbol) : undefined,
            ).length &&
            (/\b(?:etb|booster|elite trainer)\b/i.test(term) ||
              /^#?0?52\s*\/\s*173$/i.test(term))
          )
            return [];
          const data = await api(
            "market",
            {
              provider,
              action: "search",
              query: term,
              ...(selectedSet ? { set_id: Number(selectedSet.symbol) } : {}),
            },
            "POST",
            signal,
          );
          return data.results as MarketMatch[];
        },
        setState,
        provider === "pokemon",
      ),
    [provider, selectedSet, allowReferences],
  );
  const setSearch = useMemo(
    () =>
      createMarketSearch(
        async (term, signal) =>
          (
            await api(
              "market",
              { provider: "pokemon", action: "sets", query: term },
              "POST",
              signal,
            )
          ).results,
        setSetStateResult,
      ),
    [],
  );
  useEffect(() => {
    if (provider === "pokemon") setSearch.update(selectedSet ? "" : setTerm);
    return setSearch.cancel;
  }, [setTerm, selectedSet, setSearch, provider]);
  useEffect(() => {
    search.update(selected ? "" : query);
    return search.cancel;
  }, [query, search, selected]);
  const references: MarketMatch[] =
    provider === "pokemon" && allowReferences && !selected
      ? searchPokemonCatalog(
          query,
          selectedSet ? Number(selectedSet.symbol) : undefined,
        )
      : [];
  const results: MarketMatch[] = [...references, ...state.results];
  return (
    <div className="asset-search">
      {provider === "pokemon" && (
        <label>
          Set (optional)
          <Combobox
            label="Pokemon set"
            value={setTerm}
            onValueChange={(value) => {
              setSetQuery(value);
              setSelectedSet(null);
              onSelect(null);
            }}
            placeholder="Filter by set, e.g. Base Set"
            searchIcon
            loading={
              setStateResult.status === "waiting" ||
              setStateResult.status === "loading"
            }
            error={setStateResult.error}
            onRetry={setSearch.retry}
            hint="English API catalog · four saved references also available"
            emptyMessage="Type a set name to filter cards."
            options={setStateResult.results.map((s) => ({
              value: s.symbol,
              label: s.name,
            }))}
            onChoose={(o) => {
              const match = setStateResult.results.find(
                (s) => s.symbol === o.value,
              );
              if (match) {
                setSelectedSet(match);
                setSetQuery(match.name);
                onSelect(null);
              }
            }}
          />
        </label>
      )}

      <label>
        {provider === "stocks"
          ? "Company or ticker"
          : "Card name, number or code"}
        <Combobox
          label={
            provider === "stocks"
              ? "Company or ticker"
              : "Card name, number or code"
          }
          value={query}
          onValueChange={(value) => {
            setQuery(value);
            if (selected) onSelect(null);
          }}
          placeholder={
            provider === "stocks"
              ? "Search a company or ticker"
              : "Card code, name or sealed product"
          }
          searchIcon
          loading={
            !references.length &&
            (state.status === "waiting" || state.status === "loading")
          }
          error={references.length ? "" : state.error}
          onRetry={search.retry}
          hint={
            provider === "pokemon"
              ? "Cards & sealed products · reference prices are dated, fixed snapshots."
              : "Suggestions appear as you type."
          }
          emptyMessage={
            query.trim().length < 2
              ? "Type at least 2 characters to search."
              : selected
                ? "Edit your search to choose another."
                : "No matches found. Try another name or code."
          }
          options={results.map((r) => ({
            value: r.symbol,
            label: r.name,
            description:
              provider === "pokemon"
                ? `${r.number || r.condition || ""} · ${r.rarity || "Rarity unavailable"} · ${r.price != null ? `USD ${r.price.toFixed(2)}` : "USD price unavailable"}${r.reference_price ? " · Fixed reference" : ""}`
                : `${r.symbol} · ${r.currency}`,
            icon: r.image ? (
              <img src={r.image} width={32} height={44} alt="" />
            ) : (
              <TrendingUp size={19} />
            ),
          }))}
          onChoose={(option) => {
            const match = results.find((r) => r.symbol === option.value);
            if (match) {
              onSelect(match);
              if (provider === "pokemon") setQuery(match.name);
              setQuoteMessage("");
            }
          }}
        />
      </label>
      {selected && (
        <div className="selected-asset">
          <span>
            <Check size={15} />{" "}
            {provider === "pokemon" ? "Item selected" : selected.symbol}
          </span>
          <strong>{selected.name}</strong>
          {provider === "pokemon" && (
            <>
              <small>
                {selected.rarity} · {selected.number}
              </small>
              {!!selected.prices?.length && (
                <label>
                  Condition &amp; printing
                  <SelectField
                    label="Card condition and printing"
                    value={selected.symbol}
                    options={selected.prices.map((p) => ({
                      value: p.symbol,
                      label: `${p.condition || "Condition not specified"} · ${p.variant || "Printing not specified"} — USD ${p.price.toFixed(2)}`,
                    }))}
                    onValueChange={(symbol) => {
                      const price = selected.prices?.find(
                        (p) => p.symbol === symbol,
                      );
                      if (price) onSelect({ ...selected, ...price });
                    }}
                  />
                </label>
              )}
              <small>
                {selected.price == null
                  ? "No TCGPlayer USD price for this card."
                  : `${selected.reference_price ? "Reference price" : "Market price"}: USD ${selected.price.toFixed(2)} · ${selected.condition || "Condition not specified"} · ${selected.variant || "Printing not specified"}`}
              </small>
              {selected.price != null && (
                <small>
                  {basePrice(selected.price)} in your base currency
                  {selected.updated_at
                    ? ` · ${selected.reference_price ? "Checked" : "Updated"} ${new Date(selected.updated_at).toLocaleString()}`
                    : ""}
                </small>
              )}
              {selected.reference_price ? (
                <>
                  <small>
                    {selected.api_note} Daily movement and market history are
                    unavailable for this reference.
                  </small>
                  <a
                    href={selected.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    View price source · {selected.source}
                  </a>
                </>
              ) : null}
              <button
                type="button"
                disabled={refreshing || !selected.price}
                onClick={async () => {
                  setRefreshing(true);
                  setQuoteMessage("");
                  try {
                    const result = await api("market", {
                      provider: "pokemon",
                      action: "quote",
                      symbol: selected.symbol,
                    });
                    if (selectedSymbol.current !== selected.symbol) return;
                    onSelect({
                      ...selected,
                      price: result.quote.price,
                      updated_at: result.quote.updated_at,
                      prices: selected.prices?.map((p) =>
                        p.symbol === selected.symbol
                          ? {
                              ...p,
                              price: result.quote.price,
                              updated_at: result.quote.updated_at,
                            }
                          : p,
                      ),
                    });
                    setQuoteMessage(
                      result.quote.metadata?.reference_price
                        ? "Saved reference loaded. Its original checked date is unchanged; this is not a new market price."
                        : result.quote.metadata?.history_status ===
                            "plan_restricted"
                          ? "Price refreshed. Provider history requires Pro; your saved portfolio history remains available."
                          : "Price refreshed.",
                    );
                  } catch (e) {
                    if (selectedSymbol.current === selected.symbol)
                      setQuoteMessage((e as Error).message);
                  } finally {
                    setRefreshing(false);
                  }
                }}
              >
                {refreshing
                  ? "Loading…"
                  : selected.reference_price
                    ? "Reload reference price"
                    : "Refresh selected price"}
              </button>
              {quoteMessage && <small role="status">{quoteMessage}</small>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
