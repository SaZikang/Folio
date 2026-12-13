"use client";
import { useChartEntrance, useStartup } from "./motion";
import { historyDateLabel } from "@/lib/history";
import { convert } from "@/lib/finance";
import { useEffect, useRef, useState, ReactNode } from "react";
import { X, ArrowUpRight } from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
export const colors = {
  cash: "#1D7048",
  stocks: "#4AAF77",
  gold: "#A9C66C",
  pokemon: "#8CCFB0",
};
export function Money({
  value,
  currency = "MYR",
}: {
  value: number;
  currency?: string;
}) {
  const { entered } = useStartup();
  const [shown, setShown] = useState(0);
  const previous = useRef(0);
  useEffect(() => {
    if (!entered) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      previous.current = value;
      return;
    }
    let frame = 0;
    const start = performance.now(),
      from = previous.current;
    function tick(t: number) {
      const p = Math.min((t - start) / 550, 1);
      const next = from + (value - from) * (1 - Math.pow(1 - p, 3));
      previous.current = next;
      setShown(next);
      if (p < 1) frame = requestAnimationFrame(tick);
      else previous.current = value;
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, entered]);
  return <CurrencyDigits value={shown} currency={currency} />;
}

/** Locale-aware currency with subdued fractional digits, without splitting on a
 * literal dot (which is a thousands separator in some locales). */
export function CurrencyDigits({
  value,
  currency,
}: {
  value: number;
  currency: string;
}) {
  const parts = new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).formatToParts(value);
  return (
    <span className="currency-digits">
      {parts.map((part, index) => (
        <span
          key={index}
          className={
            part.type === "decimal" || part.type === "fraction"
              ? "money-decimal"
              : part.type === "currency"
                ? "money-currency"
                : undefined
          }
        >
          {part.value}
        </span>
      ))}
    </span>
  );
}
export function Modal({
  title,
  children,
  close,
  dismissible = true,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  dismissible?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    const el = ref.current;
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(event) => {
        if (dismissible) close();
        else event.preventDefault();
      }}
      aria-label={title}
    >
      <header>
        <h2>{title}</h2>
        <button
          className="icon"
          aria-label="Close dialog"
          onClick={close}
          disabled={!dismissible}
        >
          <X size={20} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function Empty({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-mark">
        <ArrowUpRight size={27} />
      </div>
      <h3>{title}</h3>
      <p>{body}</p>
      {action}
    </div>
  );
}
export function Chart({
  data,
  series = Object.keys(colors),
  currency,
}: {
  data: Record<string, any>[];
  series?: string[];
  currency: string;
}) {
  const { ref, visible, motion } = useChartEntrance();
  const calendarAxis =
    data.length > 0 &&
    data.every((row) => /^\d{4}-\d{2}-\d{2}$/.test(String(row.date)));
  const plotted: Record<string, any>[] = calendarAxis
    ? data.map((row) => ({
        ...row,
        timestamp: row.timestamp ?? Date.parse(`${row.date}T12:00:00Z`),
      }))
    : data;
  const dateLabel = (value: unknown, full = false) =>
    historyDateLabel(
      calendarAxis && Number.isFinite(Number(value))
        ? new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Kuala_Lumpur",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }).format(new Date(Number(value)))
        : String(value),
      full,
    );
  return (
    <div
      ref={ref}
      className="chart"
      role="img"
      aria-label={`Value history in ${currency}: ${series.join(", ")}`}
    >
      {visible && (
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={plotted}
            margin={{ top: 20, right: 15, left: 0, bottom: 0 }}
          >
            <CartesianGrid
              strokeDasharray="3 5"
              vertical={false}
              stroke="var(--line)"
            />
            <XAxis
              dataKey={calendarAxis ? "timestamp" : "date"}
              type={calendarAxis ? "number" : "category"}
              scale={calendarAxis ? "time" : "auto"}
              domain={calendarAxis ? ["dataMin", "dataMax"] : undefined}
              ticks={
                calendarAxis
                  ? [
                      ...new Map(
                        plotted.map((row) => [
                          String(row.date),
                          Number(row.timestamp),
                        ]),
                      ).values(),
                    ]
                  : undefined
              }
              tickFormatter={(value) => dateLabel(value)}
              tickLine={false}
              axisLine={false}
              minTickGap={35}
            />
            <YAxis tickLine={false} axisLine={false} width={65} />
            <Tooltip
              labelFormatter={(label) =>
                `${dateLabel(label, true)}${plotted.find((p) => p.timestamp === Number(label))?.baseline ? " · Opening balance" : ""}`
              }
              formatter={(value) =>
                new Intl.NumberFormat(undefined, {
                  style: "currency",
                  currency,
                }).format(Number(value))
              }
              contentStyle={{
                background: "var(--surface)",
                border: "1px solid var(--line)",
                borderRadius: 12,
              }}
            />
            <Legend />
            {series.map((s, i) => (
              <Line
                key={s}
                type={
                  series.every((key) => key === "income" || key === "expense")
                    ? "stepAfter"
                    : "monotone"
                }
                dataKey={s}
                stroke={
                  colors[s as keyof typeof colors] ||
                  ["#167d57", "#bf3947"][i % 2]
                }
                strokeWidth={2.5}
                name={
                  {
                    cash: "Cash",
                    stocks: "Stocks",
                    gold: "Gold",
                    pokemon: "Pokémon",
                    income: "Income",
                    expense: "Expenses",
                  }[s] || s
                }
                strokeDasharray={i === 1 ? "8 2" : i === 2 ? "3 2" : undefined}
                dot={data.length === 1 ? { r: 4 } : false}
                activeDot={{ r: 5 }}
                isAnimationActive={motion}
                animationDuration={1200}
                animationEasing="ease-in-out"
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
export function Allocation({ values }: { values: Record<string, number> }) {
  const { ref, visible, motion } = useChartEntrance();
  const data = Object.entries(values)
    .filter(([, v]) => v > 0)
    .map(([name, value]) => ({ name, value }));
  return (
    <div ref={ref} className="allocation">
      <div className="donut">
        {visible && (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data.length ? data : [{ name: "No assets", value: 1 }]}
                dataKey="value"
                innerRadius="70%"
                outerRadius="92%"
                paddingAngle={data.length ? 4 : 0}
                stroke="none"
                isAnimationActive={motion}
                animationDuration={1100}
                animationEasing="ease-in-out"
              >
                {(data.length ? data : [{ name: "none" }]).map((x) => (
                  <Cell
                    key={x.name}
                    fill={
                      colors[x.name as keyof typeof colors] || "var(--line)"
                    }
                  />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        )}
      </div>
      {values.cash < 0 && (
        <small>
          Allocation shows positive balances. Negative cash reduces net assets.
        </small>
      )}
      {Object.entries(values).map(([name, value]) => (
        <div className="legend-row" key={name}>
          <span>
            <i style={{ background: colors[name as keyof typeof colors] }} />
            {name === "pokemon"
              ? "Pokémon"
              : name[0].toUpperCase() + name.slice(1)}
          </span>
          <strong>
            {data.reduce((v, e) => v + e.value, 0)
              ? ((value / data.reduce((v, e) => v + e.value, 0)) * 100).toFixed(
                  1,
                )
              : "0"}
            %
          </strong>
        </div>
      ))}
    </div>
  );
}

export function BaseAmount({
  value,
  from,
  base,
  rates,
}: {
  value: number;
  from: string;
  base: string;
  rates: Record<string, number>;
}) {
  try {
    const converted = convert(value, from, base, rates);
    const format = (v: number, currency: string) =>
      new Intl.NumberFormat(undefined, { style: "currency", currency }).format(
        v,
      );
    return (
      <span className="base-amount">
        <CurrencyDigits value={converted} currency={base} />
        {from !== base && <small>{format(value, from)}</small>}
      </span>
    );
  } catch {
    return (
      <span className="muted" title="Refresh exchange rates in Settings">
        Unavailable
      </span>
    );
  }
}
