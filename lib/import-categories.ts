export const importCategories = [
  "Food",
  "Transportation",
  "Entertainment",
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
