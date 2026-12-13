import test from "node:test";
import assert from "node:assert/strict";
import {
  importCategories,
  matchImportRule,
  type ImportKeywordRule,
} from "../lib/import-categories";
import { receiveDecisionRequest } from "../lib/auto-import-http";
import { parseNotification } from "../lib/auto-import";

const rule = (
  keyword: string,
  category: (typeof importCategories)[number],
  id = keyword,
): ImportKeywordRule => ({
  id,
  keyword,
  category,
  created_at: "2026-12-10T00:00:00Z",
});
test("name-contains suggestions use only the three requested categories and prefer the most specific literal keyword", () => {
  assert.deepEqual(importCategories, [
    "Food",
    "Transportation",
    "Entertainment",
  ]);
  const rules = [
    rule("7-Eleven", "Food"),
    rule("Petronas", "Transportation"),
    rule("Grab", "Transportation"),
    rule("Grab Food", "Food"),
  ];
  assert.equal(matchImportRule("  7-ELEVEN BANGSAR ", rules)?.category, "Food");
  assert.equal(
    matchImportRule("PETRONAS STATION", rules)?.category,
    "Transportation",
  );
  assert.equal(matchImportRule("Grab   Food", rules)?.category, "Food");
  assert.equal(matchImportRule("GrabCar", rules)?.category, "Transportation");
  assert.equal(matchImportRule("Unknown Merchant", rules), null);
  assert.equal(
    matchImportRule("Anything", [
      rule("%", "Food"),
      rule("_", "Food"),
      rule(" ", "Food"),
    ]),
    null,
  );
});

test("transfer merchant names can contain shop numbers without treating them as masked bank accounts", () => {
  const result = parseNotification({
    source: "tng",
    title: "Transfer successful",
    text: "Transferred RM12.50 to 7-Eleven. Ref STORE1234",
  });
  assert.equal(result.merchant, "7-Eleven");
  assert.equal(result.disposition, "save");
  for (const recipient of ["123456789012", "S* Z*KANG"]) {
    assert.equal(
      parseNotification({
        source: "tng",
        title: "Transfer successful",
        text: `Transferred RM12.50 to ${recipient}`,
      }).disposition,
      "review",
    );
  }
});

const token = `folio_import_${"b".repeat(64)}`;
const eventId = "c382f58a-f358-4500-b27d-dc9d501f68cd";
const request = (
  payload: unknown,
  authorization = `Bearer ${token}`,
  contentType = "application/json",
) =>
  new Request("https://folio.example/api/auto-import/decision", {
    method: "POST",
    headers: { Authorization: authorization, "Content-Type": contentType },
    body: JSON.stringify(payload),
  });

test("Yes requires an explicit allowed category; No requires only the pending event ID", async () => {
  const seen: unknown[] = [];
  const receive = async (key: string, payload: unknown) => {
    assert.equal(key, token);
    seen.push(payload);
    return { status: "saved", entry_id: "one-entry" };
  };
  assert.equal(
    (
      await receiveDecisionRequest(
        request({ event_id: eventId, decision: "save", category: "Food" }),
        receive,
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await receiveDecisionRequest(
        request({ event_id: eventId, decision: "skip" }),
        receive,
      )
    ).status,
    200,
  );
  assert.deepEqual(seen, [
    { event_id: eventId, decision: "save", category: "Food" },
    { event_id: eventId, decision: "skip" },
  ]);
});

test("device decision requests cannot supply account, amount, owner, dates or categories outside the requested three", async () => {
  let calls = 0;
  const receive = async () => {
    calls++;
    return { status: "saved" };
  };
  for (const payload of [
    { event_id: eventId, decision: "save" },
    { event_id: eventId, decision: "save", category: "Petrol" },
    { event_id: eventId, decision: "save", category: "Shopping" },
    { event_id: eventId, decision: "skip", category: "Food" },
    {
      event_id: eventId,
      decision: "save",
      category: "Food",
      user_id: "victim",
    },
    { event_id: eventId, decision: "save", category: "Food", amount: 1 },
    { event_id: "invalid-id", decision: "skip" },
  ])
    assert.equal(
      (await receiveDecisionRequest(request(payload), receive)).status,
      400,
    );
  assert.equal(
    (await receiveDecisionRequest(request({}, "Bearer bad-key"), receive))
      .status,
    401,
  );
  assert.equal(
    (
      await receiveDecisionRequest(
        request({}, `Bearer ${token}`, "application/json-malformed"),
        receive,
      )
    ).status,
    415,
  );
  assert.equal(calls, 0);
});

test("decision failures preserve credential isolation, rate limits and retryable responses without leaking backend details", async () => {
  for (const [code, status] of [
    ["42501", 401],
    ["22023", 400],
    ["P0429", 429],
    ["internal", 503],
  ] as const) {
    const response = await receiveDecisionRequest(
      request({ event_id: eventId, decision: "skip" }),
      async () => {
        throw { code, message: token };
      },
    );
    assert.equal(response.status, status);
    assert.ok(!(await response.text()).includes(token));
  }
});
