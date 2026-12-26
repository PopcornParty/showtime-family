import assert from "node:assert/strict";
import test from "node:test";
import { shuffleWith } from "./shuffle";

test("shuffle returns every original item exactly once without mutating the source", () => {
  const original = ["a", "b", "c", "d"];
  const shuffled = shuffleWith(original, (max) => max - 1);
  assert.deepEqual(shuffled, original);
  assert.deepEqual(original, ["a", "b", "c", "d"]);
  assert.equal(new Set(shuffled).size, original.length);
});

test("shuffle applies the supplied secure-index source", () => {
  assert.deepEqual(shuffleWith([1, 2, 3, 4], () => 0), [2, 3, 4, 1]);
});

test("shuffle rejects an invalid index source", () => {
  assert.throws(() => shuffleWith([1, 2], () => 9), RangeError);
});
