import { createHash } from "node:crypto";
import { z } from "zod";
import { malaysiaDay } from "./closing-time";

export const importSources = ["tng", "ryt"] as const;
export const autoImportRequest = z
  .object({
    source: z.enum(importSources),
    title: z.string().max(300).optional().default(""),
    text: z.string().trim().min(1).max(3000),
    received_at: z.string().datetime({ offset: true }).optional(),
    event_id: z.string().trim().min(1).max(160).optional(),
    dry_run: z.boolean().optional().default(false),
  })
  .strict();

export type ParsedNotification = {
  source: "tng" | "ryt";
  event_key: string;
  reference: string | null;
  notification_text: string;
  received_at: string;
  occurred_on: string;
  amount: number | null;
  currency: string | null;
  merchant: string;
  kind: "expense" | "income";
  is_transfer: boolean;
  category: string;
  disposition: "save" | "review" | "ignore";
  reason: string;
  dry_run: boolean;
};

const moneyPattern = String.raw`\b(RM|MYR|USD|SGD|EUR|GBP|AUD)\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?![\d,.])`;
const currencies = (code: string) =>
  code.toUpperCase() === "RM" ? "MYR" : code.toUpperCase();
const money = (match: RegExpMatchArray) => ({
  currency: currencies(match[1]),
  amount: Number(`${match[2].replaceAll(",", "")}.${match[3] || "0"}`),
});

function category(merchant: string) {
  if (
    /restaurant|cafe|café|coffee|mamak|kopitiam|\bkfc\b|mcdonald/i.test(
      merchant,
    )
  )
    return "Food";
  if (/parking|toll|grabcar|rapid|\blrt\b|\bmrt\b/i.test(merchant))
    return "Transport";
  if (/shopee|lazada/i.test(merchant)) return "Shopping";
  if (/pharmacy|clinic|hospital/i.test(merchant)) return "Health";
  if (/\btnb\b|water bill|internet bill/i.test(merchant)) return "Bills";
  return "Other";
}

/** Rules are conservative until real notification formats have been tested. No AI sees the payload. */
export function parseNotification(
  input: unknown,
  now = new Date(),
): ParsedNotification {
  const request = autoImportRequest.parse(input);
  const received = request.received_at ? new Date(request.received_at) : now;
  if (received.getTime() > now.getTime() + 300000)
    throw new Error("Notification time cannot be in the future.");
  const received_at = received.toISOString();
  const text = `${request.title}\n${request.text}`
    .trim()
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
  const reference =
    text.match(
      /\b(?:ref(?:erence)?(?:\s*(?:no\.?|number|id))?|transaction\s*(?:id|no\.?))\s*[:#\-]?\s*([a-z0-9][a-z0-9_-]{4,79})\b/i,
    )?.[1] || null;
  const identity = request.event_id
    ? `event:${request.event_id}`
    : reference
      ? `ref:${reference.toLowerCase()}`
      : `text:${text.replace(/\s+/g, " ").toLowerCase()}:${received_at}`;
  const result: ParsedNotification = {
    source: request.source,
    event_key: createHash("sha256")
      .update(`${request.source}:${identity}`)
      .digest("hex"),
    reference,
    notification_text: text
      .replace(/\b(?:\d[ -]?){10,19}\b/g, "[number redacted]")
      .slice(0, 3300),
    received_at,
    occurred_on: malaysiaDay(received),
    amount: null,
    currency: null,
    merchant: "",
    kind: "expense",
    is_transfer: false,
    category: "Other",
    disposition: "review",
    reason: "Check this notification before saving.",
    dry_run: request.dry_run,
  };
  const ignore = (reason: string): ParsedNotification => ({
    ...result,
    disposition: "ignore",
    notification_text: "",
    reference: null,
    reason,
  });
  if (
    /\botp\b|one[ -]?time|verification code|security code|\btac\b|password|sign[ -]?in|log[ -]?in|new device|activate.*device/i.test(
      text,
    )
  )
    return ignore("Security notification ignored.");
  if (
    /\bfailed\b|unsuccessful|declined|pending|processing|cancelled|canceled|rejected|not\s+(?:paid|successful|completed)/i.test(
      text,
    )
  )
    return ignore("Payment was not confirmed as completed.");
  if (/top[ -]?up|\breload(?:ed)?\b|\bwithdrawal\b/i.test(text))
    return ignore(
      "Wallet top-up or withdrawal ignored to avoid counting it as spending.",
    );
  if (
    /\bpromotion\b|limited time|special offer|reward points|cashback offer/i.test(
      text,
    )
  )
    return ignore("Promotional notification ignored.");
  const incoming =
    /refund|reversal|reversed|\bcredited\b|\breceived\b|\bsalary\b|\bincoming transfer\b|\bmoney in\b/i.test(
      text,
    );
  result.is_transfer = !incoming && /\btransfer(?:red)?\b|\bsent\b/i.test(text);
  const payment = text.match(
    new RegExp(
      String.raw`(?:\bdebited|\breceived|\bcredited|\brefunded|\bpaid|\bspent|\bpayment(?:\s+of)?|\bpurchase(?:\s+of)?|\bcharged|\bdeducted|\btransferred|\btransfer(?:\s+of)?|\bsent)\s*[:\-]?\s*${moneyPattern}`,
      "i",
    ),
  );
  const amountBeforeAction = text.match(
    new RegExp(
      `${moneyPattern}\\s*(?:(?:has been|was|is)\\s+)?(?:received|credited|paid|transferred|sent|debited|deducted)\\b`,
      "i",
    ),
  );
  const amounts = [...text.matchAll(new RegExp(moneyPattern, "gi"))].map(money);
  if (!amounts.some((value) => value.currency === "MYR"))
    return ignore("Notification has no RM/MYR amount.");
  const distinct = [
    ...new Map(
      amounts.map((value) => [`${value.currency}:${value.amount}`, value]),
    ).values(),
  ];
  const selected = payment
    ? money(payment)
    : amountBeforeAction
      ? money(amountBeforeAction)
      : distinct.length === 1
        ? distinct[0]
        : null;
  if (selected && selected.amount > 0 && selected.amount < 1e12)
    Object.assign(result, selected);
  const merchantMatch = result.is_transfer
    ? text.match(/\brecipient(?:\s+name)?\s*[:\-]\s*([^\n;]{2,160})/i)?.[1] ||
      text.match(/\bto\s+([^\n;]{2,160})/i)?.[1] ||
      ""
    : text.match(/\b(?:at|to|from|merchant\s*:)\s+([^\n;]{2,160})/i)?.[1] || "";
  result.merchant = merchantMatch
    .split(
      /(?:[.!]\s+(?=(?:your|remaining|available|ref(?:erence)?|transaction|balance|amount|this|view|thank|check)\b)|\s+(?:ref(?:erence)?\b|transaction\s*(?:id|no)|balance\b|on\s+\d|at\s+\d|via\b|using\b|success(?:ful|fully)?\b|account\s*(?:no|number)\b|\bRM\s*\d|\bMYR\s*\d))/i,
    )[0]
    .replace(/[.!\s]+$/, "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 120);
  if (result.is_transfer)
    result.merchant = result.merchant
      .replace(/\s*\([^()]*\bbank\)\s*$/i, "")
      .trim();
  if (
    /^(?:your\s+(?:bank\s+)?(?:account|wallet)|(?:bank\s+)?account|wallet)\b/i.test(
      result.merchant,
    ) ||
    (result.is_transfer && /[*•…():/]|\.{2,}|\d{6,}/u.test(result.merchant))
  )
    result.merchant = "";
  result.category = category(result.merchant);
  if (incoming) {
    result.kind = "income";
    result.reason = "Confirm whether to record this received money as income.";
    if (
      result.amount !== null &&
      /\breceived\b|\bcredited\b|\brefunded\b|\bcompleted\b|\bsuccessful(?:ly)?\b/i.test(
        text,
      )
    ) {
      result.merchant ||= "Incoming transfer";
      result.disposition = "save";
    }
  } else if (
    !result.is_transfer &&
    !/\bpaid\b|\bspent\b|payment|purchase|debited|deducted|charged/i.test(text)
  ) {
    return ignore("No payment information recognised.");
  } else if (result.amount === null) {
    result.reason =
      distinct.length > 1
        ? "Several amounts found. Select the actual payment amount."
        : "Payment amount or currency could not be identified.";
  } else if (!result.merchant || !/\p{L}/u.test(result.merchant)) {
    result.reason = result.is_transfer
      ? "Transfer recipient could not be identified. Check whether this is your own account."
      : "Merchant could not be identified.";
    if (
      /\bpaid\b|\bspent\b|\bdebited\b|\bdeducted\b|\bcharged\b|\bsuccessful(?:ly)?\b|\bcompleted\b|\btransferred\b|\bsent\b/i.test(
        text,
      )
    ) {
      result.merchant = result.is_transfer
        ? "Outgoing transfer"
        : "Payment recipient";
      result.disposition = "save";
    }
  } else if (
    /\bpaid\b|\bspent\b|\bdebited\b|\bdeducted\b|\bcharged\b|successful|successfully|completed|\btransferred\b|\bsent\b/i.test(
      text,
    )
  ) {
    result.disposition = "save";
    result.reason = result.is_transfer
      ? "Completed outgoing transfer recognised. Check the recipient against your own name."
      : "Completed payment recognised.";
  } else {
    result.reason = "Confirm that the payment completed.";
  }
  return result;
}
