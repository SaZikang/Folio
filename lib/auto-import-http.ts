import { parseNotification, type ParsedNotification } from "./auto-import";
import { z } from "zod";

import { decisionCategories } from "./import-categories";

export const importDecisionRequest = z.discriminatedUnion("decision", [
  z
    .object({
      event_id: z.uuid(),
      decision: z.literal("save"),
      category: z.enum(decisionCategories),
    })
    .strict(),
  z.object({ event_id: z.uuid(), decision: z.literal("skip") }).strict(),
]);
export type ImportDecisionRequest = z.infer<typeof importDecisionRequest>;

export type ImportReceipt = {
  status: string;
  event_id?: string;
  entry_id?: string;
  reason?: string;
  [key: string]: unknown;
};
export type Receiver = (
  token: string,
  payload: ParsedNotification,
) => Promise<ImportReceipt>;
const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function receiveImportRequest(
  request: Request,
  receive: Receiver,
) {
  return receiveRequest(
    request,
    parseNotification,
    receive,
    "Send source (tng or ryt), text, and optional title, received_at, event_id, dry_run. Check field types and notification time.",
  );
}

export async function receiveDecisionRequest(
  request: Request,
  receive: (
    token: string,
    payload: ImportDecisionRequest,
  ) => Promise<ImportReceipt>,
) {
  return receiveRequest(
    request,
    (input) => importDecisionRequest.parse(input),
    receive,
    "Send event_id and decision (save or skip). Saving also requires an allowed expense or income category.",
  );
}

async function receiveRequest<T>(
  request: Request,
  parse: (input: unknown) => T,
  receive: (token: string, payload: T) => Promise<ImportReceipt>,
  invalidMessage: string,
) {
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (folio_import_[a-f0-9]{64})$/)?.[1];
  if (!token)
    return reply({ error: "A valid Folio import key is required." }, 401);
  if (
    request.headers.get("content-type")?.toLowerCase().split(";")[0].trim() !==
    "application/json"
  )
    return reply({ error: "Send a JSON request body." }, 415);
  const reader = request.body?.getReader();
  if (!reader) return reply({ error: "A notification is required." }, 400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 12288) {
        await reader.cancel();
        return reply({ error: "Notification payload is too large." }, 413);
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    let parsed: T;
    try {
      parsed = parse(
        JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
      );
    } catch {
      return reply(
        {
          error: invalidMessage,
        },
        400,
      );
    }
    const receipt = await receive(token, parsed);
    const pending =
      receipt.status === "confirmation_required" ||
      receipt.status === "income_confirmation_required" ||
      receipt.status === "review";
    const reviewUrl =
      pending &&
      typeof receipt.event_id === "string" &&
      z.uuid().safeParse(receipt.event_id).success
        ? new URL(`/#cash?review=${receipt.event_id}`, request.url).href
        : undefined;
    return reply({
      ok: true,
      ...receipt,
      ...(reviewUrl ? { review_url: reviewUrl } : {}),
    });
  } catch (error) {
    const code = (error as { code?: string }).code;
    const status =
      code === "42501"
        ? 401
        : code === "P0429"
          ? 429
          : code === "22023"
            ? 400
            : 503;
    return reply(
      {
        error:
          status === 401
            ? "Import key is invalid, expired, revoked, or does not match the source."
            : status === 429
              ? "Too many imports. Retry in a minute."
              : status === 400
                ? "Invalid transaction data."
                : "Import service unavailable. Retry with the same event_id and received_at.",
      },
      status,
    );
  }
}
