"use client";
import { useState, type CSSProperties } from "react";
import { DimensionalPie } from "./dimensional-pie";
import { ChevronDown, Pencil, Trash2 } from "lucide-react";
import type { Entry } from "@/lib/finance";
import {
  expenseCategories,
  monthLabel,
  newestCashEntries,
  previousCashMonths,
  TRANSACTION_PAGE_SIZE,
} from "@/lib/cash-flow";
import { BaseAmount, Empty } from "./primitives";
import { TransactionIcon } from "./transaction-icon";

export function CashFlowPie({
  income,
  expenses,
  currency,
}: {
  income: number;
  expenses: number;
  currency: string;
}) {
  const valid = Number.isFinite(income) && Number.isFinite(expenses);
  const total = income + expenses;
  const data = [
    { name: "Income", value: income, color: "#1ba779" },
    { name: "Expenses", value: expenses, color: "#e65577" },
  ];
  const percentage = (value: number) =>
    `${total ? ((value / total) * 100).toFixed(1) : "0"}%`;
  return (
    <div className="cash-flow-pie">
      {!valid ? (
        <p role="status" className="muted">
          Refresh exchange rates to see income and expense percentages.
        </p>
      ) : (
        <>
          <DimensionalPie
            data={data}
            currency={currency}
            centerLabel="Income & expenses"
            centerValue={total ? "100%" : "0%"}
            label={`Income ${percentage(income)}, expenses ${percentage(expenses)}`}
            emptyLabel="No transactions this month"
          />
          <div className="cash-pie-legend">
            {data.map((d) => (
              <div className="legend-row" key={d.name}>
                <span className="cash-category-name">
                  <i style={{ background: d.color }} />
                  <span className="cash-category-label" title={d.name}>
                    {d.name}
                  </span>
                </span>
                <strong>{percentage(d.value)}</strong>
              </div>
            ))}
            {!total && <p className="muted">No transactions this month.</p>}
          </div>
        </>
      )}
    </div>
  );
}

const categoryColors = [
  "#6775e8",
  "#e69a35",
  "#29a58c",
  "#d45b86",
  "#9368d8",
  "#3c99c7",
  "#c68150",
  "#95a443",
  "#b76bb1",
  "#5277a3",
];
export function ExpenseOverview({
  entries,
  currency,
  rates,
  month,
  embedded = false,
}: {
  entries: Entry[];
  currency: string;
  rates: Record<string, number>;
  month: string;
  embedded?: boolean;
}) {
  let categories: ReturnType<typeof expenseCategories> = [],
    missing = false;
  try {
    categories = expenseCategories(entries, currency, rates);
  } catch {
    missing = true;
  }
  const data = categories.map((item, index) => ({
    name: item.category,
    value: item.amount,
    color: categoryColors[index % categoryColors.length],
  }));
  const format = (value: number) =>
    new Intl.NumberFormat(undefined, { style: "currency", currency }).format(
      value,
    );
  const total = categories.reduce((sum, item) => sum + item.amount, 0);
  return (
    <section
      className={
        embedded
          ? "expense-overview expense-overview-embedded"
          : "panel expense-overview"
      }
    >
      <div className="section-heading">
        <h2>Spending by category</h2>
        <span className="muted">{monthLabel(month)}</span>
      </div>
      {missing ? (
        <p role="status" className="muted">
          Refresh exchange rates to see your expense categories.
        </p>
      ) : (
        <>
          <DimensionalPie
            data={data}
            currency={currency}
            centerLabel="Total expenses"
            centerValue={format(total)}
            label={
              categories.length
                ? categories
                    .map(
                      (item) =>
                        `${item.category}: ${format(item.amount)}, ${item.percentage.toFixed(1)}%`,
                    )
                    .join("; ")
                : "No expenses this month"
            }
            emptyLabel="No expenses this month"
          />
          <div className="expense-overview-total">
            <span>Total expenses</span>
            <strong>{format(total)}</strong>
          </div>
          <div className="cash-pie-legend expense-category-legend">
            {categories.map((item, index) => (
              <div className="legend-row" key={item.category}>
                <span className="cash-category-name">
                  <i style={{ background: data[index].color }} />
                  <span className="cash-category-label" title={item.category}>
                    {item.category}
                  </span>
                </span>
                <span className="expense-category-values">
                  <strong>{format(item.amount)}</strong>
                  <small>{item.percentage.toFixed(1)}%</small>
                </span>
              </div>
            ))}
            {!categories.length && (
              <p className="muted">
                Your categories, amounts and percentages will appear here as you
                add expenses.
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}

type CashTransactionProps = {
  entries: Entry[];
  currency: string;
  rates: Record<string, number>;
  edit: (entry: Entry) => void;
  remove: (entry: Entry) => void;
};

export function CashTransactions({
  entries,
  currency,
  rates,
  edit,
  remove,
}: CashTransactionProps) {
  const [limit, setLimit] = useState(TRANSACTION_PAGE_SIZE);
  const sorted = newestCashEntries(entries);
  const shown = sorted.slice(0, limit);
  return entries.length ? (
    <>
      <p className="muted">
        Showing {shown.length} of {entries.length} · Newest added first
      </p>
      <div className="table-wrap">
        <table className="cash-transactions">
          <thead>
            <tr>
              <th>Date</th>
              <th>Description</th>
              <th>Type</th>
              <th>Category</th>
              <th>Amount</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((e, index) => (
              <tr
                key={e.id}
                style={
                  {
                    "--transaction-delay": `${Math.min(index, 5) * 35}ms`,
                  } as CSSProperties
                }
              >
                <td>
                  <span className="cash-date-with-icon">
                    <TransactionIcon category={e.category} />
                    <span>
                      {new Date(`${e.date}T12:00:00`).toLocaleDateString()}
                    </span>
                  </span>
                </td>
                <td className="cash-description">
                  {e.description || e.name || e.category}
                </td>
                <td>
                  <span
                    className={`pill ${e.kind === "income" ? "gain" : "muted"}`}
                  >
                    {e.kind}
                  </span>
                </td>
                <td>{e.category}</td>
                <td>
                  <BaseAmount
                    value={e.price}
                    from={e.currency}
                    base={currency}
                    rates={rates}
                  />
                </td>
                <td>
                  <div className="actions">
                    <button
                      className="icon"
                      aria-label="Edit entry"
                      onClick={() => edit(e)}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      className="icon"
                      aria-label="Delete entry"
                      onClick={() => remove(e)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="cash-history-controls">
        {limit < entries.length && (
          <button onClick={() => setLimit((n) => n + TRANSACTION_PAGE_SIZE)}>
            Show {Math.min(TRANSACTION_PAGE_SIZE, entries.length - limit)} more
          </button>
        )}
        {limit > TRANSACTION_PAGE_SIZE && (
          <button
            className="quiet"
            onClick={() => setLimit(TRANSACTION_PAGE_SIZE)}
          >
            Show fewer
          </button>
        )}
      </div>
    </>
  ) : (
    <Empty
      title="No transactions"
      body="Add a transaction or adjust your filters."
    />
  );
}

export function PreviousCashMonths({
  asOf,
  ...props
}: CashTransactionProps & { asOf: string }) {
  const months = previousCashMonths(
    props.entries,
    props.currency,
    props.rates,
    asOf,
  );
  const [open, setOpen] = useState<string[]>([]);
  const format = (value: number) =>
    Number.isFinite(value)
      ? new Intl.NumberFormat(undefined, {
          style: "currency",
          currency: props.currency,
        }).format(value)
      : "Unavailable";
  return (
    <section className="panel previous-cash-months">
      <h2>Previous months</h2>
      <p className="muted">
        Open a month to see its transactions. Each month starts from zero.
      </p>
      {months.length ? (
        months.map((month) => (
          <details
            key={month.month}
            onToggle={(event) => {
              const expanded = event.currentTarget.open;
              setOpen((current) =>
                expanded
                  ? [...new Set([...current, month.month])]
                  : current.filter((m) => m !== month.month),
              );
            }}
          >
            <summary>
              <strong>{monthLabel(month.month)}</strong>
              <div className="cash-month-totals">
                <span>
                  Net cash{" "}
                  <strong className={month.net < 0 ? "loss" : "gain"}>
                    {format(month.net)}
                  </strong>
                </span>
                <span>
                  Income <strong>{format(month.income)}</strong>
                </span>
                <span>
                  Expenses <strong>{format(month.expenses)}</strong>
                </span>
              </div>
              <ChevronDown
                size={18}
                className="cash-month-chevron"
                aria-hidden="true"
              />
            </summary>
            {open.includes(month.month) && (
              <div className="cash-month-details">
                <CashTransactions {...props} entries={month.entries} />
              </div>
            )}
          </details>
        ))
      ) : (
        <p className="muted">
          Your monthly summaries will appear here when a month ends.
        </p>
      )}
    </section>
  );
}
