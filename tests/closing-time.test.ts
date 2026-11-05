import { test } from "node:test";
import assert from "node:assert/strict";
import {
  malaysiaDay,
  closingTimestamp,
  openingTimestamp,
} from "../lib/closing-time";
test("Malaysia close is 15:59 UTC, with a fixed local calendar day across midnight", () => {
  assert.equal(malaysiaDay(new Date("2026-11-03T15:59:59Z")), "2026-11-03");
  assert.equal(malaysiaDay(new Date("2026-11-03T16:00:00Z")), "2026-11-04");
  assert.equal(
    new Date(closingTimestamp("2026-11-03")).toISOString(),
    "2026-11-03T15:59:00.000Z",
  );
  assert.equal(
    new Date(openingTimestamp("2026-11-03")).toISOString(),
    "2026-11-02T16:00:00.000Z",
  );
});
