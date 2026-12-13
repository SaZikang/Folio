"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { db } from "@/lib/supabase";
import {
  importCategories,
  type ImportKeywordRule,
} from "@/lib/import-categories";
import { SelectField } from "./form-controls";

const choices = importCategories.map((category) => ({
  value: category,
  label: category,
}));

export function AutoImportRules({ uid }: { uid: string }) {
  const [rules, setRules] = useState<ImportKeywordRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const version = useRef(0);
  const load = useCallback(async () => {
    const request = ++version.current;
    const { data, error } = await db
      .from("auto_import_rules")
      .select("id,keyword,category,created_at")
      .eq("user_id", uid)
      .order("created_at", { ascending: false });
    if (request !== version.current) return;
    if (error)
      setError("Category rules could not be loaded. Refresh to retry.");
    else {
      setRules(data as ImportKeywordRule[]);
      setError("");
    }
    setLoading(false);
  }, [uid]);
  useEffect(() => {
    void load();
    const channel = db
      .channel(`import-rules:${uid}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "auto_import_rules",
          filter: `user_id=eq.${uid}`,
        },
        () => void load(),
      )
      .subscribe();
    window.addEventListener("focus", load);
    return () => {
      version.current++;
      window.removeEventListener("focus", load);
      void db.removeChannel(channel);
    };
  }, [uid, load]);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      await load();
    } catch (e) {
      setError(
        (e as { code?: string }).code === "23505"
          ? "A rule already exists for this keyword. Edit that rule below."
          : (e as Error).message,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel auto-import-panel import-rules-panel">
      <h2>Transaction category rules</h2>
      <p className="muted">
        Enter part of a merchant or recipient name and its suggested category.
        Matching ignores capitalisation and extra spaces. The longest matching
        keyword wins. A suggestion never skips your Yes/No decision.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const fields = new FormData(form);
          void run(async () => {
            const { error } = await db
              .from("auto_import_rules")
              .insert({
                user_id: uid,
                keyword: String(fields.get("keyword"))
                  .trim()
                  .replace(/\s+/g, " "),
                category: String(fields.get("category")),
              });
            if (error) throw error;
            form.reset();
            setNotice("Category rule added.");
          });
        }}
      >
        <label>
          Name contains
          <input
            name="keyword"
            placeholder="For example: 7-Eleven, Petronas or Grab"
            required
            maxLength={120}
            disabled={busy || loading}
          />
        </label>
        <label>
          Suggest category
          <SelectField
            name="category"
            label="New rule category"
            options={choices}
            disabled={busy || loading}
          />
        </label>
        <button className="primary" disabled={busy || loading}>
          Add category rule
        </button>
      </form>
      <h3>Your rules</h3>
      {loading ? (
        <p className="muted">Loading rules…</p>
      ) : !rules.length ? (
        <p className="muted">No rules yet. Add a keyword above.</p>
      ) : (
        rules.map((rule) => (
          <form
            className="import-connection"
            key={`${rule.id}:${rule.keyword}:${rule.category}`}
            onSubmit={(event) => {
              event.preventDefault();
              const fields = new FormData(event.currentTarget);
              void run(async () => {
                const { error } = await db
                  .from("auto_import_rules")
                  .update({
                    keyword: String(fields.get("keyword"))
                      .trim()
                      .replace(/\s+/g, " "),
                    category: String(fields.get("category")),
                  })
                  .eq("id", rule.id)
                  .eq("user_id", uid)
                  .select("id")
                  .single();
                if (error) throw error;
                setNotice("Category rule updated.");
              });
            }}
          >
            <label>
              Name contains
              <input
                name="keyword"
                defaultValue={rule.keyword}
                required
                maxLength={120}
                disabled={busy}
              />
            </label>
            <label>
              Suggest category
              <SelectField
                name="category"
                label={`Category for ${rule.keyword}`}
                defaultValue={rule.category}
                options={choices}
                disabled={busy}
              />
            </label>
            <div className="actions">
              <button disabled={busy}>Save rule</button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const { error } = await db
                      .from("auto_import_rules")
                      .delete()
                      .eq("id", rule.id)
                      .eq("user_id", uid);
                    if (error) throw error;
                    setNotice("Category rule removed.");
                  })
                }
              >
                Remove rule
              </button>
            </div>
          </form>
        ))
      )}
      {error && (
        <p className="loss" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="gain" role="status">
          {notice}
        </p>
      )}
      <button className="quiet" onClick={() => void load()} disabled={busy}>
        Refresh category rules
      </button>
    </section>
  );
}
