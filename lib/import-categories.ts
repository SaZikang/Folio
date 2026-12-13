export const importCategories = [
  "Food",
  "Transportation",
  "Entertainment",
  "Shopping",
] as const;
export type ImportCategory = (typeof importCategories)[number];
export type ImportKeywordRule = {
  id: string;
  keyword: string;
  category: ImportCategory;
  created_at: string;
};

export function normaliseImportName(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Literal, case-insensitive contains matching; the most specific keyword wins. */
export function matchImportRule(merchant: string, rules: ImportKeywordRule[]) {
  const name = normaliseImportName(merchant);
  return (
    rules
      .filter(
        (rule) =>
          normaliseImportName(rule.keyword) &&
          name.includes(normaliseImportName(rule.keyword)),
      )
      .sort(
        (a, b) =>
          normaliseImportName(b.keyword).length -
            normaliseImportName(a.keyword).length ||
          b.created_at.localeCompare(a.created_at) ||
          a.id.localeCompare(b.id),
      )[0] || null
  );
}

export const incomeImportCategories = [
  "Allowance",
  "Tuition",
  "Trading",
  "Gamble",
] as const;
export const decisionCategories = [
  ...importCategories,
  ...incomeImportCategories,
] as const;
export function categoriesForImport(kind: string): readonly string[] {
  return kind === "income" ? incomeImportCategories : importCategories;
}

/** Only a pending decision's identifier becomes an in-app review link; never a device key. */
export function importReviewPath(dedupe?: string | null): string | null {
  const match = dedupe?.match(
    /^auto-import-decision:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i,
  );
  return match ? `#cash?review=${match[1]}` : null;
}
