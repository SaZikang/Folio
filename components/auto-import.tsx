"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Copy, RefreshCw, Smartphone } from "lucide-react";
import { db } from "@/lib/supabase";
import { today } from "@/lib/finance";
import { currencies } from "@/lib/config";
import { SelectField, currencyChoices } from "./form-controls";
import { importCategories } from "@/lib/import-categories";
import { AutoImportRules } from "./auto-import-rules";

type Connection = {
  id: string;
  source: "tng" | "ryt";
  name: string;
  key_hint: string;
  auto_save: boolean;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
  last_used_at: string | null;
};
type ImportEvent = {
  id: string;
  source: "tng" | "ryt";
  reference: string | null;
  notification_text: string;
  occurred_on: string;
  received_at: string;
  amount: number | null;
  currency: string | null;
  merchant: string;
  kind: "income" | "expense";
  category: string;
  status: "review" | "saved" | "rejected";
  reason: string;
  entry_id: string | null;
  requires_confirmation: boolean;
  created_at: string;
};
const sourceNames = { tng: "Touch ’n Go eWallet", ryt: "RYT Bank" };
const connectionColumns =
  "id,source,name,key_hint,auto_save,created_at,expires_at,revoked_at,last_used_at";
const eventColumns =
  "id,source,reference,notification_text,occurred_on,received_at,amount,currency,merchant,kind,category,status,reason,entry_id,created_at,requires_confirmation";

function useImportData(uid: string) {
  const [connections, setConnections] = useState<Connection[]>([]);
  const [events, setEvents] = useState<ImportEvent[]>([]);
  const [ownName, setOwnName] = useState("");
  const [confirmEach, setConfirmEach] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const version = useRef(0);
  const load = useCallback(async () => {
    const request = ++version.current;
    const [a, b, pending, preferences] = await Promise.all([
      db
        .from("auto_import_connections")
        .select(connectionColumns)
        .eq("user_id", uid)
        .order("created_at", { ascending: false }),
      db
        .from("auto_import_events")
        .select(eventColumns)
        .eq("user_id", uid)
        .neq("status", "review")
        .order("created_at", { ascending: false })
        .limit(30),
      db
        .from("auto_import_events")
        .select(eventColumns)
        .eq("user_id", uid)
        .eq("status", "review")
        .order("created_at", { ascending: true })
        .limit(1000),
      db
        .from("preferences")
        .select("auto_import_own_name,auto_import_confirm_each")
        .eq("user_id", uid)
        .single(),
    ]);
    if (request !== version.current) return;
    if (a.error || b.error || pending.error || preferences.error)
      setError("Automatic imports could not be loaded. Retry shortly.");
    else {
      setConnections(a.data as Connection[]);
      setEvents([...pending.data, ...b.data] as ImportEvent[]);
      setOwnName(preferences.data.auto_import_own_name);
      setConfirmEach(preferences.data.auto_import_confirm_each);
      setError("");
    }
    setLoading(false);
  }, [uid]);
  useEffect(() => {
    void load();
    const channel = db
      .channel(`auto-import:${uid}:${Math.random()}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "auto_import_connections",
          filter: `user_id=eq.${uid}`,
        },
        () => void load(),
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "auto_import_events",
          filter: `user_id=eq.${uid}`,
        },
        () => void load(),
      )
      .subscribe();
    const focus = () => void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 30000);
    window.addEventListener("focus", focus);
    return () => {
      version.current++;
      clearInterval(timer);
      window.removeEventListener("focus", focus);
      void db.removeChannel(channel);
    };
  }, [uid, load]);
  return { connections, events, ownName, confirmEach, error, loading, load };
}

export function AutoImportSettings({ uid }: { uid: string }) {
  const {
    connections,
    ownName,
    confirmEach,
    error: loadError,
    loading,
    load,
  } = useImportData(uid);
  const [source, setSource] = useState<"tng" | "ryt">("tng");
  const [automatic, setAutomatic] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [secret, setSecret] = useState<{
    token: string;
    source: "tng" | "ryt";
  } | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [endpoint, setEndpoint] = useState("");
  useEffect(() => setEndpoint(`${window.location.origin}/api/auto-import`), []);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function copy(value: string, message: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(message);
    } catch {
      setError("Copy is unavailable. Select the field and copy it manually.");
    }
  }
  const example = JSON.stringify(
    {
      source: secret?.source || source,
      title: "Insert the notification Title variable",
      text: "Insert the notification Body property",
      dry_run: true,
    },
    null,
    2,
  );
  return (
    <>
      <section className="panel auto-import-panel">
        <div className="section-heading">
          <h2>
            <Smartphone size={18} /> Automatic cash imports
          </h2>
          <button
            className="icon"
            aria-label="Refresh import connections"
            onClick={() => void load()}
            disabled={busy}
          >
            <RefreshCw size={16} />
          </button>
        </div>
        <p className="muted">
          Connect your iPhone Shortcut to Folio. Only the selected app’s payment
          text is processed; your Home Screen app does not read notifications
          itself.
        </p>
        <label className="check">
          <input
            type="checkbox"
            checked={confirmEach}
            disabled={busy || loading}
            onChange={(event) => {
              const enabled = event.target.checked;
              void run(async () => {
                const { error } = await db
                  .from("preferences")
                  .update({ auto_import_confirm_each: enabled })
                  .eq("user_id", uid)
                  .select("user_id")
                  .single();
                if (error) throw error;
              });
            }}
          />
          Ask before each payment counts in Cash Flow
        </label>
        <p className="muted">
          When enabled, payments wait outside your totals until you choose Yes
          and a category. No dismisses the payment. Use the Shortcut
          confirmation steps below to show the prompt on your iPhone. Unanswered
          payments stay in Cash Flow → Automatic imports.
        </p>
        <form
          key={ownName}
          onSubmit={(event) => {
            event.preventDefault();
            const name = String(
              new FormData(event.currentTarget).get("own_name"),
            )
              .trim()
              .replace(/\s+/g, " ");
            void run(async () => {
              const { data, error } = await db
                .from("preferences")
                .update({ auto_import_own_name: name })
                .eq("user_id", uid)
                .select("auto_import_own_name")
                .single();
              if (error || !data)
                throw error || new Error("Name could not be saved.");
              setNotice("Your own transfer recipient name was saved.");
            });
          }}
        >
          <label>
            Your own transfer recipient name
            <input
              name="own_name"
              defaultValue={ownName}
              maxLength={120}
              disabled={busy || loading}
              placeholder="Your full name as shown by your bank"
            />
          </label>
          <p className="muted">
            Completed outgoing transfers to other recipients count as spending.
            Transfers to this exact name are ignored, allowing for differences
            in capitalisation and spacing. Missing or masked recipients wait for
            review. Until you save your own name, all outgoing transfers wait
            for review.
          </p>
          <button disabled={busy || loading}>Save own name</button>
        </form>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void run(async () => {
              const { data, error } = await db.rpc(
                "create_auto_import_connection",
                {
                  import_source: source,
                  connection_name: String(form.get("name")),
                  automatic,
                },
              );
              if (error) throw error;
              setSecret({ token: data.token, source: data.source });
              setShowKey(false);
            });
          }}
        >
          <label>
            Payment app
            <SelectField
              label="Payment app"
              value={source}
              onValueChange={(value) => setSource(value as "tng" | "ryt")}
              options={[
                { value: "tng", label: sourceNames.tng },
                { value: "ryt", label: sourceNames.ryt },
              ]}
            />
          </label>
          <label>
            Connection name
            <input
              name="name"
              defaultValue="My iPhone"
              maxLength={80}
              required
              disabled={busy}
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={automatic}
              onChange={(event) => setAutomatic(event.target.checked)}
              disabled={busy}
            />{" "}
            {confirmEach
              ? "Send clear payments for your confirmation"
              : "Save clearly completed payments automatically"}
          </label>
          <p className="muted">
            Unclear payments and incoming money wait for review. Transfers to
            your own name, other notifications and top-ups are ignored.
          </p>
          <button className="primary" disabled={busy}>
            {busy ? "Working…" : "Create import connection"}
          </button>
        </form>
        {secret && (
          <div className="import-connection import-new-key">
            <h3>Your {sourceNames[secret.source]} import key</h3>
            <p>
              Copy this key into your Shortcut now. Folio cannot show it again
              after you leave this page.
            </p>
            <label>
              Import key
              <input
                aria-label="Import key"
                readOnly
                type={showKey ? "text" : "password"}
                value={secret.token}
                autoComplete="off"
              />
            </label>
            <div className="actions">
              <button onClick={() => setShowKey(!showKey)}>
                {showKey ? "Hide key" : "Show key"}
              </button>
              <button
                onClick={() =>
                  void copy(
                    `Bearer ${secret.token}`,
                    "Authorization value copied.",
                  )
                }
              >
                <Copy size={15} /> Copy Authorization value
              </button>
            </div>
            <button
              className="quiet"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const response = await fetch(endpoint, {
                    method: "POST",
                    headers: {
                      "Content-Type": "application/json",
                      Authorization: `Bearer ${secret.token}`,
                    },
                    body: JSON.stringify({
                      source: secret.source,
                      text: "You have paid RM12.50 to ABC Cafe. Ref FOLIOPREVIEW001",
                      dry_run: true,
                    }),
                  });
                  const result = await response.json();
                  if (!response.ok)
                    throw new Error(result.error || "Receiver test failed.");
                  setNotice(
                    result.status === "dry_run"
                      ? `Receiver connected. Preview: ${result.preview.currency} ${result.preview.amount} at ${result.preview.merchant}. No transaction was saved.`
                      : "Receiver responded. No sample payment was submitted for saving.",
                  );
                })
              }
            >
              Test connection without saving
            </button>
          </div>
        )}
        <details className="import-setup">
          <summary>
            <strong>iPhone Shortcut setup</strong>
          </summary>
          <ol>
            <li>
              In Shortcuts, use a Notification automation for the payment app
              matching your connection.
            </li>
            <li>
              Add a Get Contents of URL action, choose POST and use the
              receiving URL below.
            </li>
            <li>
              Add headers: Content-Type = application/json and Authorization =
              the copied Bearer value.
            </li>
            <li>
              Use a JSON request body. Insert the triggering notification’s
              Title and Body properties into the title and text fields. Keep
              source as tng or ryt.
            </li>
            <li>
              Start with dry_run set to true. Inspect the response using a
              preview action. When an actual notification parses correctly,
              change dry_run to false to enable saving.
            </li>
          </ol>
          <label>
            Receiving URL
            <input aria-label="Receiving URL" readOnly value={endpoint} />
          </label>
          <button onClick={() => void copy(endpoint, "Receiving URL copied.")}>
            <Copy size={15} /> Copy URL
          </button>
          <pre>{example}</pre>
          <p className="muted">
            The variable instructions above are placeholders, not text to send
            literally. Optional received_at accepts an ISO 8601 timestamp with a
            timezone. Use the original notification timestamp and event_id when
            available, and keep them unchanged when retrying. Otherwise, Folio
            uses the receipt time and flags similar recent payments for review.
          </p>
          <p className="muted">
            Notification automation requires a supported iOS/Shortcuts version.
            TNG and RYT formats still need testing on your phone. Never send
            OTPs, passwords or login alerts.
          </p>
        </details>
        <details className="import-setup">
          <summary>
            <strong>Yes/No pop-up setup in Shortcuts</strong>
          </summary>
          <p>
            Keep your existing Notification trigger, receiving URL, headers and
            notification fields. The phone picker needs these additional
            actions; changing Folio alone cannot add them to your Shortcut.
          </p>
          <ol>
            <li>
              After the first Get Contents of URL, add Set Variable and name it
              ImportResponse.
            </li>
            <li>
              Add Get Dictionary Value: key status from ImportResponse. Add If,
              checking whether that value is confirmation_required. All the
              following actions belong inside this If.
            </li>
            <li>
              Get Dictionary Value: event_id from ImportResponse. Store it in a
              variable named ImportEventID. Get prompt from ImportResponse for
              the question shown next.
            </li>
            <li>
              Add Choose from Menu with the prompt as its question. Keep two
              menu options: Yes and No.
            </li>
            <li>
              Inside Yes: get categories from ImportResponse, then add Choose
              from List using that list. Choose one item; Select Multiple stays
              off. A matching rule's category comes first.
            </li>
            <li>
              Still inside Yes: duplicate your original Get Contents of URL
              action to keep its Authorization header. Change its URL to the
              decision URL below, keep POST and JSON, and replace its request
              body with event_id = ImportEventID, decision = save (Text),
              category = Chosen Item (Text variable).
            </li>
            <li>
              Inside No: use another copy of that POST to the decision URL. Its
              JSON body contains only event_id = ImportEventID and decision =
              skip (Text).
            </li>
            <li>
              For an end-to-end confirmation, the first request needs dry_run =
              false. With dry_run = true, no pending event is created and the If
              branch does not run. You can inspect a test response using Show
              Content temporarily.
            </li>
          </ol>
          <label>
            Decision URL
            <input
              aria-label="Decision URL"
              readOnly
              value={endpoint ? `${endpoint}/decision` : ""}
            />
          </label>
          <p className="muted">
            Use the same Authorization header in both decision requests.
            event_id and category must contain the selected variables, rather
            than their names typed as text. Choose Yes to count a payment, then
            choose Food, Transportation or Entertainment. No creates no expense.
            Cancelling or being unable to answer leaves the payment pending in
            Folio.
          </p>
        </details>
        <h3>Your connections</h3>
        {loading ? (
          <p className="muted">Loading connections…</p>
        ) : !connections.length ? (
          <p className="muted">No import connections yet.</p>
        ) : (
          connections.map((connection) => {
            const active =
              !connection.revoked_at &&
              new Date(connection.expires_at).getTime() > Date.now();
            return (
              <div className="import-connection" key={connection.id}>
                <div className="section-heading">
                  <strong>{connection.name}</strong>
                  <span className="pill">
                    {connection.revoked_at
                      ? "Revoked"
                      : active
                        ? "Active"
                        : "Expired"}
                  </span>
                </div>
                <p>
                  {sourceNames[connection.source]} · Key ending{" "}
                  {connection.key_hint}
                </p>
                <p className="muted">
                  Last received:{" "}
                  {connection.last_used_at
                    ? new Date(connection.last_used_at).toLocaleString()
                    : "Not connected yet"}{" "}
                  · Expires{" "}
                  {new Date(connection.expires_at).toLocaleDateString()}
                </p>
                {active && (
                  <>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={connection.auto_save}
                        disabled={busy}
                        onChange={(event) => {
                          const enabled = event.target.checked;
                          void run(async () => {
                            const { error } = await db.rpc(
                              "configure_auto_import_connection",
                              {
                                connection_id: connection.id,
                                automatic: enabled,
                              },
                            );
                            if (error) throw error;
                          });
                        }}
                      />{" "}
                      {confirmEach
                        ? "Receive clear payments for confirmation"
                        : "Automatic saving for clear payments"}
                    </label>
                    <button
                      className="quiet"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          const { error } = await db.rpc(
                            "revoke_auto_import_connection",
                            { connection_id: connection.id },
                          );
                          if (error) throw error;
                          setSecret(null);
                        })
                      }
                    >
                      Revoke connection
                    </button>
                  </>
                )}
              </div>
            );
          })
        )}
        {(error || loadError) && (
          <p className="loss" role="alert">
            {error || loadError}
          </p>
        )}
        {notice && (
          <p role="status" className="gain">
            {notice}
          </p>
        )}
      </section>
      <AutoImportRules uid={uid} />
    </>
  );
}

export function AutoImportInbox({
  uid,
  categories,
  onSaved,
}: {
  uid: string;
  categories: string[];
  onSaved: () => Promise<void>;
}) {
  const {
    connections,
    events,
    confirmEach,
    loading,
    error: loadError,
    load,
  } = useImportData(uid);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [visibleCount, setVisibleCount] = useState(20);
  const pending = events.filter((event) => event.status === "review");
  const displayed = [
    ...pending,
    ...events.filter((event) => event.status !== "review"),
  ].slice(0, visibleCount);
  async function resolve(
    event: ImportEvent,
    decision: "save" | "reject",
    changes = {},
  ) {
    setBusy(event.id);
    setError("");
    setNotice("");
    try {
      const { data, error } = await db.rpc("resolve_auto_import", {
        import_event_id: event.id,
        decision,
        changes,
      });
      if (error) throw error;
      await db.rpc("maintain_account");
      await load();
      await onSaved();
      setNotice(
        data.status === "saved"
          ? "Transaction saved to Cash Flow."
          : "Import dismissed.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  function save(event: ImportEvent, formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    const form = new FormData(formEvent.currentTarget);
    void resolve(event, "save", {
      amount: Number(form.get("amount")),
      currency: String(form.get("currency")),
      merchant: String(form.get("merchant")),
      category: String(form.get("category")),
      kind: String(form.get("kind")),
      date: String(form.get("date")),
    });
  }
  return (
    <section className="panel auto-import-panel">
      <div className="section-heading">
        <h2>Automatic imports</h2>
        <span className="pill">
          {pending.length}
          {pending.length === 1000 ? "+" : ""} to review
        </span>
      </div>
      <p className="muted">
        {confirmEach
          ? "Payments wait outside your totals. Choose Yes and a category to count a payment, or No to dismiss it."
          : "Clear completed payments appear in your transactions automatically. Review uncertain notifications here."}
      </p>
      {!connections.length && !loading && (
        <a href="#settings">Set up an iPhone import connection in Settings</a>
      )}
      {loading ? (
        <p className="muted">Loading imports…</p>
      ) : !displayed.length ? (
        <p className="muted">No imported notifications yet.</p>
      ) : (
        displayed.map((event) => (
          <details className="import-event" key={event.id}>
            <summary>
              <span>
                <strong>{event.merchant || sourceNames[event.source]}</strong>
                <small>
                  {event.occurred_on} · {sourceNames[event.source]}
                </small>
              </span>
              <span className="import-event-summary">
                <strong>
                  {event.amount !== null && event.currency
                    ? new Intl.NumberFormat(undefined, {
                        style: "currency",
                        currency: event.currency,
                      }).format(event.amount)
                    : "Check amount"}
                </strong>
                <span
                  className={`pill ${event.status === "saved" ? "gain" : ""}`}
                >
                  {event.status === "review"
                    ? event.requires_confirmation
                      ? "Your decision"
                      : "Needs review"
                    : event.status === "saved"
                      ? "Saved"
                      : "Dismissed"}
                </span>
              </span>
            </summary>
            <p>{event.reason}</p>
            {event.reference && (
              <p className="muted">Reference: {event.reference}</p>
            )}
            <blockquote className="import-notification-text">
              {event.notification_text}
            </blockquote>
            {event.status === "review" && (
              <form onSubmit={(formEvent) => save(event, formEvent)}>
                <div className="import-review-fields">
                  <label>
                    Merchant / description
                    <input
                      name="merchant"
                      defaultValue={event.merchant}
                      maxLength={120}
                      required
                    />
                  </label>
                  <label>
                    Amount
                    <input
                      name="amount"
                      type="number"
                      min="0.01"
                      max="999999999999.99"
                      step="0.01"
                      defaultValue={event.amount ?? ""}
                      required
                    />
                  </label>
                  <label>
                    Currency
                    <SelectField
                      name="currency"
                      label="Import currency"
                      defaultValue={event.currency || "MYR"}
                      options={currencyChoices(currencies)}
                    />
                  </label>
                  {event.requires_confirmation ? (
                    <input type="hidden" name="kind" value="expense" />
                  ) : (
                    <label>
                      Type
                      <SelectField
                        name="kind"
                        label="Import type"
                        defaultValue={event.kind}
                        options={[
                          { value: "expense", label: "Expense" },
                          { value: "income", label: "Income" },
                        ]}
                      />
                    </label>
                  )}
                  <label>
                    Category
                    <SelectField
                      name="category"
                      label="Import category"
                      defaultValue={
                        event.requires_confirmation &&
                        !importCategories.includes(
                          event.category as (typeof importCategories)[number],
                        )
                          ? ""
                          : event.category
                      }
                      options={(event.requires_confirmation
                        ? ["", ...importCategories]
                        : [...new Set([...categories, event.category])]
                      ).map((category) => ({
                        value: category,
                        label: category || "Choose a category",
                      }))}
                    />
                  </label>
                  <label>
                    Date
                    <input
                      type="date"
                      name="date"
                      defaultValue={event.occurred_on}
                      max={today()}
                      required
                    />
                  </label>
                </div>
                <div className="actions">
                  <button className="primary" disabled={Boolean(busy)}>
                    {busy === event.id
                      ? "Working…"
                      : event.requires_confirmation
                        ? "Yes — count payment"
                        : "Save transaction"}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => void resolve(event, "reject")}
                  >
                    {event.requires_confirmation
                      ? "No — don't count"
                      : "Dismiss"}
                  </button>
                </div>
              </form>
            )}
          </details>
        ))
      )}
      {events.length > visibleCount && (
        <button onClick={() => setVisibleCount((count) => count + 20)}>
          Show 20 more imports
        </button>
      )}
      {pending.length === 1000 && (
        <p className="muted">
          Showing the oldest 1,000 pending imports. Review these to reveal newer
          ones.
        </p>
      )}
      <p>
        <a href="#settings">Manage import connections</a>
      </p>
      {(error || loadError) && (
        <p className="loss" role="alert">
          {error || loadError}
        </p>
      )}
      {notice && (
        <p className="gain" role="status">
          {notice}
        </p>
      )}
    </section>
  );
}
