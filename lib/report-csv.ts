import Decimal from "decimal.js";
import Papa from "papaparse";
import type { ReportData } from "./report";

/** Export explicit units and normalized cost currency, including gold's ledger
 * ounces. Never interpret a merchant or description as a spreadsheet formula. */
export function createReportCsv(report: ReportData) {
  if (report.issue) throw new Error(report.issue);
  const rows: (string | number)[][] = [
    [
      "Section",
      "Date",
      "Asset",
      "Type",
      "Description",
      "Quantity",
      "Unit price",
      "Total",
      "Currency",
      "Unit",
    ],
    [
      "Summary",
      report.end,
      "All",
      "Net assets",
      `${report.period} report`,
      "",
      "",
      report.total,
      report.currency,
      "",
    ],
    [
      "Summary",
      report.end,
      "Cash",
      "Income",
      `${report.start} to ${report.end}`,
      "",
      "",
      report.income,
      report.currency,
      "",
    ],
    [
      "Summary",
      report.end,
      "Cash",
      "Expenses",
      `${report.start} to ${report.end}`,
      "",
      "",
      report.expenses,
      report.currency,
      "",
    ],
    ...Object.entries(report.assets).map(([asset, amount]) => [
      "Account",
      report.end,
      asset,
      "Market value",
      "",
      "",
      "",
      amount,
      report.currency,
      "",
    ]),
    ...report.activity.map((entry) => {
      const cash = entry.asset === "cash",
        price = cash ? entry.price : (entry.normalized_price ?? entry.price);
      return [
        "Transaction",
        entry.date,
        entry.asset,
        entry.kind,
        entry.description || entry.name || entry.category,
        cash ? 1 : entry.quantity,
        cash ? "" : price,
        cash ? price : new Decimal(price).mul(entry.quantity).toNumber(),
        cash ? entry.currency : entry.valuation_currency || entry.currency,
        {
          cash: "transaction",
          stocks: "shares",
          gold: "troy oz",
          pokemon: "cards",
        }[entry.asset],
      ];
    }),
  ];
  return "\uFEFF" + Papa.unparse(rows, { escapeFormulae: true });
}
