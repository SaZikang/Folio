"use client";
import type { DailyClose } from "@/lib/history";
import { useState } from "react";
import { goldGrams, goldPricePerGram } from "@/lib/gold";
import { Download, FileCheck } from "lucide-react";
import { Entry, Quote, today } from "@/lib/finance";
import { Budget, Snapshot } from "@/lib/models";
import { buildReport, ReportPeriod, type ReportData } from "@/lib/report";
import { Allocation, Chart, Empty, Money } from "./primitives";
import { SelectField } from "./form-controls";
import { MetricCards } from "./page-system";
import { createReportCsv } from "@/lib/report-csv";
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
    [generated, setGenerated] = useState(false),
    [downloads, setDownloads] = useState<
      { report: ReportData; format: "PDF" | "CSV"; createdAt: string }[]
    >([]);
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
  function remember(target: ReportData, format: "PDF" | "CSV") {
    setDownloads((current) =>
      [
        { report: target, format, createdAt: new Date().toISOString() },
        ...current.filter(
          (item) =>
            !(
              item.format === format &&
              item.report.period === target.period &&
              item.report.start === target.start &&
              item.report.end === target.end
            ),
        ),
      ].slice(0, 10),
    );
  }
  function downloadCsv(target = report!) {
    try {
      const blob = new Blob([createReportCsv(target)], {
        type: "text/csv;charset=utf-8",
      });
      const url = URL.createObjectURL(blob),
        link = document.createElement("a");
      link.href = url;
      link.download = `folio-${target.period.toLowerCase()}-${target.end}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      remember(target, "CSV");
    } catch (error) {
      setError((error as Error).message);
    }
  }
  async function download(target = report!) {
    setBusy(true);
    setError("");
    try {
      const { createReportPdf } = await import("@/lib/pdf-report");
      const pdf = await createReportPdf(target);
      pdf.save(`folio-${target.period.toLowerCase()}-${target.end}.pdf`);
      remember(target, "PDF");
      setGenerated(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="hero-bento report-hero">
        <section className="hero-card panel hero-chart-card">
          <span className="hero-eyebrow">
            {period} snapshot · {report.start} to {report.end}
          </span>
          <h2>Total net assets</h2>
          <div className="hero-figure">
            {report.issue ? (
              "—"
            ) : (
              <Money value={report.total} currency={currency} />
            )}
          </div>
          <div className="glass-filter-pills">
            {(
              [
                ["Daily", "1D"],
                ["Weekly", "1W"],
                ["Monthly", "1M"],
                ["Yearly", "1Y"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                aria-pressed={period === value}
                className={period === value ? "selected" : ""}
                onClick={() => {
                  setPeriod(value);
                  setGenerated(false);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="hero-chart">
            {report.history.length ? (
              <Chart data={report.history} currency={currency} />
            ) : (
              <Empty
                title="Your snapshot starts here"
                body="Add your first entry to see your financial history."
              />
            )}
          </div>
        </section>
        <section className="hero-card panel hero-side-card" id="report-export">
          <span className="hero-eyebrow">
            Your finances, ready to take with you
          </span>
          <h2>Generate report</h2>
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
              onClick={() => void download()}
            >
              {generated ? <FileCheck size={17} /> : <Download size={17} />}{" "}
              {busy
                ? "Preparing PDF…"
                : generated
                  ? "Download PDF again"
                  : "Generate & download PDF"}
            </button>
          </div>

          <div className="report-export-buttons">
            <button
              disabled={busy || !!report.issue || !date}
              onClick={() => void download()}
            >
              <Download size={16} />
              {busy ? "Preparing…" : "Export PDF"}
            </button>
            <button
              disabled={busy || !!report.issue || !date}
              onClick={() => downloadCsv()}
            >
              <Download size={16} />
              Export CSV
            </button>
          </div>
          <div className="report-summary-stack">
            <div className="glass-row">
              <span>Money in</span>
              <strong>
                {report.issue ? (
                  "—"
                ) : (
                  <Money value={report.income} currency={currency} />
                )}
              </strong>
            </div>
            <div className="glass-row">
              <span>Money out</span>
              <strong>
                {report.issue ? (
                  "—"
                ) : (
                  <Money value={report.expenses} currency={currency} />
                )}
              </strong>
            </div>
            <div className="glass-row">
              <span>Net cash flow</span>
              <strong>
                {report.issue ? (
                  "—"
                ) : (
                  <Money
                    value={report.income - report.expenses}
                    currency={currency}
                  />
                )}
              </strong>
            </div>
          </div>
          <p className="hero-footnote">
            PDF includes the full preview. CSV includes summary, accounts and
            period activity.
          </p>
        </section>
      </div>
      <div className="report-metrics">
        <div className="mobile-page-actions">
          <button
            className="primary"
            disabled={busy || !!report.issue || !date}
            onClick={() => void download()}
          >
            Export PDF
          </button>
          <button
            disabled={busy || !!report.issue || !date}
            onClick={() => downloadCsv()}
          >
            Export CSV
          </button>
        </div>
        <MetricCards
          items={[
            {
              label: "Period income",
              value: report.issue ? (
                "—"
              ) : (
                <Money value={report.income} currency={currency} />
              ),
              detail: period,
            },
            {
              label: "Period expenses",
              value: report.issue ? (
                "—"
              ) : (
                <Money value={report.expenses} currency={currency} />
              ),
              detail: period,
            },
            {
              label: "Savings rate",
              value:
                !report.issue && report.income > 0
                  ? `${(((report.income - report.expenses) / report.income) * 100).toFixed(1)}%`
                  : "—",
              detail: "Net cash flow / income",
            },
            {
              label: "Cash share",
              value:
                !report.issue && report.total > 0
                  ? `${((report.assets.cash / report.total) * 100).toFixed(1)}%`
                  : "—",
              detail: "Of net assets at period end",
            },
          ]}
        />
      </div>
      <section className="panel generated-reports">
        <div className="section-heading">
          <h2>Generated reports</h2>
          <small>This session</small>
        </div>
        {downloads.length ? (
          downloads.map((item) => (
            <div
              className="generated-report-row"
              key={`${item.format}:${item.report.period}:${item.report.start}:${item.report.end}`}
            >
              <FileCheck size={23} />
              <div>
                <strong>
                  {item.report.period} report · {item.report.end}
                </strong>
                <small>
                  {item.format} · Generated{" "}
                  {new Date(item.createdAt).toLocaleTimeString()}
                </small>
              </div>
              <button
                disabled={busy}
                onClick={() =>
                  item.format === "PDF"
                    ? void download(item.report)
                    : downloadCsv(item.report)
                }
              >
                Download {item.format}
              </button>
            </div>
          ))
        ) : (
          <p className="muted">
            Your generated downloads will appear here during this session.
          </p>
        )}
      </section>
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
