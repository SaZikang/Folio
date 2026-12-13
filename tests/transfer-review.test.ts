import test from "node:test";
import assert from "node:assert/strict";
import { parseNotification } from "../lib/auto-import";
import {
  receiveImportRequest,
  importDecisionRequest,
} from "../lib/auto-import-http";
import {
  categoriesForImport,
  importReviewPath,
} from "../lib/import-categories";

test("income and expense decisions offer distinct category lists", () => {
  assert.deepEqual(categoriesForImport("expense"), [
    "Food",
    "Transportation",
    "Entertainment",
    "Shopping",
  ]);
  assert.deepEqual(categoriesForImport("income"), [
    "Allowance",
    "Tuition",
    "Trading",
    "Gamble",
  ]);
  for (const category of [
    ...categoriesForImport("income"),
    ...categoriesForImport("expense"),
  ]) {
    assert.ok(
      importDecisionRequest.safeParse({
        event_id: "c382f58a-f358-4500-b27d-dc9d501f68cd",
        decision: "save",
        category,
      }).success,
    );
  }
});

test("received money uses the transaction amount rather than the remaining balance", () => {
  for (const text of [
    "Received RM100.00 from Ali. Balance RM500.00",
    "RM100.00 has been credited from Ali. Balance RM500.00",
  ]) {
    const result = parseNotification({ source: "tng", title: "", text });
    assert.equal(result.kind, "income");
    assert.equal(result.amount, 100);
    assert.equal(result.disposition, "save");
  }
});

test("QR and completed outgoing debits without a recipient can await an explicit decision", () => {
  for (const text of [
    "QR payment successful RM12.50",
    "Debited RM12.50",
    "RM12.50 deducted",
    "Transferred RM12.50 to ALI",
  ]) {
    const result = parseNotification({ source: "tng", title: "", text });
    assert.equal(result.kind, "expense", text);
    assert.equal(result.amount, 12.5, text);
    assert.equal(result.disposition, "save", text);
    assert.ok(result.merchant, text);
  }
});

const eventId = "c382f58a-f358-4500-b27d-dc9d501f68cd";
test("only pending notification identifiers become in-app review links", () => {
  assert.equal(
    importReviewPath(`auto-import-decision:${eventId}`),
    `#cash?review=${eventId}`,
  );
  for (const value of [
    `auto-import-resolved:${eventId}`,
    "https://evil.example",
    "auto-import-decision:folio_import_secret",
    null,
  ])
    assert.equal(importReviewPath(value), null);
});

test("pending API receipts include a durable review URL without a device key; resolved receipts do not", async () => {
  const token = `folio_import_${"a".repeat(64)}`;
  for (const status of [
    "confirmation_required",
    "income_confirmation_required",
    "review",
    "saved",
    "rejected",
    "ignored",
  ]) {
    const request = new Request("https://folio.example/api/auto-import", {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ source: "tng", text: "Received RM100 from Ali" }),
    });
    const response = await receiveImportRequest(request, async () => ({
      status,
      event_id: eventId,
    }));
    const body = await response.json();
    assert.equal(
      body.review_url,
      ["saved", "rejected", "ignored"].includes(status)
        ? undefined
        : `https://folio.example/#cash?review=${eventId}`,
    );
    assert.ok(!JSON.stringify(body).includes(token));
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
});
