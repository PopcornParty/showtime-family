import assert from "node:assert/strict";
import test from "node:test";
import { hashCredential, RateLimiter } from "./security";

test("credential hashes are stable and do not equal the raw credential", () => {
  assert.equal(hashCredential("session-token"), hashCredential("session-token"));
  assert.notEqual(hashCredential("session-token"), "session-token");
  assert.notEqual(hashCredential("session-token"), hashCredential("another-token"));
});

test("rate limiter blocks excess requests until its window expires", () => {
  const limiter = new RateLimiter();
  assert.equal(limiter.allow("client:join", 2, 1000, 10), true);
  assert.equal(limiter.allow("client:join", 2, 1000, 11), true);
  assert.equal(limiter.allow("client:join", 2, 1000, 12), false);
  assert.equal(limiter.allow("client:join", 2, 1000, 1010), true);
});

test("rate limits are isolated by key and expired buckets can be pruned", () => {
  const limiter = new RateLimiter();
  assert.equal(limiter.allow("one", 1, 100, 0), true);
  assert.equal(limiter.allow("two", 1, 100, 0), true);
  limiter.prune(101);
  assert.equal(limiter.allow("one", 1, 100, 101), true);
});
