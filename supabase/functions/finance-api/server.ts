import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { Buffer } from "node:buffer";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export class ApiError extends Error {
  constructor(
    message: string,
    public status = 400,
    public code = "request_failed",
  ) {
    super(message);
  }
}
export const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
export async function authorize(req: Request, trustedUserId?: string) {
  // Only in-process scheduled jobs pass this argument after secret authentication.
  // HTTP route handlers never derive it from a request body or header.
  if (trustedUserId) {
    const { data, error } = await admin.auth.admin.getUserById(trustedUserId);
    if (error || !data.user) throw new ApiError("Account unavailable.", 404);
    return { admin, user: data.user };
  }
  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) throw new ApiError("Sign in to continue.", 401, "auth");
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user)
    throw new ApiError("Your session expired. Sign in again.", 401, "auth");
  const { data: allowed, error: limitError } = await admin.rpc(
    "consume_api_limit",
    { target: data.user.id },
  );
  if (limitError)
    throw new ApiError("The finance service is temporarily unavailable.", 503);
  if (!allowed)
    throw new ApiError(
      "Too many requests. Please wait a minute.",
      429,
      "rate_limit",
    );
  return { admin, user: data.user };
}
export async function readAll(
  client: SupabaseClient,
  table: string,
  userId: string,
) {
  const rows: any[] = [];
  const order =
    table === "entries"
      ? "sequence"
      : table === "quotes"
        ? "symbol"
        : "user_id";
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await client
      .from(table)
      .select("*")
      .eq("user_id", userId)
      .order(order)
      .range(offset, offset + 999);
    if (error)
      throw new ApiError("Your finance records could not be loaded.", 503);
    rows.push(...(data || []));
    if (!data || data.length < 1000) return rows;
  }
}
let encryptionSecret = "";
let secretReady: Promise<void> | null = null;
export async function readyForKeys() {
  secretReady ||= Promise.resolve(
    admin
      .from("app_secrets")
      .select("value")
      .eq("name", "api_key_encryption")
      .single(),
  ).then(({ data, error }) => {
    if (error || !data?.value)
      throw new ApiError("API-key encryption is unavailable.", 503);
    encryptionSecret = data.value;
  });
  try {
    await secretReady;
  } catch (e) {
    secretReady = null;
    throw e;
  }
}
function key() {
  if (!/^[a-f0-9]{64}$/i.test(encryptionSecret))
    throw new ApiError("API-key encryption is unavailable.", 503);
  return Buffer.from(encryptionSecret, "hex");
}
export function encrypt(value: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key(), iv);
  return [
    iv.toString("hex"),
    cipher.update(value, "utf8", "hex") + cipher.final("hex"),
    cipher.getAuthTag().toString("hex"),
  ].join(":");
}
export function decrypt(value: string) {
  const [iv, data, tag] = value.split(":");
  const cipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "hex"));
  cipher.setAuthTag(Buffer.from(tag, "hex"));
  return cipher.update(data, "hex", "utf8") + cipher.final("utf8");
}
export async function providerKey(userId: string, provider: string) {
  if (provider === "gold") return "";
  await readyForKeys();
  const { data, error } = await admin
    .from("api_keys")
    .select("encrypted_key")
    .eq("user_id", userId)
    .eq("provider", provider === "pokemon" ? "pkmnprices" : provider)
    .maybeSingle();
  if (error) throw new ApiError("Could not read your API connection.", 503);
  if (!data)
    throw new ApiError(
      "Connect your API key in Settings first.",
      400,
      "key_problem",
    );
  return decrypt(data.encrypted_key);
}
export async function jsonFetch(
  url: string,
  headers: Record<string, string> = {},
) {
  let r: Response;
  try {
    r = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
  } catch {
    throw new ApiError(
      "The market provider did not respond. Your last saved prices are preserved.",
      502,
      "provider_timeout",
    );
  }
  if (!r.ok)
    throw new ApiError(
      r.status === 429
        ? "Provider rate limit reached. Try again later."
        : r.status === 401 || r.status === 403
          ? "The provider rejected this API key. Check it in Settings."
          : `The market provider returned an error (${r.status}). Retry shortly.`,
      r.status === 429 ? 429 : 502,
      r.status === 401 || r.status === 403 ? "key_problem" : "provider_error",
    );
  const d = await r.json();
  if (d.Note || d.Information)
    throw new ApiError(
      "The provider quota is exhausted or this feature needs a different plan. Retry after your quota resets.",
      429,
      "provider_limit",
    );
  if (d["Error Message"] || d.error)
    throw new ApiError(
      "The provider rejected the request. Check the asset identifier and API key.",
      400,
      "provider_error",
    );
  return d;
}
export function failure(error: unknown) {
  const e =
    error instanceof ApiError
      ? error
      : new ApiError(
          error instanceof Error
            ? error.message
            : "Request failed. Retry shortly.",
        );
  return Response.json(
    { error: e.message, code: e.code },
    { status: e.status, headers: { "Cache-Control": "no-store" } },
  );
}
export async function notifyFailure(
  userId: string,
  provider: string,
  error: unknown,
) {
  const e =
    error instanceof ApiError
      ? error
      : new ApiError("Market refresh failed. Retry shortly.");
  await admin.from("notifications").upsert(
    {
      user_id: userId,
      title:
        e.code === "key_problem"
          ? "API key needs attention"
          : "Market sync failed",
      body: e.message,
      dedupe: `sync:${provider}:${e.code}:${new Date().toISOString().slice(0, 10)}`,
    },
    { onConflict: "user_id,dedupe", ignoreDuplicates: true },
  );
}
