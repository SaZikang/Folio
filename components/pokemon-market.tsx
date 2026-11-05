"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { db } from "@/lib/supabase";
import type { Holding } from "@/lib/finance";
import { convert } from "@/lib/finance";
import type { MarketMatch } from "@/lib/market-search";
import AssetSearch from "./asset-search";
import { SelectField } from "./form-controls";
import { Chart, Empty, Modal } from "./primitives";
export function PokemonMarketHistory({
  holdings,
  currency,
  rates,
  uid,
}: {
  holdings: Holding[];
  currency: string;
  rates: Record<string, number>;
  uid: string;
}) {
  const cards = holdings.filter((h) => h.asset === "pokemon");
  const [symbol, setSymbol] = useState(cards[0]?.symbol || ""),
    [days, setDays] = useState("7"),
    [rows, setRows] = useState<{ date: string; price: number }[]>([]),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [partial, setPartial] = useState(false);
  const active = cards.some((c) => c.symbol === symbol)
    ? symbol
    : cards[0]?.symbol || "";
  useEffect(() => {
    let cancelled = false;
    setRows([]);
    setMessage("");
    setPartial(false);
    if (!active) return;
    const cutoff = new Date();
    cutoff.setUTCDate(cutoff.getUTCDate() - Number(days));
    void db
      .from("pokemon_market_history")
      .select("date,price")
      .eq("user_id", uid)
      .eq("symbol", active)
      .gte("date", cutoff.toISOString().slice(0, 10))
      .order("date")
      .then(({ data, error }) => {
        if (!cancelled) {
          if (error) setMessage("Saved market history could not be loaded.");
          else setRows(data || []);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [active, days, uid]);
  let data: { date: string; pokemon: number }[] = [];
  let issue = "";
  try {
    data = rows.map((r) => ({
      date: r.date,
      pokemon: convert(r.price, "USD", currency, rates),
    }));
  } catch (e) {
    issue = (e as Error).message;
  }
  return (
    <section className="panel">
      <div className="section-heading">
        <h2>Card market history</h2>
        <span className="pill">PkmnPrices</span>
      </div>
      {cards.length ? (
        <>
          <div className="form-grid">
            <label>
              Card
              <SelectField
                label="Market history card"
                value={active}
                onValueChange={(v) => {
                  setSymbol(v);
                  setRows([]);
                  setMessage("");
                }}
                options={cards.map((h) => ({ value: h.symbol, label: h.name }))}
              />
            </label>
            <label>
              Period
              <SelectField
                label="Market history period"
                value={days}
                onValueChange={setDays}
                options={[
                  { value: "7", label: "1 week" },
                  { value: "30", label: "1 month" },
                  { value: "90", label: "3 months" },
                  { value: "365", label: "1 year" },
                ]}
              />
            </label>
          </div>
          <button
            disabled={busy || !active}
            onClick={async () => {
              setBusy(true);
              setMessage("");
              try {
                const result = await api("market", {
                  provider: "pokemon",
                  action: "history",
                  symbol: active,
                  days: Number(days),
                });
                setPartial(!!result.partial);
                if (result.status === "reference_only")
                  setMessage(
                    "This item uses a fixed reference price. Provider market history is unavailable; your purchase and portfolio history remain available above.",
                  );
                else if (result.status === "plan_restricted")
                  setMessage(
                    "PkmnPrices historical prices require Pro or higher. Your saved portfolio history remains available above.",
                  );
                else {
                  setRows(result.points || []);
                  setMessage(
                    result.points?.length
                      ? "TCGPlayer daily averages for this exact condition and printing."
                      : "PkmnPrices has no historical prices for this condition and printing.",
                  );
                }
              } catch (e) {
                setMessage((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Loading history…" : "Load market history"}
          </button>
          {busy && !rows.length && (
            <div
              className="skeleton"
              style={{ height: 180, marginTop: 18 }}
              aria-label="Loading market history"
            />
          )}
          {data.length > 0 && (
            <Chart data={data} series={["pokemon"]} currency={currency} />
          )}
          {!data.length && !busy && !message && (
            <p className="muted">
              Load provider history when your API plan includes it. Free
              accounts still build portfolio history from saved prices.
            </p>
          )}
          {(message || issue) && (
            <p role="status" className="chart-note">
              {issue || message}
            </p>
          )}
          {partial && (
            <p className="chart-note">
              This is the available page of provider data; gaps have not been
              filled.
            </p>
          )}
          <p className="chart-note">
            USD source prices are converted into {currency}. This chart shows
            card market averages, separate from your collection value and
            Malaysia daily closes.
          </p>
        </>
      ) : (
        <Empty
          title="A price story for every card"
          body="Add a card to view its market history when your PkmnPrices plan supports it."
        />
      )}
    </section>
  );
}
export function PokemonLink({
  holding,
  close,
  saved,
}: {
  holding: Holding;
  close: () => void;
  saved: () => Promise<void>;
}) {
  const [selected, setSelected] = useState<MarketMatch | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <Modal title="Link saved Pokemon card" close={close}>
      <p>
        Choose the exact card, condition and printing for {holding.name}. Your
        original quantities, purchases, sales and cost basis are kept.
      </p>
      <AssetSearch
        provider="pokemon"
        allowReferences={false}
        selected={selected}
        onSelect={setSelected}
      />
      {error && (
        <p role="alert" className="loss">
          {error}
        </p>
      )}
      <div className="actions">
        <button onClick={close} disabled={busy}>
          Cancel
        </button>
        <button
          className="primary"
          disabled={busy || !selected?.price}
          onClick={async () => {
            if (!selected) return;
            setBusy(true);
            setError("");
            try {
              await api("market", {
                provider: "pokemon",
                action: "link",
                symbol: holding.symbol,
                target: selected.symbol,
              });
              await api("market", {
                provider: "pokemon",
                action: "quote",
                symbol: holding.symbol,
              });
              await saved();
              close();
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Linking…" : "Link & refresh price"}
        </button>
      </div>
    </Modal>
  );
}
