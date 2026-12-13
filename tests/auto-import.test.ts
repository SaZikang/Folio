import test from "node:test";
import assert from "node:assert/strict";
import { parseNotification } from "../lib/auto-import";
import {
  receiveImportRequest,
  type ImportReceipt,
} from "../lib/auto-import-http";

const now = new Date("2026-12-09T12:00:00Z");
const message = (changes: Record<string, unknown> = {}) => ({
  source: "tng",
  title: "Payment successful",
  text: "You have paid RM12.50 to ABC Cafe. Ref ABC12345",
  received_at: now.toISOString(),
  ...changes,
});

test("clear completed payments extract one payment amount, merchant, category and Malaysia date", () => {
  const result = parseNotification(
    message({
      text: "You have paid RM12.50 to ABC Cafe. Ref ABC12345. Balance RM88.00",
    }),
    now,
  );
  assert.equal(result.disposition, "save");
  assert.equal(result.amount, 12.5);
  assert.equal(result.currency, "MYR");
  assert.equal(result.merchant, "ABC Cafe");
  assert.equal(result.category, "Food");
  assert.equal(result.reference, "ABC12345");
  assert.equal(result.kind, "expense");
  assert.equal(
    parseNotification(message({ received_at: "2026-12-08T17:00:00Z" }), now)
      .occurred_on,
    "2026-12-09",
  );
});

test("OTP, login, failed/pending payments, promotions and top-ups never become expenses", () => {
  for (const text of [
    "Your OTP is 123456 for payment RM12.50 to ABC Cafe",
    "Payment pending. RM12.50 to ABC Cafe",
    "Payment unsuccessful RM12.50 to ABC Cafe",
    "Login approved. You have paid RM12.50 to ABC Cafe",
    "Transfer pending RM12.50 to Ali",
    "Reload successful RM12.50",
    "Special offer: paid RM12.50 to ABC Cafe",
  ]) {
    const result = parseNotification(message({ text }), now);
    assert.equal(result.disposition, "ignore", text);
    assert.equal(result.notification_text, "");
  }
});

test("notifications without an RM/MYR amount are ignored instead of queued for review", () => {
  for (const source of ["tng", "ryt"]) {
    for (const text of [
      "Payment successful to ABC Cafe",
      "You have received a new message",
      "Transfer successful to NUR AISHA",
      "Your payment receipt is ready. Amount 12.50",
      "Refund from ABC Cafe",
      "Payment successful USD12.50 to ABC Cafe",
      "The RM payment receipt is ready",
    ]) {
      const result = parseNotification(
        message({ source, title: "", text }),
        now,
      );
      assert.equal(result.disposition, "ignore", text);
      assert.equal(result.notification_text, "", text);
      assert.equal(result.amount, null, text);
    }
  }
  for (const amount of ["RM12.50", "rm 12.50", "MYR12.50", "MYR 1,200.50"]) {
    const result = parseNotification(
      message({ title: "", text: `Paid ${amount} to ABC Cafe` }),
      now,
    );
    assert.equal(result.disposition, "save", amount);
    assert.equal(result.currency, "MYR", amount);
  }
  assert.equal(
    parseNotification(
      message({ title: "Paid RM12.50", text: "to ABC Cafe" }),
      now,
    ).disposition,
    "save",
  );
  assert.equal(
    parseNotification(
      message({ title: "", text: "Payment RM12.50 RM20.00" }),
      now,
    ).disposition,
    "review",
  );
});

test("completed outgoing transfers extract the recipient separately from sender and balance", () => {
  for (const text of [
    "You have transferred RM12.50 to NUR AISHA. Ref TRF12345. Balance RM88.00",
    "Sender: SA ZIKANG\nTransfer successful. You sent MYR12.50 to NUR AISHA. Ref TRF12345",
    "Transfer completed MYR12.50\nRecipient Name: NUR AISHA\nReference: TRF12345",
  ]) {
    const result = parseNotification(
      message({ title: "Fund Transfer successful", text }),
      now,
    );
    assert.equal(result.is_transfer, true, text);
    assert.equal(result.disposition, "save", text);
    assert.equal(result.amount, 12.5, text);
    assert.equal(result.currency, "MYR", text);
    assert.equal(result.merchant, "NUR AISHA", text);
    assert.equal(result.kind, "expense", text);
  }
  for (const recipient of ["SA ZIKANG", "sa   zikang", "SA ZIKANG SHOP"]) {
    const result = parseNotification(
      message({ title: "", text: `Transferred RM10 to ${recipient}` }),
      now,
    );
    assert.equal(result.is_transfer, true);
    assert.equal(result.merchant, recipient.replace(/\s+/g, " "));
  }
  assert.equal(
    parseNotification(
      message({
        title: "",
        text: "Transferred RM10 to SA ZIKANG (CIMB Bank). Your available balance is RM100",
      }),
      now,
    ).merchant,
    "SA ZIKANG",
  );
});

test("completed transfers prompt even without a visible recipient; unconfirmed transfers need review", () => {
  for (const text of [
    "Transfer successful RM12.50",
    "Transferred RM12.50 to S* Z*KANG",
    "Transferred RM12.50 to 123456789012",
    "Transferred RM12.50 to your bank account",
    "Transfer of RM12.50 to NUR AISHA",
  ]) {
    const result = parseNotification(message({ title: "", text }), now);
    assert.equal(result.is_transfer, true, text);
    assert.equal(
      result.disposition,
      text.startsWith("Transfer of") ? "review" : "save",
      text,
    );
  }
});

test("incoming transfers from the owner's name remain income for review, not outgoing spending", () => {
  const result = parseNotification(
    message({
      title: "Transfer received",
      text: "You received RM50 from SA ZIKANG",
    }),
    now,
  );
  assert.equal(result.is_transfer, false);
  assert.equal(result.kind, "income");
  assert.equal(result.disposition, "save");
  assert.equal(result.merchant, "SA ZIKANG");
});

test("uncertain amounts, missing merchants and unconfirmed payments wait for review; credits aren't auto-income", () => {
  for (const text of [
    "Payment successful. RM12.50 RM20.00",
    "Payment of RM12.50 to ABC Cafe",
    "Refund RM12.50 from ABC Cafe",
  ]) {
    assert.equal(
      parseNotification(message({ title: "", text }), now).disposition,
      "review",
      text,
    );
  }
  assert.equal(
    parseNotification(
      message({ title: "", text: "You have received RM50 from Ali" }),
      now,
    ).kind,
    "income",
  );
  assert.equal(
    parseNotification(
      message({ title: "", text: "Your balance is RM100" }),
      now,
    ).disposition,
    "ignore",
  );
});

test("stable event IDs and bank references deduplicate retries while sources and separate events remain distinct", () => {
  const first = parseNotification(message({ event_id: "notification-1" }), now);
  assert.equal(
    first.event_key,
    parseNotification(
      message({
        event_id: "notification-1",
        received_at: "2026-12-09T11:00:00Z",
      }),
      now,
    ).event_key,
  );
  assert.notEqual(
    first.event_key,
    parseNotification(message({ event_id: "notification-2" }), now).event_key,
  );
  assert.notEqual(
    first.event_key,
    parseNotification(
      message({ event_id: "notification-1", source: "ryt" }),
      now,
    ).event_key,
  );
  assert.equal(
    parseNotification(message(), now).event_key,
    parseNotification(message({ received_at: "2026-12-09T11:00:00Z" }), now)
      .event_key,
  );
  assert.equal(
    parseNotification(
      message({
        title: "",
        text: "Paid RM10 to Cafe",
        received_at: now.toISOString(),
      }),
      now,
    ).event_key,
    parseNotification(
      message({
        title: "",
        text: "Paid RM10 to Cafe",
        received_at: now.toISOString(),
      }),
      now,
    ).event_key,
  );
});

test("invalid source, forged owner fields, malformed timestamps and oversized messages are rejected", () => {
  for (const change of [
    { source: "whatsapp" },
    { user_id: "somebody-else" },
    { amount: 100 },
    { received_at: "2026-12-09" },
    { received_at: "2027-01-01T00:00:00Z" },
    { text: "x".repeat(3001) },
  ]) {
    assert.throws(() => parseNotification(message(change), now));
  }
  assert.ok(
    !parseNotification(
      message({ text: "Paid RM10 to Cafe. Account 123456789012" }),
      now,
    ).notification_text.includes("123456789012"),
  );
});

const token = "folio_import_" + "a".repeat(64);
const request = (
  body: unknown = {
    source: "tng",
    text: "Paid RM12.50 to ABC Cafe",
    dry_run: true,
  },
  authorization = `Bearer ${token}`,
  type = "application/json",
) =>
  new Request("https://folio.example/api/auto-import", {
    method: "POST",
    headers: { Authorization: authorization, "Content-Type": type },
    body: JSON.stringify(body),
  });

test("receiver requires a correctly formatted key and JSON, caps actual bytes and rejects malformed input before database access", async () => {
  let calls = 0;
  const receive = async (): Promise<ImportReceipt> => {
    calls++;
    return { status: "saved" };
  };
  assert.equal(
    (await receiveImportRequest(request({}, ""), receive)).status,
    401,
  );
  assert.equal(
    (await receiveImportRequest(request({}, "Bearer not-a-key"), receive))
      .status,
    401,
  );
  assert.equal(
    (
      await receiveImportRequest(
        request({}, `Bearer ${token}`, "text/plain"),
        receive,
      )
    ).status,
    415,
  );
  assert.equal(
    (
      await receiveImportRequest(
        request({ source: "tng", text: "x".repeat(13000) }),
        receive,
      )
    ).status,
    413,
  );
  assert.equal(
    (
      await receiveImportRequest(
        request({ source: "other", text: "hello" }),
        receive,
      )
    ).status,
    400,
  );
  assert.equal(calls, 0);
});

test("dry-run and normal requests preserve device identity and return receiver outcomes without leaking credentials", async () => {
  let actualToken = "",
    dryRun = false;
  const result = await receiveImportRequest(request(), async (key, payload) => {
    actualToken = key;
    dryRun = payload.dry_run;
    return {
      status: "dry_run",
      would_save: true,
      preview: { amount: payload.amount },
    };
  });
  assert.equal(actualToken, token);
  assert.equal(dryRun, true);
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("cache-control"), "no-store");
  const body = await result.text();
  assert.ok(body.includes('"amount":12.5'));
  assert.ok(!body.includes(token));
});

test("revoked or wrong-source keys return 401, rate limits 429, and backend outages a retry-safe 503", async () => {
  for (const [code, expected] of [
    ["42501", 401],
    ["P0429", 429],
    ["22023", 400],
    ["XX000", 503],
  ] as const) {
    const response = await receiveImportRequest(request(), async () => {
      throw { code, message: `secret ${token}` };
    });
    assert.equal(response.status, expected);
    assert.ok(!(await response.text()).includes(token));
  }
});
