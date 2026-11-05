"use client";
import { useState, FormEvent } from "react";
import { ChartNoAxesCombined } from "lucide-react";
import { db } from "@/lib/supabase";
import { colors } from "./primitives";
export default function Auth({ configured }: { configured: boolean }) {
  const [signup, setSignup] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    const f = new FormData(e.currentTarget);
    const credentials = {
      email: String(f.get("email")),
      password: String(f.get("password")),
    };
    const result = signup
      ? await db.auth.signUp({
          ...credentials,
          options: { emailRedirectTo: window.location.origin },
        })
      : await db.auth.signInWithPassword(credentials);
    setBusy(false);
    if (result.error) setMessage(result.error.message);
    else if (signup && !result.data.session)
      setMessage("Check your email to confirm your account, then sign in.");
  }
  return (
    <div className="auth-page">
      <section className="auth-story">
        <a className="brand" href="/">
          <span className="brand-mark">
            <ChartNoAxesCombined size={25} />
          </span>
          folio.
        </a>
        <div>
          <h1>
            Everything you own.
            <br />
            <span>One clear picture.</span>
          </h1>
          <p>
            A considered home for your everyday finances, investments and the
            things you collect.
          </p>
          <div className="asset-strip">
            {Object.keys(colors).map((c) => (
              <span key={c}>
                <i style={{ background: colors[c as keyof typeof colors] }} />
                {c === "pokemon" ? "Pokémon" : c[0].toUpperCase() + c.slice(1)}
              </span>
            ))}
          </div>
        </div>
        <p>Built around your life. Available wherever you are.</p>
      </section>
      <section className="auth-form">
        <div>
          <h2>{signup ? "Make room for clarity" : "Welcome back"}</h2>
          <p>
            {signup
              ? "Create your personal finance workspace."
              : "Your financial picture is waiting for you."}
          </p>
          {!configured && (
            <div className="message">
              Deployment setup is required. Configure the Supabase environment
              variables to enable secure sign-in.
            </div>
          )}
          <form onSubmit={submit}>
            <label>
              Email
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                spellCheck={false}
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                minLength={signup ? 12 : undefined}
                autoComplete={signup ? "new-password" : "current-password"}
                required
              />
            </label>
            {signup && <small>Use at least 12 characters.</small>}
            <p role="status" aria-live="polite">
              {message}
            </p>
            <button className="primary" disabled={busy || !configured}>
              {busy ? "Please wait…" : signup ? "Create account" : "Sign in"}
            </button>
          </form>
          <button
            className="quiet"
            onClick={() => {
              setSignup(!signup);
              setMessage("");
            }}
          >
            {signup
              ? "Already have an account? Sign in"
              : "New to Folio? Create an account"}
          </button>
        </div>
      </section>
    </div>
  );
}
