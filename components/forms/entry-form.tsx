"use client";
import { TaskFeedback, useSubmissionMotion } from "../motion";
import { useState, useRef, FormEvent } from "react";
import { db } from "@/lib/supabase";
import { api } from "@/lib/api";
import { currencies } from "@/lib/config";
import AssetSearch from "../asset-search";
import {
  SelectField,
  CategoryField,
  currencyChoices,
  transactionChoices,
} from "../form-controls";
import type { MarketMatch } from "@/lib/market-search";
import { Entry, Holding, convert, today, validateEntry } from "@/lib/finance";
import { Modal } from "../primitives";
import { goldGrams, goldPricePerGram, goldTradeFromGrams } from "@/lib/gold";
export default function EntryForm({
  asset,
  initialKind,
  edit,
  sale,
  categories,
  rates,
  currency,
  uid,
  close,
  saved,
}: {
  asset: string;
  initialKind?: Entry["kind"];
  edit: Entry | null;
  sale: Holding | null;
  categories: string[];
  rates: Record<string, number>;
  currency: string;
  uid: string;
  close: () => void;
  saved: () => Promise<void>;
}) {
  const submission = useSubmissionMotion();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [selected, setSelected] = useState<MarketMatch | null>(
      edit || sale || null,
    ),
    [kind, setKind] = useState(
      edit?.kind ||
        initialKind ||
        (sale ? "sell" : asset === "cash" ? "expense" : "buy"),
    ),
    [cur, setCur] = useState(
      edit?.currency || sale?.currency || (asset === "gold" ? "USD" : currency),
    ),
    [price, setPrice] = useState(() => {
      const initial =
        edit?.price ||
        (sale?.quote
          ? convert(sale.quote.price, sale.quote.currency, sale.currency, rates)
          : "");
      return initial === ""
        ? ""
        : String(
            (edit?.asset || asset) === "gold"
              ? goldPricePerGram(Number(initial))
              : initial,
          );
    });
  const actual = edit?.asset || asset;
  const [grams, setGrams] = useState(
    String(edit ? goldGrams(edit.quantity) : 1),
  );
  const draftId = useRef(crypto.randomUUID());
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    submission.begin();
    try {
      const f = new FormData(e.currentTarget),
        p = Number(price);
      let quantity = actual === "cash" ? 1 : Number(f.get("quantity"));
      let recordedPrice = p;
      if (actual === "gold") {
        const trade = goldTradeFromGrams(Number(grams), p);
        quantity = trade.quantity;
        recordedPrice = trade.price;
      }
      const row = {
        id: edit?.id || draftId.current,
        kind,
        asset: actual,
        symbol:
          actual === "cash"
            ? ""
            : actual === "gold"
              ? "XAU"
              : selected?.symbol || "",
        name: actual === "gold" ? "Gold" : selected?.name || "",
        quantity,
        price: recordedPrice,
        currency: cur,
        date: String(f.get("date")),
        category: String(f.get("category") || "Other"),
        description: String(f.get("description") || ""),
        image: selected?.image || null,
        user_id: uid,
      };
      validateEntry(row as unknown as Entry);
      if (actual !== "cash" && !edit && !sale)
        await api("market", {
          provider: actual,
          action: "quote",
          symbol: row.symbol,
          currency: cur,
        });
      const r = edit
        ? await db.from("entries").update(row).eq("id", edit.id)
        : await db.from("entries").upsert(row);
      if (r.error) throw r.error;
      await api("snapshot").catch(() => {});
      await saved();
      if (await submission.succeed()) close();
      return;
    } catch (e) {
      submission.reset();
      setError((e as Error).message);
    }
    setBusy(false);
  }
  return (
    <Modal
      title={
        edit
          ? "Edit entry"
          : sale
            ? "Record sale"
            : actual === "cash"
              ? "Add transaction"
              : "Add purchase"
      }
      close={close}
      dismissible={!busy}
    >
      <div className="submission-stage" data-phase={submission.phase}>
        <div
          className="submission-body"
          aria-hidden={submission.phase !== "idle"}
          inert={submission.phase !== "idle"}
        >
          {actual !== "cash" && actual !== "gold" && !edit && !sale && (
            <AssetSearch
              provider={actual as "stocks" | "pokemon"}
              baseCurrency={currency}
              rates={rates}
              selected={selected}
              onSelect={(match) => {
                setSelected(match);
                if (match) setCur(match.currency || "USD");
              }}
            />
          )}
          <form onSubmit={submit}>
            {actual === "cash" && (
              <label>
                Type
                <SelectField
                  label="Transaction type"
                  name="kind"
                  value={kind}
                  onValueChange={(value) => setKind(value as Entry["kind"])}
                  options={transactionChoices}
                />
              </label>
            )}
            <div className="form-grid">
              {actual !== "cash" &&
                (actual === "gold" ? (
                  <label>
                    {kind === "sell" ? "Grams to sell" : "Grams purchased"}
                    <input
                      name="quantity"
                      type="number"
                      min="0.00000001"
                      step="any"
                      max={sale ? goldGrams(sale.quantity) : undefined}
                      value={grams}
                      onChange={(e) => setGrams(e.target.value)}
                      required
                    />
                  </label>
                ) : (
                  <label>
                    Quantity
                    <input
                      name="quantity"
                      type="number"
                      min="0.00000001"
                      step="any"
                      max={sale?.quantity}
                      defaultValue={edit?.quantity || 1}
                      required
                    />
                  </label>
                ))}
              <label>
                {actual === "cash"
                  ? "Amount"
                  : actual === "gold"
                    ? kind === "sell"
                      ? "Sale price per gram"
                      : "Price purchased per gram"
                    : kind === "sell"
                      ? "Sale price per unit"
                      : "Buy price per unit"}
                <input
                  name="price"
                  type="number"
                  min="0.00000001"
                  step="any"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  required
                />
              </label>
              <label>
                Currency
                <SelectField
                  label="Currency"
                  value={cur}
                  onValueChange={setCur}
                  options={currencyChoices([...new Set([...currencies, cur])])}
                />
              </label>
              <label>
                Date
                <input
                  name="date"
                  type="date"
                  max={today()}
                  defaultValue={edit?.date || today()}
                  required
                />
              </label>
            </div>
            {actual === "cash" && (
              <>
                <label>
                  Category
                  <CategoryField
                    options={categories}
                    defaultValue={edit?.category || "Other"}
                  />
                </label>
                <label>
                  Description
                  <input
                    name="description"
                    maxLength={250}
                    defaultValue={edit?.description}
                  />
                </label>
              </>
            )}
            {actual === "gold" &&
              Number(grams) > 0 &&
              Number(price) > 0 &&
              Number.isFinite(Number(grams) * Number(price)) && (
                <p className="muted">
                  {kind === "sell" ? "Sale value" : "Purchase cost"}:{" "}
                  <strong>
                    {new Intl.NumberFormat(undefined, {
                      style: "currency",
                      currency: cur,
                    }).format(Number(grams) * Number(price))}
                  </strong>
                </p>
              )}
            {actual === "gold" && (
              <p className="field-hint">
                Purchase and sale prices are per gram in the selected currency.
                Current market value is calculated from the latest saved gold
                price.
              </p>
            )}
            <p className="muted">
              {actual !== "cash"
                ? "Purchases and sales do not change your cash balance. Currency conversion for your cost basis is saved when you record the trade."
                : ""}
            </p>
            {error && (
              <p role="alert" className="loss">
                {error}
              </p>
            )}
            <div className="actions">
              <button type="button" onClick={close}>
                Cancel
              </button>
              <button
                className="primary"
                disabled={
                  busy ||
                  ((actual === "stocks" || actual === "pokemon") && !selected)
                }
              >
                {busy ? "Saving…" : "Save entry"}
              </button>
            </div>
          </form>
        </div>
        <TaskFeedback
          phase={submission.phase}
          loading={
            edit
              ? "Saving your changes"
              : sale
                ? "Recording your sale"
                : "Saving your entry"
          }
          success={
            edit
              ? "Changes saved"
              : sale
                ? "Sale recorded"
                : actual === "cash"
                  ? kind === "income"
                    ? "Income added"
                    : "Expense added"
                  : actual === "pokemon"
                    ? "Card added"
                    : "Purchase added"
          }
        />
      </div>
    </Modal>
  );
}
