import { createHmac, timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";
import {
  admin,
  readAll,
  readyForKeys,
  ApiError,
  failure,
  notifyFailure,
} from "../finance-api/server.ts";
import { POST as market } from "../finance-api/market.ts";
import { holdings } from "../finance-api/finance.ts";
import { closingTimestamp } from "../finance-api/closing-time.ts";

/** No browser session is trusted here. Only the database scheduler holds this
 * dedicated signing secret; it is unrelated to users' encrypted market-provider keys. */
Deno.serve(async (req: Request) => {
  if (req.method !== "POST")
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  let uid = "";
  try {
    const supplied = req.headers.get("x-folio-signature") || "";
    if (!/^[a-f0-9]{64}$/.test(supplied))
      throw new ApiError("Unauthorized.", 401);
    const { data: secret, error: secretError } = await admin
      .from("app_secrets")
      .select("value")
      .eq("name", "daily_close_token")
      .single();
    if (secretError || !secret?.value)
      throw new ApiError("Scheduler authentication unavailable.", 503);
    const body = await req.json();
    if (
      typeof body.user_id !== "string" ||
      !/^[a-f0-9-]{36}$/.test(body.user_id) ||
      typeof body.day !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(body.day) ||
      !Number.isSafeInteger(body.issued_at) ||
      typeof body.check_only !== "boolean"
    )
      throw new ApiError("Invalid closing request.", 400);
    const age = Math.floor(Date.now() / 1000) - body.issued_at;
    if (age < -60 || age > 300)
      throw new ApiError("Scheduled request expired.", 401);
    // Only short-lived signatures scoped to one account/day enter the queue.
    // Changing a claim invalidates it; the reusable secret never leaves DB.
    const claims = `${body.user_id}|${body.day}|${body.issued_at}|${body.check_only}`;
    const expected = createHmac("sha256", Buffer.from(secret.value, "hex"))
      .update(claims)
      .digest();
    if (!timingSafeEqual(Buffer.from(supplied, "hex"), expected))
      throw new ApiError("Unauthorized.", 401);
    if (body.check_only)
      return Response.json({
        ok: true,
        mode: "health",
        timezone: "Asia/Kuala_Lumpur",
        schedule: "23:59",
      });
    const cutoff = closingTimestamp(body.day);
    if (
      !Number.isFinite(cutoff) ||
      cutoff > Date.now() ||
      Date.now() - cutoff > 86400000
    )
      throw new ApiError("Closing day is outside the scheduled window.", 409);
    uid = body.user_id;
    const { data: exists, error: existError } = await admin
      .from("daily_closes")
      .select("id")
      .eq("user_id", uid)
      .eq("day", body.day)
      .maybeSingle();
    if (existError) throw new ApiError("Closing records unavailable.", 503);
    if (exists) return Response.json({ ok: true, already_closed: true });
    const { data: account, error: accountError } =
      await admin.auth.admin.getUserById(uid);
    if (accountError || !account.user)
      throw new ApiError("Account unavailable.", 404);
    await readyForKeys();
    const entries = await readAll(admin, "entries", uid);
    const { data: priorFx, error: priorFxError } = await admin
      .from("fx")
      .select("rates")
      .eq("user_id", uid)
      .maybeSingle();
    if (priorFxError) throw new ApiError("Exchange rates unavailable.", 503);
    const active = holdings(
      entries.filter((e) => e.date <= body.day),
      [],
      priorFx?.rates || { USD: 1 },
    ).filter((h) => h.quantity > 0);
    const errors: string[] = [];
    const fetchPrice = async (payload: Record<string, string>) => {
      const response = await market(
        new Request("https://folio.internal/market", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }),
        uid,
      );
      if (!response.ok) {
        const result = await response.json();
        errors.push(
          `${payload.symbol || "FX"}: ${result.error || "Refresh failed"}`,
        );
      }
    };
    const started = Date.now();
    await fetchPrice({ action: "fx" });
    // Bound wall time so an expensive portfolio still gets a close using its
    // last successful prices instead of losing the entire daily record.
    for (let i = 0; i < active.length; i += 3) {
      if (Date.now() - started > 90000) {
        errors.push(
          `${active.length - i} assets retained their cached prices because the closing refresh reached its time limit.`,
        );
        break;
      }
      await Promise.all(
        active.slice(i, i + 3).map((h) =>
          fetchPrice({
            action: "quote",
            provider: h.asset,
            symbol: h.symbol,
          }),
        ),
      );
    }
    const quotes = await readAll(admin, "quotes", uid);
    const { data: fx, error: fxError } = await admin
      .from("fx")
      .select("rates")
      .eq("user_id", uid)
      .maybeSingle();
    if (fxError)
      throw new ApiError("Closing exchange rates could not be read.", 503);
    const { error } = await admin.from("daily_closes").upsert(
      {
        user_id: uid,
        day: body.day,
        cutoff_at: new Date(cutoff).toISOString(),
        closed_at: new Date().toISOString(),
        quotes: quotes.map(({ user_id: _owner, ...quote }) => quote),
        rates: fx?.rates || {},
        errors,
      },
      { onConflict: "user_id,day", ignoreDuplicates: true },
    );
    if (error)
      throw new ApiError("Daily closing prices could not be saved.", 503);
    if (errors.length)
      await notifyFailure(
        uid,
        "Daily close",
        new Error(
          "Some prices could not refresh. The daily chart uses last-known prices or purchase cost.",
        ),
      );
    return Response.json({
      ok: true,
      day: body.day,
      timezone: "Asia/Kuala_Lumpur",
      fallbacks: errors.length,
    });
  } catch (e) {
    if (uid) await notifyFailure(uid, "Daily close", e);
    return failure(e);
  }
});
