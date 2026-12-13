"use client";
import type { DailyClose, HistoryPoint } from "@/lib/history";
import { ledgerHistory } from "@/lib/history";
import { monthLabel, type CashMonth } from "@/lib/cash-flow";
import { useState, type ComponentProps } from "react";
import { OverviewBoard } from "./overview-board";
import {
  ArrowUpRight,
  Wallet,
  ChartNoAxesCombined,
  Gem,
  Layers,
  GripVertical,
  EyeOff,
  ArrowLeftRight,
} from "lucide-react";
import { Entry, Holding, Quote, convert } from "@/lib/finance";
import { Budget, Preferences, Snapshot } from "@/lib/models";
import { Allocation, Empty, Money, colors, BaseAmount } from "./primitives";
import { History, Range, BudgetList, safeGain } from "./financial-widgets";
import { widgetLabels as labels } from "@/lib/config";
const icons = {
  cash: Wallet,
  stocks: ChartNoAxesCombined,
  gold: Gem,
  pokemon: Layers,
};
export function MiniHistory({
  dailyCloses = [],
  entries,
  quotes,
  asset,
  currency,
  rates,
  start,
  end,
}: {
  dailyCloses?: DailyClose[];
  entries: Entry[];
  quotes: Quote[];
  asset: string;
  currency: string;
  rates: Record<string, number>;
  start?: string;
  end?: string;
}) {
  let data: HistoryPoint[] = [];
  if (!entries.some((entry) => entry.asset === asset))
    return (
      <small className="mini-history-empty">
        Add dated entries to see your trend
      </small>
    );
  try {
    data = ledgerHistory({
      dailyCloses,
      entries,
      quotes,
      rates,
      currency,
      asset,
      range: "1M",
      start,
      end,
    });
  } catch {
    return null;
  }
  if (data.length < 2)
    return (
      <small className="mini-history-empty">
        Add dated entries to see your trend
      </small>
    );
  const values = data.map(
    (point) => point[asset as "cash" | "stocks" | "gold" | "pokemon"],
  );
  const low = Math.min(...values),
    span = Math.max(...values) - low || 1;
  const firstTime = data[0].timestamp,
    timeSpan = data.at(-1)!.timestamp - firstTime || 1;
  const path = data
    .map(
      (v, i) =>
        `${i ? "L" : "M"}${((v.timestamp - firstTime) / timeSpan) * 240},${45 - ((values[i] - low) / span) * 36}`,
    )
    .join(" ");
  return (
    <svg className="mini-history" viewBox="0 0 240 50" aria-hidden="true">
      <path
        pathLength={1}
        d={path}
        fill="none"
        stroke={colors[asset as keyof typeof colors]}
        strokeWidth="2.2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
export default function Dashboard(
  props: ComponentProps<typeof DashboardWidgets>,
) {
  return (
    <div className="overview">
      <OverviewBoard
        entries={props.entries}
        quotes={props.quotes}
        totals={props.totals}
        valuationErrors={props.valuationErrors}
        dailyCloses={props.dailyCloses || []}
        currency={props.prefs.base_currency}
        rates={props.rates}
        monthlyCash={props.monthlyCash}
        asOf={props.asOf}
        budgets={props.budgets}
        nav={props.nav}
        addIncome={props.addIncome}
      />
      <details className="overview-more">
        <summary>
          More portfolio details <span>History, cash flow and performance</span>
        </summary>
        <DashboardWidgets {...props} />
      </details>
    </div>
  );
}

function DashboardWidgets({
  entries,
  quotes,
  holdings,
  totals,
  snapshots,
  dailyCloses = [],
  prefs,
  budgets,
  rates,
  monthlyCash,
  asOf,
  valuationError,
  valuationErrors,
  graphRange,
  savePrefs,
  nav,
  busy,
  addIncome,
}: {
  entries: Entry[];
  quotes: Quote[];
  holdings: Holding[];
  totals: Record<string, number>;
  snapshots: Snapshot[];
  dailyCloses?: DailyClose[];
  prefs: Preferences;
  budgets: Budget[];
  rates: Record<string, number>;
  monthlyCash: CashMonth;
  asOf: string;
  valuationError: string;
  valuationErrors: Record<string, string>;
  graphRange: string;
  savePrefs: (v: Partial<Preferences>) => Promise<void>;
  nav: (v: string) => void;
  busy: boolean;
  addIncome: () => void;
}) {
  const [drag, setDrag] = useState("");
  const currency = prefs.base_currency;
  const { income, expenses: expense, net } = monthlyCash;
  const month = entries.filter(
    (e) => e.date.startsWith(monthlyCash.month) && e.date <= asOf,
  );
  const money = (v: number) =>
    new Intl.NumberFormat(undefined, { style: "currency", currency }).format(v);
  const destination = (id: string) =>
    ["cash", "stocks", "gold", "pokemon"].includes(id)
      ? id
      : id === "activity" || id === "budgets"
        ? "cash"
        : "reports";
  async function drop(id: string) {
    if (!prefs.layout.includes(drag) || drag === id) return;
    const layout = prefs.layout.filter((v) => v !== drag);
    layout.splice(layout.indexOf(id), 0, drag);
    await savePrefs({ layout });
    setDrag("");
  }
  const assets = ["cash", "stocks", "gold", "pokemon"];
  return (
    <div className="dashboard-grid">
      {prefs.layout
        .filter((id) => !prefs.hidden.includes(id))
        .map((id) => {
          const dest = destination(id),
            asset = assets.includes(id);
          const Icon = icons[id as keyof typeof icons];
          return (
            <section
              key={id}
              className={`panel dashboard-widget widget-${id} ${asset ? "portfolio-summary" : ""}`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => void drop(id)}
            >
              <header className="widget-heading">
                <a href={`#${dest}`} onClick={() => nav(dest)}>
                  {Icon && (
                    <span className={`asset-icon ${id}`}>
                      <Icon size={20} aria-hidden="true" />
                    </span>
                  )}
                  <h2>{labels[id]}</h2>
                  <ArrowUpRight size={16} aria-hidden="true" />
                </a>
                <div className="widget-tools">
                  <button
                    className="icon"
                    draggable
                    onDragStart={(e) => {
                      setDrag(id);
                      e.dataTransfer.setData("text/plain", id);
                    }}
                    aria-label={`Drag ${labels[id]} to reorder. Keyboard reordering is in Settings.`}
                  >
                    <GripVertical size={15} />
                  </button>
                  <button
                    className="icon"
                    aria-label={`Hide ${labels[id]}`}
                    disabled={busy}
                    onClick={() =>
                      void savePrefs({ hidden: [...prefs.hidden, id] })
                    }
                  >
                    <EyeOff size={15} />
                  </button>
                </div>
              </header>
              {id === "history" && (
                <>
                  <Range
                    value={graphRange}
                    change={(v) =>
                      void savePrefs({
                        graph_range: v,
                        graph_ranges: { ...prefs.graph_ranges, dashboard: v },
                      })
                    }
                  />
                  <History
                    snapshots={snapshots}
                    dailyCloses={dailyCloses}
                    entries={entries}
                    quotes={quotes}
                    rates={rates}
                    currency={currency}
                    range={graphRange}
                    startAction={
                      <button onClick={addIncome}>Add your first income</button>
                    }
                  />
                </>
              )}
              {id === "allocation" && (
                <a
                  href="#reports"
                  onClick={() => nav("reports")}
                  aria-label="View allocation report"
                >
                  {valuationError ? (
                    <Empty
                      title="Complete your asset values"
                      body="Refresh missing prices or exchange rates to see the full allocation."
                    />
                  ) : (
                    <Allocation values={totals} />
                  )}
                </a>
              )}
              {asset && (
                <a
                  className="summary-content"
                  href={`#${dest}`}
                  onClick={() => nav(dest)}
                >
                  <div
                    className="summary-value"
                    aria-label={
                      id === "cash"
                        ? `Monthly net cash: ${Number.isFinite(net) ? money(net) : "Unavailable"}`
                        : undefined
                    }
                  >
                    {(
                      id === "cash"
                        ? !Number.isFinite(net)
                        : valuationErrors[id]
                    ) ? (
                      "—"
                    ) : (
                      <Money
                        value={id === "cash" ? net : totals[id]}
                        currency={currency}
                      />
                    )}
                  </div>
                  {id === "cash" && (
                    <small className="muted">
                      Monthly net cash · {monthLabel(monthlyCash.month)}
                    </small>
                  )}
                  {id === "cash" ? (
                    <div className="cash-summary">
                      <span>
                        Income{" "}
                        <b>{Number.isFinite(income) ? money(income) : "—"}</b>
                      </span>
                      <span>
                        Expenses{" "}
                        <b>{Number.isFinite(expense) ? money(expense) : "—"}</b>
                      </span>
                      <span>
                        Net cash flow{" "}
                        <b>{Number.isFinite(net) ? money(net) : "—"}</b>
                      </span>
                    </div>
                  ) : (
                    <>
                      <div className="summary-gain">
                        {safeGain(
                          holdings.filter((h) => h.asset === id),
                          rates,
                          currency,
                          money,
                        )}
                        <small>Unrealized gain / loss</small>
                      </div>
                      <div className="top-holdings">
                        {holdings
                          .filter((h) => h.asset === id && h.quantity > 0)
                          .slice(0, 3)
                          .map((h) => (
                            <span key={h.symbol}>
                              {h.image && (
                                <img
                                  src={h.image}
                                  width={22}
                                  height={30}
                                  alt=""
                                  loading="lazy"
                                />
                              )}
                              {h.symbol}
                            </span>
                          ))}
                      </div>
                      {!holdings.some(
                        (h) => h.asset === id && h.quantity > 0,
                      ) && (
                        <small>
                          Add your first{" "}
                          {id === "stocks"
                            ? "stock"
                            : id === "gold"
                              ? "gold purchase"
                              : "card"}
                        </small>
                      )}
                    </>
                  )}
                  <MiniHistory
                    dailyCloses={dailyCloses}
                    entries={id === "cash" ? monthlyCash.entries : entries}
                    quotes={quotes}
                    start={
                      id === "cash" ? `${monthlyCash.month}-01` : undefined
                    }
                    end={id === "cash" ? asOf : undefined}
                    asset={id}
                    currency={currency}
                    rates={rates}
                  />
                </a>
              )}
              {id === "activity" &&
                (entries.length ? (
                  <div>
                    {[...entries]
                      .sort(
                        (a, b) =>
                          b.date.localeCompare(a.date) ||
                          (b.sequence || 0) - (a.sequence || 0),
                      )
                      .slice(0, 5)
                      .map((e) => (
                        <a
                          className="activity"
                          href={`#${e.asset}`}
                          onClick={() => nav(e.asset)}
                          key={e.id}
                        >
                          <span className={`asset-icon ${e.asset}`}>
                            <ArrowLeftRight size={18} aria-hidden="true" />
                          </span>
                          <div>
                            <strong>
                              {e.description || e.name || e.category}
                            </strong>
                            <small>
                              {e.kind} ·{" "}
                              {new Date(
                                e.date + "T12:00:00",
                              ).toLocaleDateString()}
                            </small>
                          </div>
                          <b>
                            <BaseAmount
                              value={e.price * e.quantity}
                              from={e.currency}
                              base={currency}
                              rates={rates}
                            />
                          </b>
                        </a>
                      ))}
                  </div>
                ) : (
                  <Empty
                    title="A clean beginning"
                    body="Your income, spending and investments will appear here."
                    action={
                      <a
                        className="button"
                        href="#cash"
                        onClick={(e) => {
                          e.preventDefault();
                          addIncome();
                        }}
                      >
                        Add your first income
                      </a>
                    }
                  />
                ))}
              {id === "budgets" && (
                <a
                  href="#cash"
                  onClick={() => nav("cash")}
                  aria-label="Manage monthly budgets"
                >
                  <BudgetList budgets={budgets} entries={month} rates={rates} />
                </a>
              )}
              {id === "performance" && (
                <div className="performance-list">
                  {["stocks", "gold", "pokemon"].map((a) => (
                    <a href={`#${a}`} onClick={() => nav(a)} key={a}>
                      <span>
                        <i
                          style={{
                            background: colors[a as keyof typeof colors],
                          }}
                        />
                        {labels[a]}
                      </span>
                      <strong>
                        {safeGain(
                          holdings.filter((h) => h.asset === a),
                          rates,
                          currency,
                          money,
                        )}
                      </strong>
                      <small>Unrealized gain / loss</small>
                    </a>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      {prefs.hidden.length === prefs.layout.length && (
        <Empty
          title="Your dashboard, your way"
          body="Show cards again from Settings whenever you’re ready."
          action={
            <a
              className="button"
              href="#settings"
              onClick={() => nav("settings")}
            >
              Configure dashboard
            </a>
          }
        />
      )}
    </div>
  );
}
