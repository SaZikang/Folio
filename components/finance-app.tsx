"use client";
import { MotionMain, Startup, useStartup } from "./motion";
import { AutoImportSettings, AutoImportInbox } from "./auto-import";
import { CashTransactions, PreviousCashMonths } from "./cash-flow";
import { cashMonth, monthLabel, monthlyBudget } from "@/lib/cash-flow";
import { PokemonMarketHistory, PokemonLink } from "./pokemon-market";
import type { DailyClose } from "@/lib/history";
import { useEffect, useState, useCallback, useRef, FormEvent } from "react";
import { flushSync } from "react-dom";
import { Session } from "@supabase/supabase-js";
import {
  LayoutDashboard,
  ArrowLeftRight,
  ChartNoAxesCombined,
  Gem,
  Layers,
  Bell,
  FileChartColumn,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  ArrowUpRight,
  Sun,
  Moon,
  Eye,
  EyeOff,
  LogOut,
  Upload,
  Trash2,
  Pencil,
  GripVertical,
  Wallet,
  ChevronUp,
  ChevronDown,
  MoreHorizontal,
  SlidersHorizontal,
  Orbit,
  Hexagon,
  Flower2,
  Diamond,
} from "lucide-react";
import { db, configured } from "@/lib/supabase";
import {
  Entry,
  Quote,
  holdings,
  cash,
  convert,
  today,
  validateEntry,
  Holding,
  valuePortfolio,
} from "@/lib/finance";
import {
  Modal,
  Empty,
  Money,
  Chart,
  Allocation,
  colors,
  BaseAmount,
  CurrencyDigits,
} from "./primitives";
import CsvImport from "./import";
import { goldGrams, goldPricePerGram } from "@/lib/gold";
import Auth from "./auth";
import EntryForm from "./forms/entry-form";
import { SelectField, currencyChoices } from "./form-controls";
import {
  AvatarPicker,
  SimpleForm,
  KeyField,
  PasswordForm,
  DeleteAccount,
} from "./forms/settings-forms";
import {
  Range,
  History,
  safeGain,
  DailyGain,
  BudgetList,
  RealizedHistory,
  GoldSpot,
} from "./financial-widgets";
import { currencies, categoryNames, avatars, widgetLabels } from "@/lib/config";
import { api } from "@/lib/api";
import {
  sortHoldings,
  holdingSortOptions,
  type HoldingSort,
} from "@/lib/holding-sort";
import Reports from "./reports";
import { revealTheme } from "@/lib/theme-reveal";
import Dashboard from "./dashboard";
import {
  FinancialHero,
  FinancialMetrics,
  MobilePageActions,
  NotificationCenter,
  type FinancialHeroProps,
} from "./page-system";
import type {
  Budget,
  Recurring,
  Notification,
  ImportBatch,
  Snapshot,
  Preferences,
} from "@/lib/models";
const pages = [
  ["dashboard", "Overview", LayoutDashboard],
  ["cash", "Cash flow", ArrowLeftRight],
  ["stocks", "Stocks", ChartNoAxesCombined],
  ["pokemon", "Pokémon", Layers],
  ["gold", "Gold", Gem],
  ["notifications", "Notifications", Bell],
  ["reports", "Reports", FileChartColumn],
  ["settings", "Settings", Settings],
] as const;
const initialPrefs: Preferences = {
  base_currency: "MYR",
  theme: "light",
  avatar: "orbit",
  onboarded: false,
  timezone: "UTC",
  graph_range: "1W",
  graph_ranges: {},
  layout: [
    "history",
    "allocation",
    "cash",
    "stocks",
    "gold",
    "pokemon",
    "activity",
    "budgets",
    "performance",
  ],
  hidden: [] as string[],
};
export default function FinanceApp() {
  return (
    <Startup>
      <FinanceWorkspace />
    </Startup>
  );
}
function FinanceWorkspace() {
  const { entered, setReady } = useStartup();
  const [session, setSession] = useState<Session | null>(null),
    [boot, setBoot] = useState(true),
    [page, setPage] = useState("dashboard"),
    [calendarDay, setCalendarDay] = useState(today),
    [collapsed, setCollapsed] = useState(false),
    [menu, setMenu] = useState(false),
    [bell, setBell] = useState(false),
    [moreOpen, setMoreOpen] = useState(false),
    [settingsTab, setSettingsTab] = useState("Profile"),
    [entries, setEntries] = useState<Entry[]>([]),
    [quotes, setQuotes] = useState<Quote[]>([]),
    [pokemonLink, setPokemonLink] = useState<Holding | null>(null),
    [snapshots, setSnapshots] = useState<Snapshot[]>([]),
    [dailyCloses, setDailyCloses] = useState<DailyClose[]>([]),
    [prefs, setPrefs] = useState(initialPrefs),
    [budgets, setBudgets] = useState<Budget[]>([]),
    [recurring, setRecurring] = useState<Recurring[]>([]),
    [notifications, setNotifications] = useState<Notification[]>([]),
    [imports, setImports] = useState<ImportBatch[]>([]),
    [categories, setCategories] = useState(categoryNames),
    [rates, setRates] = useState<Record<string, number>>({ USD: 1 }),
    [fxDate, setFxDate] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [loaded, setLoaded] = useState(false),
    [modal, setModal] = useState(""),
    [edit, setEdit] = useState<Entry | null>(null),
    [sale, setSale] = useState<Holding | null>(null),
    [confirm, setConfirm] = useState<{
      title: string;
      run: () => Promise<void>;
    } | null>(null),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [cashCategory, setCashCategory] = useState("All categories"),
    [holdingSorts, setHoldingSorts] = useState<Record<string, HoldingSort>>({}),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(today()),
    [notice, setNotice] = useState(""),
    [dailyValue, setDailyValue] = useState(false),
    [refreshFailures, setRefreshFailures] = useState<string[]>([]),
    [newKind, setNewKind] = useState<Entry["kind"] | undefined>(undefined),
    [drag, setDrag] = useState(""),
    [offline, setOffline] = useState(false);
  useEffect(() => {
    setReady(!boot && (!session || loaded));
  }, [boot, session, loaded, setReady]);
  useEffect(() => {
    const update = () => setCalendarDay(today());
    const timer = window.setInterval(update, 60000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  const previousCalendarDay = useRef(calendarDay);
  useEffect(() => {
    const previousDay = previousCalendarDay.current;
    if (page === "cash") {
      setTo((previous) =>
        previous === previousDay || previous < calendarDay.slice(0, 7) + "-01"
          ? calendarDay
          : previous,
      );
      setFrom((previous) =>
        previous && previous < calendarDay.slice(0, 7) + "-01" ? "" : previous,
      );
    }
    previousCalendarDay.current = calendarDay;
  }, [calendarDay, page]);
  const activeThemeFinish = useRef<(() => void) | null>(null);
  const currentUser = useRef<string | undefined>(undefined);
  const requestVersion = useRef(0);
  currentUser.current = session?.user.id;
  const uid = session?.user.id;
  const graphRange = prefs.graph_ranges?.[page] || prefs.graph_range;
  const load = useCallback(async () => {
    if (!uid) return;
    const version = ++requestVersion.current;
    const tables = [
      "entries",
      "quotes",
      "preferences",
      "budgets",
      "recurring",
      "notifications",
      "imports",
      "categories",
      "fx",
      "snapshots",
      "daily_closes",
    ];
    const result = await Promise.all(
      tables.map(async (t) => {
        let data: any[] = [];
        for (let offset = 0; ; offset += 1000) {
          const r = await db
            .from(t)
            .select("*")
            .eq("user_id", uid)
            .order(
              t === "entries"
                ? "sequence"
                : ["preferences", "fx"].includes(t)
                  ? "user_id"
                  : t === "quotes"
                    ? "symbol"
                    : "id",
            )
            .range(offset, offset + 999);
          if (r.error) return { data: [], error: r.error };
          data.push(...(r.data || []));
          if ((r.data || []).length < 1000) break;
        }
        return { data, error: null };
      }),
    );
    if (currentUser.current !== uid || version !== requestVersion.current)
      return;
    const failed = result.find((r) => r.error);
    if (failed) {
      setError(
        navigator.onLine
          ? failed.error!.message
          : "You are offline. Showing your last loaded values. Reconnect to sync changes.",
      );
      setLoaded(true);
      return;
    }
    const [en, qu, pr, bu, re, no, im, ca, fx, sn, dc] = result.map(
      (r) => r.data || [],
    );
    setSnapshots(sn);
    setDailyCloses(dc);
    setEntries(en as Entry[]);
    setQuotes(qu as Quote[]);
    setPrefs(pr[0] || initialPrefs);
    setBudgets(bu);
    setRecurring(re);
    setNotifications(
      no.sort((a, b) => b.created_at.localeCompare(a.created_at)),
    );
    setImports(im);
    setCategories([...new Set([...categoryNames, ...ca.map((c) => c.name)])]);
    if (fx[0]) {
      setRates(fx[0].rates);
      setFxDate(fx[0].updated_at);
    }
    setLoaded(true);
  }, [uid]);
  useEffect(() => {
    db.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setBoot(false);
    });
    const { data } = db.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      if (!s) {
        requestVersion.current++;
        setEntries([]);
        setQuotes([]);
        setSnapshots([]);
        setDailyCloses([]);
        setBudgets([]);
        setRecurring([]);
        setNotifications([]);
        setImports([]);
        setPrefs(initialPrefs);
        setRates({ USD: 1 });
        setError("");
        setLoaded(false);
      }
    });
    const route = () => {
      const value = location.hash.slice(1).split("?")[0];
      if (pages.some((p) => p[0] === value)) setPage(value);
    };
    route();
    window.addEventListener("hashchange", route);
    return () => {
      data.subscription.unsubscribe();
      window.removeEventListener("hashchange", route);
    };
  }, []);
  useEffect(() => {
    if (!uid) return;
    const network = () => setOffline(!navigator.onLine);
    network();
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    void (async () => {
      const { error: timezoneError } = await db
        .from("preferences")
        .update({ timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })
        .eq("user_id", uid);
      if (timezoneError) setError(timezoneError.message);
      const { error: maintenanceError } = await db.rpc("maintain_account");
      if (maintenanceError) setError(maintenanceError.message);
      await load();
    })();
    void db
      .from("fx")
      .select("updated_at")
      .eq("user_id", uid)
      .maybeSingle()
      .then(({ data }) => {
        if (!data || Date.now() - Date.parse(data.updated_at) > 86400000)
          void api("market", { action: "fx" })
            .then(() => load())
            .catch((e) => setError(e.message));
      });
    const channel = db
      .channel(`finance:${uid}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", filter: `user_id=eq.${uid}` },
        () => load(),
      )
      .subscribe();
    const focus = () => load();
    const reconciliation = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 60000);
    window.addEventListener("focus", focus);
    return () => {
      clearInterval(reconciliation);
      void db.removeChannel(channel);
      window.removeEventListener("focus", focus);
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
    };
  }, [uid, load]);
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme;
  }, [prefs.theme]);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    setQuery("");
    setFilter("all");
  }, [page]);
  useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      activeThemeFinish.current?.();
      if (!(event.target as Element).closest(".popover-wrap")) {
        setMenu(false);
        setBell(false);
      }
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenu(false);
        setBell(false);
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Something went wrong. Please retry.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function savePrefs(change: Partial<typeof initialPrefs>) {
    const { error } = await db
      .from("preferences")
      .update(change)
      .eq("user_id", uid!);
    if (error) throw error;
    setPrefs((p) => ({ ...p, ...change }));
  }
  async function remove(table: string, id: string) {
    const { error } = await db.from(table).delete().eq("id", id);
    if (error) throw error;
    await api("snapshot").catch(() => {});
    await load();
    setConfirm(null);
  }
  function nav(id: string) {
    activeThemeFinish.current?.();
    location.hash = id;
    setPage(id);
    setMenu(false);
    setBell(false);
    setMoreOpen(false);
    setQuery("");
    setFilter("all");
    setCashCategory("All categories");
    setRefreshFailures([]);
  }
  function theme(e: React.MouseEvent) {
    activeThemeFinish.current?.();
    const next = prefs.theme === "light" ? "dark" : "light";
    const rect = e.currentTarget.getBoundingClientRect();
    activeThemeFinish.current = revealTheme(
      next,
      e.clientX || rect.left + rect.width / 2,
      e.clientY || rect.top + rect.height / 2,
      () => {
        flushSync(() => setPrefs((p) => ({ ...p, theme: next })));
        document.documentElement.dataset.theme = next;
        activeThemeFinish.current = null;
        void run(() => savePrefs({ theme: next }));
      },
    );
  }
  const {
    totals,
    holdings: hs,
    errors: valuationErrors,
  } = valuePortfolio(entries, quotes, rates, prefs.base_currency);
  const valuationError = [...new Set(Object.values(valuationErrors))].join(" ");
  const fmt = (v: number, c = prefs.base_currency) =>
    new Intl.NumberFormat(undefined, { style: "currency", currency: c }).format(
      v,
    );
  const fmtValue = (value: number, currency = prefs.base_currency) => (
    <CurrencyDigits value={value} currency={currency} />
  );
  const fmtBase = (value: number, from: string) => {
    try {
      return (
        <CurrencyDigits
          value={convert(value, from, prefs.base_currency, rates)}
          currency={prefs.base_currency}
        />
      );
    } catch {
      return "Unavailable";
    }
  };
  const currentMonth = calendarDay.slice(0, 7);
  const month = entries.filter(
    (e) => e.date.startsWith(currentMonth) && e.date <= calendarDay,
  );
  const monthlyCash = cashMonth(
    entries,
    currentMonth,
    prefs.base_currency,
    rates,
    calendarDay,
  );
  function sum(es: Entry[], kind: string) {
    try {
      return es
        .filter((e) => e.kind === kind)
        .reduce(
          (v, e) =>
            v + convert(e.price, e.currency, prefs.base_currency, rates),
          0,
        );
    } catch {
      return NaN;
    }
  }
  const income = sum(month, "income"),
    expense = sum(month, "expense"),
    total = Object.values(totals).reduce((a, b) => a + b, 0);
  const current = pages.find((p) => p[0] === page)!;
  const Avatar = avatars[prefs.avatar as keyof typeof avatars] || Orbit;
  const assetPage = ["stocks", "pokemon", "gold"].includes(page);
  const shown = entries
    .filter(
      (e) =>
        (page === "cash"
          ? e.asset === "cash" && e.date.startsWith(currentMonth)
          : e.asset === page) &&
        (!query ||
          `${e.name} ${e.symbol} ${e.category} ${e.description}`
            .toLowerCase()
            .includes(query.toLowerCase())) &&
        (filter === "all" || e.kind === filter) &&
        (page !== "cash" ||
          cashCategory === "All categories" ||
          e.category === cashCategory) &&
        (!from || e.date >= from) &&
        e.date <= to,
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  const holdingSort = holdingSorts[page] || "added-desc";
  const visibleHoldings = sortHoldings(
    hs.filter(
      (h) =>
        h.asset === page &&
        h.quantity > 0 &&
        `${h.name} ${h.symbol}`.toLowerCase().includes(query.toLowerCase()),
    ),
    entries,
    holdingSort,
    prefs.base_currency,
    rates,
  );
  function emptyEntry(kind?: Entry["kind"]) {
    setNewKind(kind);
    setEdit(null);
    setSale(null);
    setModal("entry");
  }
  async function deleteHolding(h: Holding) {
    const { error } = await db
      .from("entries")
      .delete()
      .eq("asset", h.asset)
      .eq("symbol", h.symbol);
    if (error) throw error;
    await api("snapshot").catch(() => {});
    await load();
    setConfirm(null);
  }
  async function refresh(onlyFailed = false) {
    let targets = hs
      .filter((h) => h.asset === page && h.quantity > 0)
      .map((h) => h.symbol);
    if (page === "gold" && !targets.length) targets.push("XAU");
    if (onlyFailed) targets = refreshFailures;
    const failedSymbols: string[] = [];
    const failures: string[] = [];
    let count = 0;
    for (const symbol of targets) {
      try {
        await api("market", { provider: page, symbol, action: "quote" });
        count++;
      } catch (e) {
        failedSymbols.push(symbol);
        failures.push(`${symbol}: ${(e as Error).message}`);
      }
    }
    setRefreshFailures(failedSymbols);
    await api("snapshot").catch((e) => failures.push(e.message));
    await load();
    if (count)
      setNotice(`${count} ${count === 1 ? "price" : "prices"} refreshed.`);
    if (failures.length) throw new Error(failures.join(" "));
  }

  function markAllNotificationsRead() {
    return run(async () => {
      const { error } = await db
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("user_id", uid!)
        .is("read_at", null);
      if (error) throw error;
      await load();
    });
  }

  function saveWorkspacePreferences() {
    return run(async () => {
      await savePrefs({
        base_currency: prefs.base_currency,
        theme: prefs.theme,
        avatar: prefs.avatar,
      });
      setNotice(
        "Workspace preferences saved. Individual forms keep their own Save buttons.",
      );
    });
  }

  const financialHeroProps: FinancialHeroProps = {
    asset: page as FinancialHeroProps["asset"],
    entries,
    quotes,
    holdings: hs,
    totals,
    errors: valuationErrors,
    currency: prefs.base_currency,
    rates,
    monthlyCash,
    dailyCloses,
    snapshots,
    range: graphRange,
    budgets,
    asOf: calendarDay,
    setRange: (value) => {
      void run(() =>
        savePrefs({
          graph_range: value,
          graph_ranges: { ...prefs.graph_ranges, [page]: value },
        }),
      );
    },
    add: () => emptyEntry(),
    income: () => emptyEntry("income"),
    expense: () => emptyEntry("expense"),
    budgetControls: (
      <section className="cash-monthly-budget">
        <div className="section-heading">
          <h2>Monthly budget</h2>
          <button onClick={() => setModal("budget")}>
            <Plus size={16} />
            Set budget
          </button>
        </div>
        <BudgetList budgets={budgets} entries={month} rates={rates} />
        {budgets.length > 0 && (
          <button
            className="quiet"
            onClick={() =>
              setConfirm({
                title: "Remove monthly budget?",
                run: async () => {
                  const { error } = await db
                    .from("budgets")
                    .delete()
                    .eq("user_id", uid!);
                  if (error) throw error;
                  await load();
                  setConfirm(null);
                },
              })
            }
          >
            Remove budget
          </button>
        )}
      </section>
    ),
    allActivity: () => {
      setFilter("all");
      setCashCategory("All categories");
      document
        .getElementById("activity-filters")
        ?.scrollIntoView({ behavior: "smooth" });
    },
  };

  if (boot)
    return (
      <div className="loading-page">
        <div className="skeleton" />
        <div className="skeleton" />
      </div>
    );
  if (!session) return <Auth configured={configured} />;
  return (
    <div
      className={`app folio-system page-${page} ${collapsed ? "collapsed" : ""}`}
    >
      <a href="#main" className="skip">
        Skip to content
      </a>
      <aside className="sidebar">
        <a href="#dashboard" className="brand">
          <span className="brand-mark">
            <ChartNoAxesCombined size={24} />
          </span>
          <span>
            folio<span className="brand-dot">.</span>
          </span>
        </a>
        <div className="sidebar-label">Your workspace</div>
        <nav>
          {pages.map(([id, label, Icon]) => (
            <a
              key={id}
              href={`#${id}`}
              onClick={() => nav(id)}
              title={label}
              className={page === id ? "active" : ""}
              aria-current={page === id ? "page" : undefined}
            >
              <Icon size={20} />
              <span>{label}</span>
              {id === "notifications" &&
                notifications.some((n) => !n.read_at) && (
                  <b className="nav-dot" />
                )}
            </a>
          ))}
        </nav>
        <div className="sidebar-foot">
          <p>
            Everything you own.
            <br />
            One clear picture.
          </p>
          <button
            className="quiet"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen size={20} />
            ) : (
              <>
                <PanelLeftClose size={20} />
                <span>Collapse sidebar</span>
              </>
            )}
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header
          className={`topbar ${page === "dashboard" ? "overview-topbar" : ""}`}
        >
          <a
            href="#dashboard"
            onClick={() => nav("dashboard")}
            className="brand mobile-brand"
            aria-label="Folio overview"
          >
            <span className="brand-mark">
              <ChartNoAxesCombined size={20} />
            </span>
            <span>
              folio<span className="brand-dot">.</span>
            </span>
          </a>
          <span className="workspace-breadcrumb">
            Personal workspace <span className="muted">/ {current[1]}</span>
          </span>
          <div className="top-actions">
            {
              <button
                className="icon"
                onClick={() => nav("settings")}
                aria-label="Workspace settings"
                title="Workspace settings"
              >
                <Settings size={19} />
              </button>
            }
            <button
              className="icon"
              onClick={theme}
              aria-label="Switch color theme"
            >
              {prefs.theme === "light" ? <Moon size={19} /> : <Sun size={19} />}
            </button>
            <div className="popover-wrap">
              <button
                className="icon"
                aria-label="Recent notifications"
                aria-expanded={bell}
                onClick={() => {
                  setBell(!bell);
                  setMenu(false);
                }}
              >
                <Bell size={20} />
                {notifications.filter((n) => !n.read_at).length > 0 && (
                  <b className="badge">
                    {notifications.filter((n) => !n.read_at).length}
                  </b>
                )}
              </button>
              {bell && (
                <div className="popover">
                  <h3>Notifications</h3>
                  {notifications.slice(0, 3).map((n) => (
                    <button
                      key={n.id}
                      className="notification"
                      onClick={() =>
                        run(async () => {
                          const { error } = await db
                            .from("notifications")
                            .update({ read_at: new Date().toISOString() })
                            .eq("id", n.id);
                          if (error) throw error;
                          nav("notifications");
                          await load();
                        })
                      }
                    >
                      {n.title}
                    </button>
                  ))}
                  <button onClick={() => nav("notifications")}>
                    View all notifications
                  </button>
                </div>
              )}
            </div>
            <div className="popover-wrap">
              <button
                className="avatar"
                aria-label="Account menu"
                aria-expanded={menu}
                onClick={() => {
                  setMenu(!menu);
                  setBell(false);
                }}
              >
                <Avatar size={23} />
              </button>
              {menu && (
                <div className="popover">
                  <p>{session.user.email}</p>
                  <button onClick={() => nav("settings")}>
                    <Settings size={16} />
                    Settings
                  </button>
                  <button
                    onClick={() =>
                      run(async () => {
                        const { error } = await db.auth.signOut({
                          scope: "local",
                        });
                        if (error) throw error;
                      })
                    }
                  >
                    <LogOut size={16} />
                    Log out this device
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        <MotionMain
          id="main"
          key={page}
          className={`workspace-main route-${page} ${entered ? "motion-ready" : ""}`}
        >
          {page !== "dashboard" && (
            <div className="page-heading">
              <div>
                <h1>{current[1]}</h1>
                <p>
                  {page === "cash"
                    ? "Understand what comes in and where it goes."
                    : assetPage
                      ? "Track what you own, and how it grows."
                      : page === "settings"
                        ? "Make this workspace yours."
                        : page === "reports"
                          ? "The full picture, ready to take with you."
                          : "Updates worth your attention."}
                </p>
              </div>
              <div className="actions page-actions">
                <span className="context-pill">
                  All accounts in {prefs.base_currency}
                </span>
                {(page === "cash" || assetPage) && (
                  <>
                    {assetPage && (
                      <button
                        disabled={busy}
                        onClick={() => run(() => refresh())}
                      >
                        <RefreshCw size={16} />
                        Refresh prices
                      </button>
                    )}
                    <button className="primary" onClick={() => emptyEntry()}>
                      <Plus size={17} />
                      {page === "cash"
                        ? "Add transaction"
                        : page === "gold"
                          ? "Add purchase"
                          : "Add " + (page === "stocks" ? "stock" : "card")}
                    </button>
                  </>
                )}
                {page === "notifications" && (
                  <button
                    className="primary"
                    disabled={
                      busy ||
                      !notifications.some(
                        (notification) => !notification.read_at,
                      )
                    }
                    onClick={markAllNotificationsRead}
                  >
                    Mark all read
                  </button>
                )}
                {page === "reports" && (
                  <button
                    className="primary"
                    onClick={() =>
                      document.getElementById("report-export")?.scrollIntoView({
                        behavior: matchMedia("(prefers-reduced-motion: reduce)")
                          .matches
                          ? "auto"
                          : "smooth",
                      })
                    }
                  >
                    Export options <ArrowUpRight size={15} />
                  </button>
                )}
                {page === "settings" && (
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={saveWorkspacePreferences}
                  >
                    Save preferences
                  </button>
                )}
              </div>
            </div>
          )}
          {offline && (
            <div className="message" role="status">
              You’re offline. Last loaded values remain visible. Reconnect
              before saving or refreshing prices.
            </div>
          )}
          {fxDate && Date.now() - Date.parse(fxDate) > 48 * 3600000 && (
            <div className="message" role="status">
              Exchange rates are over 48 hours old. Refresh rates in Settings
              for current currency conversions.
            </div>
          )}
          {error && (
            <div className="message error" role="alert">
              {error}
              <button
                onClick={() =>
                  run(() =>
                    assetPage && refreshFailures.length
                      ? refresh(true)
                      : load(),
                  )
                }
              >
                {assetPage && refreshFailures.length
                  ? "Retry failed prices"
                  : "Retry"}
              </button>
            </div>
          )}
          {notice && (
            <div className="message" role="status">
              {notice}
            </div>
          )}
          {!loaded ? (
            <div className="skeleton-grid">
              <div className="skeleton" />
              <div className="skeleton" />
            </div>
          ) : (
            <>
              {!prefs.onboarded && (
                <section className="onboarding">
                  <div>
                    <h2>Welcome to your fresh start</h2>
                    <p>
                      Choose your avatar, appearance and currency. Your finances
                      begin with your first entry.
                    </p>
                  </div>
                  <div className="actions">
                    <AvatarPicker
                      value={prefs.avatar}
                      change={(v) => run(() => savePrefs({ avatar: v }))}
                    />
                    <SelectField
                      label="Base currency"
                      value={prefs.base_currency}
                      onValueChange={(value) =>
                        run(() => savePrefs({ base_currency: value }))
                      }
                      options={currencyChoices(currencies)}
                    />
                    <button onClick={theme}>
                      {prefs.theme === "light" ? "Light" : "Dark"} theme
                    </button>
                    <button
                      className="primary"
                      onClick={() =>
                        run(async () => {
                          await savePrefs({ onboarded: true });
                          nav("cash");
                          emptyEntry();
                        })
                      }
                    >
                      Add first income
                    </button>
                    <button
                      onClick={() => run(() => savePrefs({ onboarded: true }))}
                    >
                      Start empty
                    </button>
                  </div>
                </section>
              )}
              {page === "dashboard" && (
                <>
                  {valuationError && (
                    <div className="message">
                      {valuationError}{" "}
                      <button
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            await api("market", { action: "fx" });
                            await db.rpc("maintain_account");
                            await load();
                          })
                        }
                      >
                        Refresh exchange rates
                      </button>
                    </div>
                  )}
                  <Dashboard
                    entries={entries}
                    quotes={quotes}
                    holdings={hs}
                    totals={totals}
                    snapshots={snapshots}
                    dailyCloses={dailyCloses}
                    prefs={prefs}
                    budgets={budgets}
                    rates={rates}
                    monthlyCash={monthlyCash}
                    asOf={calendarDay}
                    valuationError={valuationError}
                    valuationErrors={valuationErrors}
                    graphRange={graphRange}
                    savePrefs={(change) => run(() => savePrefs(change))}
                    nav={nav}
                    busy={busy}
                    addIncome={() => {
                      nav("cash");
                      emptyEntry("income");
                    }}
                  />
                </>
              )}
              {(page === "cash" || assetPage) && (
                <>
                  <FinancialHero {...financialHeroProps} />
                  {page === "gold" && (
                    <GoldSpot
                      quote={quotes.find((q) => q.asset === "gold")}
                      currency={prefs.base_currency}
                      rates={rates}
                    />
                  )}
                  {page === "pokemon" && (
                    <PokemonMarketHistory
                      holdings={hs}
                      currency={prefs.base_currency}
                      rates={rates}
                      uid={uid!}
                    />
                  )}
                  <div
                    className={`ledger-bento ${page === "cash" ? "cash-ledger-bento" : ""}`}
                  >
                    <div className="ledger-primary">
                      <MobilePageActions {...financialHeroProps} />
                      <details
                        className={`activity-filter-drawer ${page === "cash" ? "cash-filter-drawer" : "asset-filter-drawer"}`}
                        open={page === "cash" ? undefined : true}
                        id="activity-filters"
                      >
                        <summary
                          aria-label="Filter transactions"
                          title="Filter transactions"
                        >
                          <SlidersHorizontal size={21} />
                          <span className="sr-only">Filter transactions</span>
                          {(query ||
                            filter !== "all" ||
                            cashCategory !== "All categories" ||
                            from) && <i className="filter-active-dot" />}
                        </summary>
                        <div className="activity-filter-content panel">
                          <div className="filters">
                            <label>
                              Search
                              <input
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder={
                                  page === "cash"
                                    ? "Search transactions"
                                    : "Search holdings"
                                }
                              />
                            </label>
                            <label>
                              Type
                              <SelectField
                                label="Activity type"
                                value={filter}
                                onValueChange={setFilter}
                                options={[
                                  { value: "all", label: "All activity" },
                                  ...(page === "cash"
                                    ? ["income", "expense"]
                                    : ["buy", "sell"]
                                  ).map((k) => ({
                                    value: k,
                                    label: k[0].toUpperCase() + k.slice(1),
                                  })),
                                ]}
                              />
                            </label>
                            <label>
                              From
                              <input
                                type="date"
                                value={
                                  page === "cash"
                                    ? from >= currentMonth + "-01"
                                      ? from
                                      : currentMonth + "-01"
                                    : from
                                }
                                min={
                                  page === "cash"
                                    ? currentMonth + "-01"
                                    : undefined
                                }
                                max={to}
                                onChange={(e) => setFrom(e.target.value)}
                              />
                            </label>
                            <label>
                              To
                              <input
                                type="date"
                                value={to}
                                min={
                                  page === "cash"
                                    ? currentMonth + "-01"
                                    : undefined
                                }
                                max={calendarDay}
                                onChange={(e) => setTo(e.target.value)}
                              />
                            </label>
                          </div>
                          {page === "cash" && (
                            <div
                              className="category-filter-pills"
                              aria-label="Filter transactions by category"
                            >
                              {[
                                "All categories",
                                ...new Set(
                                  monthlyCash.entries
                                    .map((entry) => entry.category)
                                    .filter(Boolean),
                                ),
                              ].map((category) => (
                                <button
                                  key={category}
                                  className={
                                    cashCategory === category ? "selected" : ""
                                  }
                                  aria-pressed={cashCategory === category}
                                  onClick={() => setCashCategory(category)}
                                >
                                  {category}
                                </button>
                              ))}
                            </div>
                          )}
                          <button
                            className="quiet"
                            type="button"
                            onClick={() => {
                              setQuery("");
                              setFilter("all");
                              setCashCategory("All categories");
                              setFrom("");
                              setTo(calendarDay);
                            }}
                          >
                            Reset filters
                          </button>
                        </div>
                      </details>
                      {assetPage && (
                        <section
                          className="panel holdings-panel"
                          id="holding-list"
                        >
                          <div className="section-heading holdings-heading">
                            <h2>Your holdings</h2>
                            <label className="holdings-sort">
                              Sort by
                              <SelectField
                                label="Sort holdings"
                                value={holdingSort}
                                options={[...holdingSortOptions]}
                                onValueChange={(value) =>
                                  setHoldingSorts((current) => ({
                                    ...current,
                                    [page]: value as HoldingSort,
                                  }))
                                }
                              />
                            </label>
                          </div>
                          {visibleHoldings.length ? (
                            <div className="table-wrap">
                              <table className="holdings-table">
                                <thead>
                                  <tr>
                                    <th>Asset</th>
                                    <th>
                                      {page === "gold" ? "Grams" : "Quantity"}
                                    </th>
                                    <th>Average cost</th>
                                    <th>Market price</th>
                                    <th>Value</th>
                                    <th>Daily movement</th>
                                    <th>Gain / loss</th>
                                    <th />
                                  </tr>
                                </thead>
                                <tbody>
                                  {visibleHoldings.map((h) => (
                                    <tr key={h.symbol + h.currency}>
                                      <td>
                                        <div className="holding-name">
                                          {h.image && (
                                            <img
                                              src={h.image}
                                              alt={h.name}
                                              width="40"
                                              height="56"
                                              loading="lazy"
                                            />
                                          )}
                                          <span>
                                            <strong>
                                              {h.quote?.metadata
                                                ?.reference_price
                                                ? h.name
                                                : h.symbol}
                                            </strong>
                                            <small>
                                              {h.quote?.metadata
                                                ?.reference_price
                                                ? h.quote.metadata.set
                                                : h.asset === "gold"
                                                  ? "Gold"
                                                  : h.name}
                                            </small>
                                            {h.asset === "pokemon" &&
                                              h.quote?.metadata && (
                                                <small>
                                                  {h.quote.metadata.condition} ·{" "}
                                                  {h.quote.metadata.variant} ·{" "}
                                                  {h.quote.metadata.rarity}
                                                </small>
                                              )}
                                            <small>
                                              {h.quote
                                                ? `${h.quote.metadata?.reference_price ? "Reference checked" : "Updated"} ${new Date(h.quote.updated_at).toLocaleString()}`
                                                : "No market price"}
                                              {h.quote &&
                                              Date.now() -
                                                Date.parse(h.quote.updated_at) >
                                                86400000
                                                ? " · Stale"
                                                : ""}
                                            </small>
                                            {h.quote?.metadata
                                              ?.reference_price && (
                                              <small>
                                                Fixed reference · daily movement
                                                unavailable{" "}
                                                <a
                                                  href={
                                                    h.quote.metadata.source_url
                                                  }
                                                  target="_blank"
                                                  rel="noopener noreferrer"
                                                >
                                                  Price source
                                                </a>
                                              </small>
                                            )}
                                          </span>
                                        </div>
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
                                        {fmtValue(
                                          h.asset === "gold"
                                            ? goldPricePerGram(h.average)
                                            : h.average,
                                          h.currency,
                                        )}
                                        {h.asset === "gold" && (
                                          <small>per gram</small>
                                        )}
                                      </td>
                                      <td>
                                        {h.quote
                                          ? fmtValue(
                                              h.asset === "gold"
                                                ? goldPricePerGram(
                                                    h.quote.price,
                                                  )
                                                : h.quote.price,
                                              h.quote.currency,
                                            )
                                          : "—"}
                                      </td>
                                      <td>
                                        {h.quote
                                          ? fmtBase(
                                              h.quantity * h.quote.price,
                                              h.quote.currency,
                                            )
                                          : "—"}
                                      </td>
                                      <td>
                                        <button
                                          className="quiet"
                                          onClick={() =>
                                            setDailyValue(!dailyValue)
                                          }
                                        >
                                          {h.quote?.change != null ? (
                                            <span
                                              className={
                                                h.quote.change >= 0
                                                  ? "gain"
                                                  : "loss"
                                              }
                                            >
                                              {dailyValue
                                                ? fmtBase(
                                                    h.quote.change * h.quantity,
                                                    h.quote.currency,
                                                  )
                                                : `${((h.quote.change / (h.quote.price - h.quote.change)) * 100).toFixed(2)}%`}
                                              <small>
                                                {dailyValue
                                                  ? `${((h.quote.change / (h.quote.price - h.quote.change)) * 100).toFixed(2)}%`
                                                  : fmtBase(
                                                      h.quote.change *
                                                        h.quantity,
                                                      h.quote.currency,
                                                    )}
                                              </small>
                                            </span>
                                          ) : (
                                            "Unavailable"
                                          )}
                                          {h.asset === "pokemon" &&
                                            h.quote?.metadata?.daily_basis && (
                                              <small>
                                                {h.quote.metadata.daily_basis}
                                              </small>
                                            )}
                                        </button>
                                      </td>
                                      <td>
                                        {safeGain(
                                          [h],
                                          rates,
                                          prefs.base_currency,
                                          fmt,
                                        )}
                                      </td>
                                      <td>
                                        <button
                                          onClick={() => {
                                            setSale(h);
                                            setEdit(null);
                                            setModal("entry");
                                          }}
                                        >
                                          Sell
                                        </button>
                                        {h.asset === "pokemon" &&
                                          !h.quote?.metadata
                                            ?.reference_price && (
                                            <button
                                              onClick={() => setPokemonLink(h)}
                                            >
                                              Link card
                                            </button>
                                          )}
                                        <button
                                          className="icon"
                                          aria-label={`Delete ${h.symbol} holding and trade history`}
                                          onClick={() =>
                                            setConfirm({
                                              title: `Permanently delete ${h.symbol} and all its trade history?`,
                                              run: () => deleteHolding(h),
                                            })
                                          }
                                        >
                                          <Trash2 size={16} />
                                        </button>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ) : (
                            <Empty
                              title={`Add your first ${page === "stocks" ? "stock" : page === "gold" ? "gold purchase" : "Pokémon card"}`}
                              body="Keep your holdings, purchase costs and market values together."
                              action={
                                <button
                                  className="primary"
                                  onClick={() => emptyEntry()}
                                >
                                  Add{" "}
                                  {page === "gold"
                                    ? "purchase"
                                    : page === "stocks"
                                      ? "stock"
                                      : "card"}
                                </button>
                              }
                            />
                          )}
                        </section>
                      )}
                      <section className="panel">
                        <div className="section-heading">
                          <h2>
                            {page === "cash"
                              ? "Transactions"
                              : "Buy & sell history"}
                          </h2>
                          <span className="muted">{shown.length} entries</span>
                        </div>
                        {page === "cash" ? (
                          <CashTransactions
                            key={`${currentMonth}:${query}:${filter}:${cashCategory}:${from}:${to}`}
                            entries={shown}
                            currency={prefs.base_currency}
                            rates={rates}
                            edit={(entry) => {
                              setEdit(entry);
                              setSale(null);
                              setModal("entry");
                            }}
                            remove={(entry) =>
                              setConfirm({
                                title: "Permanently delete this entry?",
                                run: () => remove("entries", entry.id),
                              })
                            }
                          />
                        ) : shown.length ? (
                          <div className="table-wrap">
                            <table>
                              <thead>
                                <tr>
                                  <th>Date</th>
                                  <th>
                                    {page === "cash" ? "Description" : "Asset"}
                                  </th>
                                  <th>Type</th>
                                  <th>
                                    {page === "cash" ? "Category" : "Quantity"}
                                  </th>
                                  <th>Amount</th>
                                  <th>Actions</th>
                                </tr>
                              </thead>
                              <tbody>
                                {shown.map((e) => (
                                  <tr key={e.id}>
                                    <td>
                                      {new Date(
                                        e.date + "T12:00:00",
                                      ).toLocaleDateString()}
                                    </td>
                                    <td>
                                      {e.description || e.name || e.category}
                                    </td>
                                    <td>
                                      <span
                                        className={`pill ${e.kind === "income" || e.kind === "sell" ? "gain" : "muted"}`}
                                      >
                                        {e.kind}
                                      </span>
                                    </td>
                                    <td>
                                      {page === "cash"
                                        ? e.category
                                        : e.asset === "gold"
                                          ? `${goldGrams(e.quantity).toLocaleString(undefined, { maximumFractionDigits: 8 })} g`
                                          : e.quantity}
                                    </td>
                                    <td>
                                      <BaseAmount
                                        value={e.price * e.quantity}
                                        from={e.currency}
                                        base={prefs.base_currency}
                                        rates={rates}
                                      />
                                    </td>
                                    <td>
                                      <div className="actions">
                                        <button
                                          className="icon"
                                          aria-label="Edit entry"
                                          onClick={() => {
                                            setEdit(e);
                                            setSale(null);
                                            setModal("entry");
                                          }}
                                        >
                                          <Pencil size={16} />
                                        </button>
                                        <button
                                          className="icon"
                                          aria-label="Delete entry"
                                          onClick={() =>
                                            setConfirm({
                                              title:
                                                "Permanently delete this entry?",
                                              run: () =>
                                                remove("entries", e.id),
                                            })
                                          }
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
                        ) : (
                          <Empty
                            title="No activity yet"
                            body="Add an entry, import a CSV, or adjust your filters."
                          />
                        )}
                      </section>
                    </div>
                    <FinancialMetrics {...financialHeroProps} />
                  </div>
                  {page === "cash" && (
                    <AutoImportInbox
                      key={uid}
                      uid={uid!}
                      categories={categories}
                      onSaved={load}
                    />
                  )}
                  {page === "cash" && (
                    <div className="chart-grid">
                      <section className="panel">
                        <div className="section-heading">
                          <h2>Monthly recurring</h2>
                          <button onClick={() => setModal("recurring")}>
                            <Plus size={16} />
                            Add recurring
                          </button>
                        </div>
                        {recurring.length ? (
                          recurring.map((r) => (
                            <div className="activity" key={r.id}>
                              <div>
                                <strong>{r.description || r.category}</strong>
                                <small>
                                  Next: {r.next_date} · {r.kind}
                                </small>
                              </div>
                              <b>
                                <BaseAmount
                                  value={r.amount}
                                  from={r.currency}
                                  base={prefs.base_currency}
                                  rates={rates}
                                />
                              </b>
                              <button
                                aria-label="Delete recurring transaction"
                                className="icon"
                                onClick={() =>
                                  setConfirm({
                                    title: "Stop this recurring transaction?",
                                    run: () => remove("recurring", r.id),
                                  })
                                }
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          ))
                        ) : (
                          <Empty
                            title="Make regular payments easier"
                            body="Add monthly income or expenses. Each due entry is recorded once."
                          />
                        )}
                      </section>
                    </div>
                  )}
                  {page === "cash" && (
                    <PreviousCashMonths
                      entries={entries}
                      asOf={calendarDay}
                      currency={prefs.base_currency}
                      rates={rates}
                      edit={(entry) => {
                        setEdit(entry);
                        setSale(null);
                        setModal("entry");
                      }}
                      remove={(entry) =>
                        setConfirm({
                          title: "Permanently delete this entry?",
                          run: () => remove("entries", entry.id),
                        })
                      }
                    />
                  )}
                  {assetPage && (
                    <RealizedHistory
                      holdings={hs}
                      asset={page}
                      from={from}
                      to={to}
                      query={query}
                      currency={prefs.base_currency}
                      rates={rates}
                    />
                  )}
                  <section className="import-section" aria-label="CSV import">
                    <div>
                      <h2>Bring your records together</h2>
                      <p>
                        Import a CSV, map its columns and review your entries
                        before saving.
                      </p>
                    </div>
                    <button onClick={() => setModal("import")}>
                      <Upload size={16} />
                      Import CSV
                    </button>
                  </section>
                  {imports.length > 0 && (
                    <section className="panel">
                      <h2>Import history</h2>
                      {imports.map((i) => (
                        <div className="activity" key={i.id}>
                          <span>{i.name}</span>
                          <button
                            onClick={() =>
                              setConfirm({
                                title: `Delete all entries from ${i.name}?`,
                                run: () => remove("imports", i.id),
                              })
                            }
                          >
                            Delete imported entries
                          </button>
                        </div>
                      ))}
                    </section>
                  )}
                </>
              )}
              {page === "notifications" && (
                <NotificationCenter
                  notifications={notifications}
                  busy={busy}
                  read={async (n) => {
                    await run(async () => {
                      const { error } = await db
                        .from("notifications")
                        .update({ read_at: new Date().toISOString() })
                        .eq("id", n.id);
                      if (error) throw error;
                      await load();
                    });
                  }}
                  readAll={markAllNotificationsRead}
                />
              )}
              {page === "reports" && (
                <Reports
                  entries={entries}
                  quotes={quotes}
                  rates={rates}
                  snapshots={snapshots}
                  dailyCloses={dailyCloses}
                  budgets={budgets}
                  currency={prefs.base_currency}
                />
              )}
              {page === "settings" && (
                <>
                  <section className="hero-card panel compact-hero settings-hero">
                    <div className="profile-hero-copy">
                      <span className="profile-hero-avatar">
                        <Avatar size={32} />
                      </span>
                      <div>
                        <span className="hero-eyebrow">Personal workspace</span>
                        <h2>
                          {session.user.email?.split("@")[0] ||
                            "Your workspace"}
                        </h2>
                        <span className="glass-pill">
                          {prefs.base_currency} · Primary currency
                        </span>
                      </div>
                    </div>
                    <button disabled={busy} onClick={saveWorkspacePreferences}>
                      Save preferences
                    </button>
                  </section>
                  <div className="settings-grid settings-workspace">
                    <nav
                      className="panel settings-categories"
                      aria-label="Settings categories"
                    >
                      {[
                        "Profile",
                        "Workspace & currency",
                        "Accounts",
                        "Notifications",
                        "Appearance",
                        "Security",
                      ].map((tab) => (
                        <button
                          key={tab}
                          className={settingsTab === tab ? "selected" : ""}
                          aria-pressed={settingsTab === tab}
                          onClick={() => setSettingsTab(tab)}
                        >
                          {tab}
                        </button>
                      ))}
                      <small>
                        Preferences save as you change them. Save keys and
                        account forms separately.
                      </small>
                    </nav>
                    <div className="settings-content">
                      <div className="mobile-page-actions">
                        <button
                          className="primary"
                          disabled={busy}
                          onClick={saveWorkspacePreferences}
                        >
                          Save preferences
                        </button>
                      </div>
                      <section
                        className="panel"
                        hidden={
                          ![
                            "Profile",
                            "Workspace & currency",
                            "Appearance",
                          ].includes(settingsTab)
                        }
                      >
                        <h2>{settingsTab}</h2>
                        <p className="muted">{session.user.email}</p>
                        <div hidden={settingsTab !== "Profile"}>
                          <h3>Choose an avatar</h3>
                          <AvatarPicker
                            value={prefs.avatar}
                            change={(v) => run(() => savePrefs({ avatar: v }))}
                          />
                        </div>
                        <div hidden={settingsTab !== "Appearance"}>
                          <div className="setting-row">
                            <div>
                              <strong>Theme</strong>
                              <p>Saved across your devices</p>
                            </div>
                            <button onClick={theme}>
                              {prefs.theme === "light" ? (
                                <Sun size={17} />
                              ) : (
                                <Moon size={17} />
                              )}{" "}
                              {prefs.theme}
                            </button>
                          </div>
                        </div>
                        <div hidden={settingsTab !== "Workspace & currency"}>
                          <label>
                            Base currency
                            <SelectField
                              label="Base currency"
                              value={prefs.base_currency}
                              onValueChange={(value) =>
                                run(() => savePrefs({ base_currency: value }))
                              }
                              options={currencyChoices(currencies)}
                            />
                          </label>
                          <p className="muted">
                            Rates{" "}
                            {fxDate
                              ? `updated ${new Date(fxDate).toLocaleString()}`
                              : "not loaded"}
                            . Powered by ExchangeRate-API.
                          </p>
                          <button
                            disabled={busy}
                            onClick={() =>
                              run(async () => {
                                await api("market", { action: "fx" });
                                await load();
                              })
                            }
                          >
                            <RefreshCw size={16} />
                            Refresh exchange rates
                          </button>
                        </div>
                      </section>
                      <div hidden={settingsTab !== "Accounts"}>
                        <AutoImportSettings key={uid} uid={uid!} />
                      </div>
                      <section
                        className="panel"
                        hidden={settingsTab !== "Notifications"}
                      >
                        <h2>Notifications</h2>
                        <p>
                          Budget reminders, market refresh updates and account
                          activity are available in your workspace inbox.
                        </p>
                        <button onClick={() => nav("notifications")}>
                          Open notifications <Bell size={16} />
                        </button>
                      </section>
                      <section
                        className="panel"
                        hidden={settingsTab !== "Accounts"}
                      >
                        <h2>Connected market data</h2>
                        <KeyField provider="stocks" label="Alpha Vantage" />
                        <KeyField provider="pkmnprices" label="PkmnPrices" />
                        <p className="muted">
                          TCGPlayer USD prices with PkmnPrices. The free API
                          plan includes 500 daily credits. Historical market
                          data depends on your plan. Get a key at
                          pkmnprices.com/dashboard.
                        </p>
                        <div className="setting-row">
                          <div>
                            <strong>Gold API</strong>
                            <p>
                              Free live XAU prices in USD per troy ounce. No API
                              key required.
                            </p>
                          </div>
                          <span className="pill gain">Keyless</span>
                        </div>
                      </section>
                      <section
                        className="panel"
                        hidden={settingsTab !== "Appearance"}
                      >
                        <h2>Dashboard layout</h2>
                        <p className="muted">
                          Drag cards on Overview or reorder them here.
                        </p>
                        {prefs.layout.map((a, i) => (
                          <div className="setting-row" key={a}>
                            <label className="check">
                              <input
                                type="checkbox"
                                checked={!prefs.hidden.includes(a)}
                                onChange={() =>
                                  run(() =>
                                    savePrefs({
                                      hidden: prefs.hidden.includes(a)
                                        ? prefs.hidden.filter((v) => v !== a)
                                        : [...prefs.hidden, a],
                                    }),
                                  )
                                }
                              />
                              {widgetLabels[a] || a}
                            </label>
                            <div className="actions">
                              <button
                                className="icon"
                                aria-label={`Move ${widgetLabels[a] || a} up`}
                                disabled={i === 0}
                                onClick={() =>
                                  run(async () => {
                                    const layout = [...prefs.layout];
                                    [layout[i - 1], layout[i]] = [
                                      layout[i],
                                      layout[i - 1],
                                    ];
                                    await savePrefs({ layout });
                                  })
                                }
                              >
                                <ChevronUp size={16} />
                              </button>
                              <button
                                className="icon"
                                aria-label={`Move ${widgetLabels[a] || a} down`}
                                disabled={i === prefs.layout.length - 1}
                                onClick={() =>
                                  run(async () => {
                                    const layout = [...prefs.layout];
                                    [layout[i + 1], layout[i]] = [
                                      layout[i],
                                      layout[i + 1],
                                    ];
                                    await savePrefs({ layout });
                                  })
                                }
                              >
                                <ChevronDown size={16} />
                              </button>
                            </div>
                          </div>
                        ))}
                        <button
                          onClick={() =>
                            run(() =>
                              savePrefs({
                                layout: initialPrefs.layout,
                                hidden: [],
                              }),
                            )
                          }
                        >
                          Restore layout
                        </button>
                      </section>
                      <section
                        className="panel"
                        hidden={settingsTab !== "Security"}
                      >
                        <h2>Account security</h2>
                        <PasswordForm />
                        <button
                          onClick={() =>
                            run(async () => {
                              const { error } = await db.auth.signOut({
                                scope: "local",
                              });
                              if (error) throw error;
                            })
                          }
                        >
                          <LogOut size={16} />
                          Log out this device
                        </button>
                        <div className="danger-zone">
                          <h3>Delete account</h3>
                          <p>
                            Permanently delete your account, all finance data
                            and saved API keys.
                          </p>
                          <button
                            className="danger"
                            onClick={() => setModal("account")}
                          >
                            Delete account
                          </button>
                        </div>
                      </section>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </MotionMain>
        <footer className="workspace-footer">
          <span>Folio · A clearer view of your finances</span>
          <span>{prefs.base_currency} base currency</span>
        </footer>
      </div>
      <nav className="mobile-nav" aria-label="Main navigation">
        {pages
          .filter(([id]) => ["dashboard", "cash", "stocks"].includes(id))
          .map(([id, label, Icon]) => (
            <a
              href={`#${id}`}
              key={id}
              onClick={() => nav(id)}
              className={page === id ? "active" : ""}
              aria-current={page === id ? "page" : undefined}
            >
              <span className="dock-icon">
                <Icon size={21} />
              </span>
              <span>{label}</span>
            </a>
          ))}
        <a
          href={page === "pokemon" ? "#pokemon" : "#gold"}
          onClick={() => nav(page === "pokemon" ? "pokemon" : "gold")}
          className={["gold", "pokemon"].includes(page) ? "active" : ""}
          aria-current={["gold", "pokemon"].includes(page) ? "page" : undefined}
        >
          <span className="dock-icon">
            {page === "pokemon" ? <Layers size={21} /> : <Gem size={21} />}
          </span>
          <span>{page === "pokemon" ? "Pokémon" : "Gold"}</span>
        </a>
        <button
          className={
            moreOpen || ["notifications", "reports", "settings"].includes(page)
              ? "active"
              : ""
          }
          aria-label="More pages"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen(!moreOpen)}
        >
          <span className="dock-icon">
            <MoreHorizontal size={22} />
          </span>
          <span>More</span>
        </button>
      </nav>
      {moreOpen && (
        <Modal title="Your workspace" close={() => setMoreOpen(false)}>
          <nav className="more-pages-nav" aria-label="More workspace pages">
            {pages
              .filter(([id]) =>
                [
                  "gold",
                  "pokemon",
                  "notifications",
                  "reports",
                  "settings",
                ].includes(id),
              )
              .map(([id, label, Icon]) => (
                <a
                  key={id}
                  href={`#${id}`}
                  onClick={() => nav(id)}
                  className={page === id ? "active" : ""}
                >
                  <Icon size={20} />
                  <span>{label}</span>
                  <ArrowUpRight size={15} />
                </a>
              ))}
          </nav>
        </Modal>
      )}
      {modal === "entry" && (
        <EntryForm
          initialKind={newKind}
          asset={page === "dashboard" ? "cash" : page}
          edit={edit}
          sale={sale}
          categories={categories}
          rates={rates}
          currency={prefs.base_currency}
          uid={uid!}
          close={() => setModal("")}
          saved={async () => {
            await db.rpc("maintain_account");
            await load();
          }}
        />
      )}
      {modal === "import" && (
        <CsvImport
          entries={entries}
          rates={rates}
          asset={page}
          currency={prefs.base_currency}
          close={() => setModal("")}
          saved={async () => {
            await load();
          }}
        />
      )}
      {["budget", "recurring"].includes(modal) && (
        <SimpleForm
          type={modal}
          budget={monthlyBudget(budgets, prefs.base_currency, rates)}
          uid={uid!}
          currency={prefs.base_currency}
          categories={categories}
          close={() => setModal("")}
          saved={async () => {
            await load();
          }}
        />
      )}
      {modal === "account" && (
        <DeleteAccount
          email={session.user.email || ""}
          close={() => setModal("")}
        />
      )}
      {pokemonLink && (
        <PokemonLink
          holding={pokemonLink}
          close={() => setPokemonLink(null)}
          saved={load}
        />
      )}
      {confirm && (
        <Modal title={confirm.title} close={() => setConfirm(null)}>
          <p>This is permanent and cannot be undone.</p>
          {error && (
            <p role="alert" className="loss">
              {error}
            </p>
          )}
          <div className="actions">
            <button onClick={() => setConfirm(null)}>Cancel</button>
            <button
              disabled={busy}
              className="danger"
              onClick={() => run(confirm.run)}
            >
              {busy ? "Deleting…" : "Permanently delete"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
