import test from "node:test";
import assert from "node:assert/strict";
import {
  createMarketSearch,
  searchDelay,
  type MarketMatch,
  type SearchState,
} from "../lib/market-search";

const apple: MarketMatch = {
  symbol: "AAPL",
  name: "Apple Inc.",
  currency: "USD",
};
const microsoft: MarketMatch = {
  symbol: "MSFT",
  name: "Microsoft Corporation",
  currency: "USD",
};
const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

test("typing coalesces into one search without a submit action", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const calls: string[] = [],
    states: SearchState[] = [];
  const search = createMarketSearch(
    async (query) => {
      calls.push(query);
      return [apple];
    },
    (s) => states.push(s),
  );
  search.update("a");
  t.mock.timers.tick(searchDelay);
  assert.equal(calls.length, 0);
  search.update("ap");
  t.mock.timers.tick(100);
  search.update("app");
  t.mock.timers.tick(100);
  search.update("apple");
  t.mock.timers.tick(searchDelay - 1);
  assert.equal(calls.length, 0);
  t.mock.timers.tick(1);
  await flush();
  assert.deepEqual(calls, ["apple"]);
  assert.equal(states.at(-1)?.status, "success");
  assert.deepEqual(states.at(-1)?.results, [apple]);
  search.cancel();
});

test("late results cannot replace the current query and prior requests are aborted", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const pending: {
      resolve: (v: MarketMatch[]) => void;
      signal: AbortSignal;
    }[] = [],
    states: SearchState[] = [];
  const search = createMarketSearch(
    (_q, signal) => new Promise((resolve) => pending.push({ resolve, signal })),
    (s) => states.push(s),
  );
  search.update("apple");
  t.mock.timers.tick(searchDelay);
  search.update("microsoft");
  assert.equal(pending[0].signal.aborted, true);
  t.mock.timers.tick(searchDelay);
  pending[1].resolve([microsoft]);
  await flush();
  pending[0].resolve([apple]);
  await flush();
  assert.deepEqual(states.at(-1)?.results, [microsoft]);
  search.update("");
  assert.equal(states.at(-1)?.status, "idle");
  assert.deepEqual(states.at(-1)?.results, []);
  search.cancel();
});

test("repeated queries reuse successful matches while an error can be retried", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0;
  const states: SearchState[] = [];
  const search = createMarketSearch(
    async () => {
      calls++;
      if (calls === 2) throw new Error("Rate limit reached. Try later.");
      return [apple];
    },
    (s) => states.push(s),
  );
  search.update("apple");
  t.mock.timers.tick(searchDelay);
  await flush();
  search.update(" Apple ");
  assert.equal(calls, 1);
  assert.equal(states.at(-1)?.status, "success");
  search.update("apples");
  t.mock.timers.tick(searchDelay);
  await flush();
  assert.equal(states.at(-1)?.status, "error");
  search.retry();
  t.mock.timers.tick(0);
  await flush();
  assert.equal(states.at(-1)?.status, "success");
  assert.equal(calls, 3);
  search.cancel();
});

test("closing the search cancels delayed calls and suppresses in-flight errors", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0,
    rejectRequest: (e: Error) => void = () => {};
  const states: SearchState[] = [];
  const search = createMarketSearch(
    () => {
      calls++;
      return new Promise((_resolve, reject) => {
        rejectRequest = reject;
      });
    },
    (s) => states.push(s),
  );
  search.update("apple");
  search.cancel();
  t.mock.timers.tick(searchDelay);
  assert.equal(calls, 0);
  search.update("apple");
  t.mock.timers.tick(searchDelay);
  search.cancel();
  const count = states.length;
  rejectRequest(new Error("Cancelled connection"));
  await flush();
  assert.equal(states.length, count);
});
