"use client";
import { TaskFeedback, useSubmissionMotion } from "../motion";
import { useState, useEffect } from "react";
import { Eye, EyeOff } from "lucide-react";
import { db } from "@/lib/supabase";
import { api } from "@/lib/api";
import { currencies, avatars } from "@/lib/config";
import { today } from "@/lib/finance";
import { Modal } from "../primitives";
import {
  SelectField,
  currencyChoices,
  transactionChoices,
} from "../form-controls";
export function AvatarPicker({
  value,
  change,
}: {
  value: string;
  change: (v: string) => void;
}) {
  return (
    <div className="avatar-picker">
      {Object.entries(avatars).map(([k, Icon]) => (
        <button
          key={k}
          aria-label={`${k} avatar`}
          aria-pressed={value === k}
          className={value === k ? "selected" : ""}
          onClick={() => change(k)}
        >
          <Icon size={25} />
        </button>
      ))}
    </div>
  );
}
export function SimpleForm({
  type,
  budget,
  uid,
  currency,
  categories,
  close,
  saved,
}: {
  type: string;
  budget?: { amount: number; currency: string } | null;
  uid: string;
  currency: string;
  categories: string[];
  close: () => void;
  saved: () => Promise<void>;
}) {
  const submission = useSubmissionMotion();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <Modal
      title={
        type === "budget"
          ? "Set monthly budget"
          : "Add monthly recurring transaction"
      }
      close={close}
      dismissible={!busy}
    >
      <div className="submission-stage" data-phase={submission.phase}>
        <div
          className="submission-body"
          aria-hidden={submission.phase !== "idle"}
          inert={submission.phase !== "idle"}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              submission.begin();
              try {
                const f = new FormData(e.currentTarget);
                const row: any = {
                  user_id: uid,
                  category: f.get("category"),
                  amount: Number(f.get("amount")),
                  currency: f.get("currency"),
                };
                if (type === "recurring") {
                  row.kind = f.get("kind");
                  row.description = f.get("description");
                  row.next_date = f.get("date");
                  row.day = Number(String(f.get("date")).slice(8));
                }
                const r =
                  type === "budget"
                    ? await db.rpc("set_monthly_budget", {
                        budget_amount: row.amount,
                        budget_currency: row.currency,
                      })
                    : await db.from("recurring").insert(row);
                if (r.error) throw r.error;
                await db.rpc("maintain_account");
                await saved();
                if (await submission.succeed()) close();
                return;
              } catch (e) {
                submission.reset();
                setError((e as Error).message);
              }
              setBusy(false);
            }}
          >
            {type === "recurring" && (
              <label>
                Category
                <SelectField
                  label="Category"
                  name="category"
                  options={categories.map((c) => ({ value: c, label: c }))}
                />
              </label>
            )}
            <label>
              Amount
              <input
                type="number"
                name="amount"
                defaultValue={
                  type === "budget" && Number.isFinite(budget?.amount)
                    ? budget?.amount
                    : undefined
                }
                min="0.01"
                step="0.01"
                required
              />
            </label>
            <label>
              Currency
              <SelectField
                label="Currency"
                name="currency"
                defaultValue={
                  type === "budget" ? budget?.currency || currency : currency
                }
                options={currencyChoices(currencies)}
              />
            </label>
            {type === "recurring" && (
              <>
                <label>
                  Type
                  <SelectField
                    label="Transaction type"
                    name="kind"
                    options={transactionChoices}
                  />
                </label>
                <label>
                  First occurrence
                  <input
                    type="date"
                    name="date"
                    defaultValue={today()}
                    required
                  />
                </label>
                <label>
                  Description
                  <input name="description" maxLength={250} />
                </label>
                <p className="muted">
                  Repeats monthly on this day, or the last day of shorter
                  months.
                </p>
              </>
            )}
            {error && (
              <p role="alert" className="loss">
                {error}
              </p>
            )}
            <button className="primary" disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </button>
          </form>
        </div>
        <TaskFeedback
          phase={submission.phase}
          loading={
            type === "budget"
              ? "Saving your budget"
              : "Setting up your recurring entry"
          }
          success={type === "budget" ? "Budget saved" : "Recurring entry added"}
        />
      </div>
    </Modal>
  );
}
export function KeyField({
  provider,
  label,
}: {
  provider: string;
  label: string;
}) {
  const [key, setKey] = useState(""),
    [show, setShow] = useState(false),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    api("keys", undefined, "GET")
      .then((d) =>
        setMessage(
          d.keys.some((k: any) => k.provider === provider)
            ? "Connected · key encrypted"
            : "Not connected",
        ),
      )
      .catch((e) => setMessage(e.message));
  }, [provider]);
  return (
    <form
      className="key-field"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMessage("Testing connection…");
        try {
          await api("keys", { provider, key });
          setMessage("Connected · key encrypted");
          setKey("");
          setShow(false);
        } catch (e) {
          setMessage((e as Error).message);
        }
        setBusy(false);
      }}
    >
      <label>
        {label}
        <div className="actions">
          <input
            type={show ? "text" : "password"}
            autoComplete="off"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="Enter your API key"
          />
          <button
            type="button"
            className="icon"
            aria-label={show ? "Hide API key" : "Reveal API key"}
            onClick={async () => {
              if (!key && !show) {
                try {
                  setKey((await api("keys", { provider, reveal: true })).key);
                } catch (e) {
                  setMessage((e as Error).message);
                }
              }
              setShow(!show);
            }}
          >
            {show ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </div>
      </label>
      <div className="setting-row">
        <small role="status">{message}</small>
        <button disabled={busy || !key}>
          {busy ? "Validating…" : "Test & save"}
        </button>
      </div>
    </form>
  );
}
export function PasswordForm() {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        if (f.get("password") !== f.get("confirm")) {
          setMessage("Passwords do not match.");
          return;
        }
        setBusy(true);
        const { error } = await db.auth.updateUser({
          password: String(f.get("password")),
        });
        setMessage(error?.message || "Password changed.");
        if (!error) form.reset();
        setBusy(false);
      }}
    >
      <label>
        New password
        <input
          type="password"
          name="password"
          autoComplete="new-password"
          minLength={12}
          required
        />
      </label>
      <label>
        Confirm new password
        <input
          type="password"
          name="confirm"
          autoComplete="new-password"
          minLength={12}
          required
        />
      </label>
      <p role="status">{message}</p>
      <button disabled={busy}>{busy ? "Updating…" : "Change password"}</button>
    </form>
  );
}
export function DeleteAccount({
  close,
  email,
}: {
  close: () => void;
  email: string;
}) {
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <Modal title="Permanently delete your account" close={close}>
      <p>
        All transactions, investments, preferences and API keys will be deleted.
        There is no undo.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const f = new FormData(e.currentTarget);
          try {
            await api(
              "account",
              {
                confirmation,
                password: f.get("password"),
              },
              "DELETE",
            );
            await db.auth.signOut({ scope: "local" });
          } catch (e) {
            setError((e as Error).message);
          }
          setBusy(false);
        }}
      >
        <input
          type="email"
          name="username"
          value={email}
          autoComplete="username"
          readOnly
          hidden
        />
        <label>
          Type DELETE MY ACCOUNT
          <input
            name="account-deletion-confirmation"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            spellCheck={false}
            data-1p-ignore
            data-lpignore="true"
            autoComplete="off"
            required
            pattern="DELETE MY ACCOUNT"
          />
        </label>
        <label>
          Current password
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        {error && (
          <p className="loss" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button type="button" onClick={close}>
            Keep account
          </button>
          <button
            className="danger"
            disabled={busy || confirmation !== "DELETE MY ACCOUNT"}
          >
            {busy ? "Deleting…" : "Delete everything permanently"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
