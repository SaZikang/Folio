import { db } from "./supabase";
export async function api(
  path: string,
  body?: unknown,
  method = "POST",
  signal?: AbortSignal,
) {
  const {
    data: { session },
  } = await db.auth.getSession();
  const r = await fetch(`/api/${path}`, {
    signal,
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session?.access_token || ""}`,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const d = await r.json();
  if (!r.ok)
    throw new Error(d.error || d.message || "Request failed. Try again.");
  return d;
}
