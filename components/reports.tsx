"use client";
import type { DailyClose } from "@/lib/history";
import { useState } from "react";
import { goldGrams, goldPricePerGram } from "@/lib/gold";
import { Download, FileCheck } from "lucide-react";
import { Entry, Quote, today } from "@/lib/finance";
import { Budget, Snapshot } from "@/lib/models";
import { buildReport, ReportPeriod } from "@/lib/report";
import { Allocation, Chart, Empty } from "./primitives";
import { SelectField } from "./form-controls";
export default function Reports({
  entries,
  quotes,
  rates,
  budgets,
  snapshots,
  dailyCloses = [],
  currency,
}: {
  entries: Entry[];
  quotes: Quote[];
  rates: Record<string, number>;
  budgets: Budget[];
  snapshots: Snapshot[];
  dailyCloses?: DailyClose[];
  currency: string;
}) {
  const [period, setPeriod] = useState<ReportPeriod>("Monthly"),
    [date, setDate] = useState(today()),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [generated, setGenerated] = useState(false);
  let report;
  try {
    report = buildReport({
      period,
      end: date || today(),
      currency,
      entries,
      quotes,
      rates,
      budgets,
      snapshots,
      dailyCloses,
    });
  } catch (e) {
    return (
      <div role="alert" className="message error">
        {(e as Error).message}
        <button onClick={() => setDate(today())}>Reset report date</button>
      </div>
    );
  }
  const money = (v: number, c = currency) =>
    new Intl.NumberFormat(undefined, { style: "currency", currency: c }).format(
      v,
    );
  const label: Record<string, string> = {
    cash: "Cash",
    stocks: "Stocks",
    gold: "Gold",
    pokemon: "Pokémon",
  };
  async function download() {
    setBusy(true);
    setError("");
    try {
      const { createReportPdf } = await import("@/lib/pdf-report");
      const pdf = await createReportPdf(report!);
      pdf.save(`folio-${period.toLowerCase()}-${date}.pdf`);
      setGenerated(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="filters report-controls">
        <label>
          Report period
          <SelectField
            label="Report period"
            value={period}
            onValueChange={(value) => {
              setPeriod(value as ReportPeriod);
              setGenerated(false);
            }}
            options={["Daily", "Weekly", "Monthly", "Yearly"].map((p) => ({
              value: p,
              label: p,
            }))}
          />
        </label>
        <label>
          Through date
          <input
            type="date"
            max={today()}
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setGenerated(false);
            }}
          />
        </label>
        <button
          className="primary"
          disabled={busy || !!report.issue || !date}
          onClick={download}
        >
          {generated ? <FileCheck size={17} /> : <Download size={17} />}{" "}
          {busy
            ? "Preparing PDF…"
            : generated
              ? "Download PDF again"
              : "Generate & download PDF"}
        </button>
      </div>
      {generated && (
        <p role="status" className="gain">
          Your PDF has been generated.
        </p>
      )}
      {(report.issue || error) && (
        <div className="message error" role="alert">
          {report.issue || error}
        </div>
      )}
      <section className="panel report-preview">
        <div className="section-heading">
          <div>
            <h2>{period} financial report</h2>
            <p>
              {new Date(report.start + "T12:00:00").toLocaleDateString()} –{" "}
              {new Date(report.end + "T12:00:00").toLocaleDateString()}
            </p>
          </div>
          <span className="brand">folio.</span>
        </div>
        <p className="muted">
          Preview · holdings at the selected period end, valued using latest
          saved market prices and exchange rates. The history chart uses daily
          closing prices.
        </p>
        <div className="report-total">
          <span>Total net assets</span>
          <h2>{report.issue ? "—" : money(report.total)}</h2>
        </div>
        <div className="report-grid">
          <div>
            {Object.entries(report.assets).map(([k, v]) => (
              <div className="report-line" key={k}>
                <span>{label[k]}</span>
                <strong>{report.issue ? "—" : money(v)}</strong>
              </div>
            ))}
            {[
              ["Period income", report.income],
              ["Period expenses", report.expenses],
              ["Net cash flow", report.income - report.expenses],
              ["Period realized gain / loss", report.realized],
              ["Unrealized gain / loss", report.unrealized],
            ].map(([k, v]) => (
              <div className="report-line" key={k}>
                <span>{k}</span>
                <strong>{report.issue ? "—" : money(Number(v))}</strong>
              </div>
            ))}
          </div>
          <Allocation values={report.assets} />
        </div>
        <h3>Net worth history</h3>
        {report.history.length ? (
          <Chart data={report.history} currency={currency} />
        ) : (
          <Empty
            title="No valuations in this period"
            body="Your saved valuations appear here after you add activity or refresh market prices."
          />
        )}
        <h3>Category spending</h3>
        {report.categories.length ? (
          <div className="spending-breakdown">
            {report.categories.map((c) => (
              <div className="budget" key={c.name}>
                <div>
                  <strong>{c.name}</strong>
                  <span>{money(c.value)}</span>
                </div>
                <progress
                  max={report.expenses}
                  value={c.value}
                  aria-label={`${c.name} spending`}
                />
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">No expenses recorded in this period.</p>
        )}
        <h3>Monthly budgets · {report.end.slice(0, 7)}</h3>
        {report.budgets.length ? (
          report.budgets.map((b) => (
            <div className="report-line" key={b.category}>
              <span>{b.category}</span>
              <strong>
                {money(b.spent, b.currency)} / {money(b.limit, b.currency)}
              </strong>
            </div>
          ))
        ) : (
          <p className="muted">No budgets set.</p>
        )}
        {["stocks", "gold", "pokemon"].map((asset) => (
          <div className="report-asset-section" key={asset}>
            <h3>{label[asset]}</h3>
            {report.holdings.some(
              (h) => h.asset === asset && h.quantity > 0,
            ) ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Holding</th>
                      <th>{asset === "gold" ? "Grams" : "Quantity"}</th>
                      <th>Average cost</th>
                      <th>Market value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.holdings
                      .filter((h) => h.asset === asset && h.quantity > 0)
                      .map((h) => (
                        <tr key={h.symbol}>
                          <td>
                            <strong>{h.symbol}</strong>
                            <small>{h.name}</small>
                          </td>
                          <td>
                            {(h.asset === "gold"
                              ? goldGrams(h.quantity)
                              : h.quantity
                            ).toLocaleString(undefined, {
                              maximumFractionDigits: 8,
                            })}
                          </td>
                          <td>
                            {money(
                              h.asset === "gold"
                                ? goldPricePerGram(h.average)
                                : h.average,
                              h.currency,
                            )}
                            {h.asset === "gold" && <small>per gram</small>}
                          </td>
                          <td>
                            {h.quote
                              ? money(
                                  report.marketValues[`${h.asset}:${h.symbol}`],
                                )
                              : "Unavailable"}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="muted">No holdings at this period end.</p>
            )}
          </div>
        ))}
      </section>
    </>
  );
}
