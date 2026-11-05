import { goldGrams, goldPricePerGram } from "./gold";
import { ReportData } from "./report";
const names: Record<string, string> = {
  cash: "Cash",
  stocks: "Stocks",
  gold: "Gold",
  pokemon: "Pokémon",
};
const palette: Record<string, [number, number, number]> = {
  cash: [22, 125, 87],
  stocks: [53, 106, 230],
  gold: [164, 107, 10],
  pokemon: [135, 84, 190],
};
export async function createReportPdf(report: ReportData) {
  if (report.issue) throw new Error(report.issue);
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  pdf.setProperties({
    title: `Folio ${report.period} financial report`,
    author: "Folio",
    creator: "Folio",
  });
  const width = 170;
  let y = 31;
  const money = (v: number, c = report.currency) =>
    `${c} ${new Intl.NumberFormat("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)}`;
  const clean = (s: unknown) =>
    String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "");
  function room(height: number) {
    if (y + height > 270) {
      pdf.addPage();
      y = 31;
    }
  }
  function text(value: string, size = 10, bold = false) {
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(size);
    const lines = pdf.splitTextToSize(clean(value), width);
    room(lines.length * size * 0.45 + 4);
    pdf.setTextColor(25, 27, 30);
    pdf.text(lines, 20, y);
    y += lines.length * size * 0.45 + 4;
  }
  function section(title: string, followingHeight = 15) {
    y += 6;
    room(20 + followingHeight);
    text(title, 14, true);
    pdf.setDrawColor(226, 229, 233);
    pdf.line(20, y - 2, 190, y - 2);
    y += 3;
  }
  function row(label: string, value: string) {
    pdf.setFontSize(10);
    pdf.setFont("helvetica", "normal");
    const lines = pdf.splitTextToSize(clean(label), 105);
    room(Math.max(9, lines.length * 5 + 3));
    pdf.setFontSize(10);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(88, 94, 103);
    pdf.text(lines, 20, y);
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(25, 27, 30);
    pdf.text(clean(value), 190, y, { align: "right" });
    y += Math.max(9, lines.length * 5 + 3);
  }
  text(`${report.period} financial report`, 24, true);
  text(
    `${report.start} to ${report.end} | Base currency ${report.currency}`,
    10,
  );
  text(
    "Holdings at the period end are valued using the latest saved market quotes. Exchange rates use your latest saved rate set.",
    8,
  );
  section("Your financial picture");
  row("Total net assets", money(report.total));
  for (const [key, value] of Object.entries(report.assets))
    row(names[key], money(value));
  row("Income in this period", money(report.income));
  row("Expenses in this period", money(report.expenses));
  row("Net cash flow", money(report.income - report.expenses));
  row("Realized gain / loss in this period", money(report.realized));
  row("Unrealized gain / loss at period end", money(report.unrealized));
  section("Asset allocation", 65);
  room(63);
  const positive = Object.entries(report.assets).filter(([, v]) => v > 0),
    denom = positive.reduce((n, [, v]) => n + v, 0);
  const cx = 49,
    cy = y + 23,
    r = 22;
  let angle = -Math.PI / 2;
  if (!denom) {
    pdf.setFillColor(235, 237, 240);
    pdf.circle(cx, cy, r, "F");
  }
  for (const [key, value] of positive) {
    const theta = (value / denom) * Math.PI * 2,
      segments = Math.max(2, Math.ceil(theta * 18));
    const points: [number, number][] = [];
    const first: [number, number] = [
      cx + Math.cos(angle) * r,
      cy + Math.sin(angle) * r,
    ];
    points.push([first[0] - cx, first[1] - cy]);
    let previous = first;
    for (let i = 1; i <= segments; i++) {
      const point: [number, number] = [
        cx + Math.cos(angle + (theta * i) / segments) * r,
        cy + Math.sin(angle + (theta * i) / segments) * r,
      ];
      points.push([point[0] - previous[0], point[1] - previous[1]]);
      previous = point;
    }
    points.push([cx - previous[0], cy - previous[1]]);
    pdf.setFillColor(...palette[key]);
    pdf.lines(points, cx, cy, [1, 1], "F", true);
    angle += theta;
  }
  pdf.setFillColor(255, 255, 255);
  pdf.circle(cx, cy, 14, "F");
  Object.entries(report.assets).forEach(([key, value], i) => {
    pdf.setFillColor(...palette[key]);
    pdf.roundedRect(85, y + i * 10 + 2, 3, 3, 1, 1, "F");
    pdf.setFontSize(10);
    pdf.setTextColor(25, 27, 30);
    pdf.text(`${names[key]}: ${money(value)}`, 92, y + i * 10 + 5);
  });
  y += 60;
  if (report.assets.cash < 0)
    text(
      "Allocation includes positive balances. Negative cash reduces total net assets.",
      8,
    );
  section("Net worth history", 70);
  if (report.history.length) {
    room(67);
    const chartY = y,
      chartH = 48;
    const values = report.history.flatMap((r) =>
      (["cash", "stocks", "gold", "pokemon"] as const).map((k) =>
        Number(r[k] || 0),
      ),
    );
    const firstTime = report.history[0].timestamp,
      lastTime = report.history.at(-1)!.timestamp;
    const chartX = (i: number) =>
      20 +
      ((report.history[i].timestamp - firstTime) /
        (lastTime - firstTime || 1)) *
        width;
    const min = Math.min(0, ...values),
      max = Math.max(...values, 1),
      span = max - min || 1;
    pdf.setDrawColor(225, 229, 233);
    for (let i = 0; i <= 3; i++)
      pdf.line(20, chartY + (i * chartH) / 3, 190, chartY + (i * chartH) / 3);
    for (const key of ["cash", "stocks", "gold", "pokemon"] as const) {
      pdf.setDrawColor(...palette[key]);
      pdf.setLineWidth(0.6);
      for (let i = 1; i < report.history.length; i++) {
        pdf.line(
          chartX(i - 1),
          chartY +
            chartH -
            ((Number(report.history[i - 1][key]) - min) / span) * chartH,
          chartX(i),
          chartY +
            chartH -
            ((Number(report.history[i][key]) - min) / span) * chartH,
        );
      }
      if (report.history.length === 1)
        pdf.circle(
          105,
          chartY +
            chartH -
            ((Number(report.history[0][key]) - min) / span) * chartH,
          0.7,
          "S",
        );
    }
    y += 58;
    pdf.setFontSize(8);
    pdf.setTextColor(88, 94, 103);
    pdf.text(String(report.history[0].date), 20, y);
    pdf.text(String(report.history.at(-1)!.date), 190, y, { align: "right" });
    y += 8;
    text(
      "Cash (green), stocks (blue), gold (ochre), Pokémon (violet). Entry-date balances at saved daily closes; purchase cost before the first known price.",
      8,
    );
  } else text("No recorded valuations exist in this report period.", 10);
  section("Category spending", Math.min(report.categories.length, 6) * 18);
  if (!report.categories.length) text("No expenses recorded in this period.");
  for (const c of report.categories) {
    room(18);
    row(c.name, money(c.value));
    pdf.setFillColor(53, 106, 230);
    pdf.roundedRect(
      20,
      y - 2,
      Math.max(0.5, (c.value / (report.categories[0].value || 1)) * width),
      2,
      1,
      1,
      "F",
    );
    y += 6;
  }
  section(`Monthly budgets | ${report.end.slice(0, 7)}`);
  if (!report.budgets.length) text("No monthly budgets set.");
  for (const b of report.budgets)
    row(
      b.category,
      `${money(b.spent, b.currency)} / ${money(b.limit, b.currency)}`,
    );
  for (const asset of ["stocks", "gold", "pokemon"]) {
    const hs = report.holdings.filter(
      (h) => h.asset === asset && h.quantity > 0,
    );
    section(names[asset], hs.length ? 48 : 15);
    if (!hs.length) text("No holdings at the selected period end.");
    for (const h of hs) {
      room(38);
      text(`${h.symbol} | ${h.name}`, 11, true);
      row(
        h.asset === "gold" ? "Quantity (grams)" : "Quantity",
        (h.asset === "gold"
          ? goldGrams(h.quantity)
          : h.quantity
        ).toLocaleString("en", { maximumFractionDigits: 8 }),
      );
      row(
        h.asset === "gold"
          ? "Average purchase price / gram"
          : "Average purchase cost",
        money(
          h.asset === "gold" ? goldPricePerGram(h.average) : h.average,
          h.currency,
        ),
      );
      if (h.quote)
        row(
          "Market value",
          money(report.marketValues[`${h.asset}:${h.symbol}`]),
        );
    }
  }
  section("Period activity");
  if (!report.activity.length) text("No activity recorded in this period.");
  for (const e of [...report.activity].sort((a, b) =>
    a.date.localeCompare(b.date),
  )) {
    const activityText = `${e.date} | ${e.kind} | ${e.description || e.name || e.category}`;
    pdf.setFontSize(9);
    pdf.setFont("helvetica", "normal");
    room(
      pdf.splitTextToSize(clean(activityText), width).length * 9 * 0.45 + 15,
    );
    text(activityText, 9);
    row(
      e.asset === "cash"
        ? e.category
        : e.asset === "gold"
          ? `${goldGrams(e.quantity)} grams`
          : `${e.quantity} units`,
      money(e.price * e.quantity, e.currency),
    );
  }
  const pages = pdf.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    pdf.setPage(i);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(13);
    pdf.setTextColor(0, 0, 0);
    pdf.text("folio.", 20, 16);
    pdf.setDrawColor(226, 229, 233);
    pdf.line(20, 21, 190, 21);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(100, 105, 114);
    pdf.text("Personal financial report | Cash = income - expenses", 20, 284);
    pdf.text(`${i} / ${pages}`, 190, 284, { align: "right" });
  }
  return pdf;
}
