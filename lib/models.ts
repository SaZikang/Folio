export type Budget = {
  id: string;
  user_id: string;
  category: string;
  amount: number;
  currency: string;
};
export type Recurring = {
  id: string;
  user_id: string;
  kind: "income" | "expense";
  amount: number;
  currency: string;
  category: string;
  description: string;
  day: number;
  next_date: string;
};
export type Notification = {
  dedupe?: string | null;
  id: string;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
};
export type ImportBatch = { id: string; name: string; created_at: string };
export type Snapshot = {
  id: string;
  recorded_at: string;
  values: Record<string, number>;
  currency: string;
};
export type Preferences = {
  base_currency: string;
  theme: "light" | "dark";
  avatar: string;
  onboarded: boolean;
  timezone: string;
  graph_range: string;
  graph_ranges: Record<string, string>;
  layout: string[];
  hidden: string[];
};
