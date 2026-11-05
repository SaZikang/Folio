"use client";
import { TaskFeedback, useSubmissionMotion } from "./motion";
import { useState, useRef } from "react";
import Papa from "papaparse";
import { db } from "@/lib/supabase";
import { Entry } from "@/lib/finance";
import { Modal } from "./primitives";
import { api } from "@/lib/api";
import { SelectField } from "./form-controls";
import { mapImportRows, importFields } from "@/lib/import";
export default function CsvImport({
  asset,
  currency,
  entries,
  rates,
  close,
  saved,
}: {
  asset: string;
  currency: string;
  entries: Entry[];
  rates: Record<string, number>;
  close: () => void;
  saved: () => Promise<void>;
}) {
  const submission = useSubmissionMotion();
  const [rows, setRows] = useState<Record<string, string>[]>([]),
    [mapping, setMapping] = useState<Record<string, string>>({}),
    [name, setName] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [checked, setChecked] = useState(false);
  const requestId = useRef(crypto.randomUUID());
  const fields = importFields(asset);
  const columns = rows[0] ? Object.keys(rows[0]) : [];
  const { rows: preview, errors } = mapImportRows(
    rows,
    mapping,
    asset,
    currency,
    entries,
    rates,
  );
  return (
    <Modal title="Import CSV" close={close} dismissible={!busy}>
      <div className="submission-stage" data-phase={submission.phase}>
        <div
          className="submission-body"
          aria-hidden={submission.phase !== "idle"}
          inert={submission.phase !== "idle"}
        >
          <p>
            Upload, map your columns, review the rows, then confirm. Each import
            can be deleted as one batch.
          </p>
          <label>
            CSV file
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setError("");
                setRows([]);
                setMapping({});
                setChecked(false);
                requestId.current = crypto.randomUUID();
                if (file.size > 2_000_000) {
                  setError("Use a CSV smaller than 2 MB.");
                  return;
                }
                setName(file.name);
                Papa.parse<Record<string, string>>(file, {
                  header: true,
                  skipEmptyLines: "greedy",
                  complete: (r) => {
                    if (r.errors.length) {
                      setError(r.errors[0].message);
                      return;
                    }
                    if (!r.data.length) {
                      setError("The CSV has no data rows.");
                      return;
                    }
                    if (r.data.length > 2000) {
                      setError("Import at most 2,000 rows at a time.");
                      return;
                    }
                    setRows(r.data);
                    setMapping(
                      Object.fromEntries(
                        fields.map((f) => [
                          f,
                          Object.keys(r.data[0] || {}).find(
                            (k) => k.toLowerCase() === f,
                          ) || "",
                        ]),
                      ),
                    );
                  },
                });
              }}
            />
          </label>
          {rows.length > 0 && (
            <>
              <div className="form-grid">
                {fields.map((f) => (
                  <label key={f}>
                    {f === "price"
                      ? "Amount / unit price"
                      : f === "invested"
                        ? "Amount invested (gold)"
                        : f}
                    <SelectField
                      label={`CSV column for ${f}`}
                      value={mapping[f] || ""}
                      onValueChange={(value) => {
                        setMapping({ ...mapping, [f]: value });
                        setChecked(false);
                      }}
                      options={[
                        {
                          value: "",
                          label:
                            ["currency", "kind", "category"].includes(f) ||
                            (f === "quantity" && asset === "pokemon")
                              ? "Use default"
                              : "Not mapped",
                        },
                        ...columns.map((c) => ({ value: c, label: c })),
                      ]}
                    />
                  </label>
                ))}
              </div>
              <p>
                Dates: YYYY-MM-DD. For gold, map quantity in troy ounces or
                amount invested plus unit price. Stock/card identifiers must
                match the market provider.
              </p>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      {fields.map((f) => (
                        <th key={f}>{f}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.slice(0, 10).map((r, i) => (
                      <tr key={i}>
                        {fields.map((f) => (
                          <td key={f}>{String(r[f] ?? "")}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p>
                {rows.length} rows · Showing first {Math.min(rows.length, 10)}
              </p>
              {errors.length > 0 ? (
                <div className="message error" role="alert">
                  {errors.slice(0, 8).map((x) => (
                    <p key={x}>{x}</p>
                  ))}
                  {errors.length > 8 && <p>{errors.length - 8} more errors</p>}
                </div>
              ) : (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => setChecked(e.target.checked)}
                  />
                  I reviewed these {rows.length} entries
                </label>
              )}
            </>
          )}
          {error && (
            <p className="loss" role="alert">
              {error}
            </p>
          )}
          <div className="actions">
            <button onClick={close}>Cancel</button>
            <button
              className="primary"
              disabled={busy || !checked || !!errors.length}
              onClick={async () => {
                setBusy(true);
                setError("");
                submission.begin();
                try {
                  const { error } = await db.rpc("import_entries", {
                    batch_name: name,
                    rows: preview,
                    request_id: requestId.current,
                  });
                  if (error) throw error;
                  await api("snapshot").catch(() => {});
                  await saved();
                  if (await submission.succeed()) close();
                  return;
                } catch (e) {
                  submission.reset();
                  setError((e as Error).message);
                }
                setBusy(false);
              }}
            >
              {busy ? "Importing…" : "Confirm import"}
            </button>
          </div>
        </div>
        <TaskFeedback
          phase={submission.phase}
          loading="Importing your entries"
          success={`${rows.length} ${rows.length === 1 ? "entry" : "entries"} imported`}
        />
      </div>
    </Modal>
  );
}
