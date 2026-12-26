import assert from "node:assert/strict";
import test from "node:test";
import { closestWinsPoints } from "./scoring";

test("closest wins awards descending points when there are no ties", () => {
  assert.deepEqual(closestWinsPoints([0, 2, 5, 9]), [200, 150, 100, 50]);
});

test("closest wins shares the occupied places fairly for ties", () => {
  assert.deepEqual(closestWinsPoints([1, 1, 4, 8]), [175, 175, 100, 50]);
  assert.deepEqual(closestWinsPoints([1, 3, 3, 3]), [200, 100, 100, 100]);
});

test("closest wins handles fewer than four players", () => {
  assert.deepEqual(closestWinsPoints([0, 2]), [200, 150]);
  assert.deepEqual(closestWinsPoints([]), []);
});
