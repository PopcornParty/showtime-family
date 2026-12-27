import assert from "node:assert/strict";
import test from "node:test";
import { closestWinsPoints, summarizePoll, selectSpecialEvent, firstCorrectPlayer, hasObjectiveAnswer, scoreAnswer, scoreSwipeAmount } from "./scoring";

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

test("family polls show the response distribution and share tied wins", () => {
  assert.deepEqual(summarizePoll(["A", "B", "A", "C"]), {
    winners: ["A"],
    distribution: [{ option: "A", count: 2 }, { option: "B", count: 1 }, { option: "C", count: 1 }]
  });
  assert.deepEqual(summarizePoll(["B", "A"]), {
    winners: ["A", "B"],
    distribution: [{ option: "A", count: 1 }, { option: "B", count: 1 }]
  });
});

test("empty family poll has no winner or distribution", () => {
  assert.deepEqual(summarizePoll([]), { winners: [], distribution: [] });
});

test("special events are occasional, deterministic and have distinct effects", () => {
  assert.equal(selectSpecialEvent(0.9, 0), null);
  assert.equal(selectSpecialEvent(0.1, 0)?.multiplier, 1.5);
  assert.equal(selectSpecialEvent(0.1, 0.5)?.firstCorrectBonus, 75);
  assert.equal(selectSpecialEvent(0.1, 0.9)?.correctBonus, 25);
});

test("the speed bonus goes to the first correct answer, not the first answer submitted", () => {
  const results = [
    { playerId: "fast-wrong", correct: false },
    { playerId: "second-right", correct: true },
    { playerId: "third-right", correct: true }
  ];
  assert.equal(firstCorrectPlayer(results), "second-right");
  assert.equal(firstCorrectPlayer([{ playerId: "wrong", correct: false }]), null);
});

test("opinion polls do not receive objective-answer speed bonuses or random events", () => {
  assert.equal(hasObjectiveAnswer({ roundId: "prediction-room", answer: "" }), false);
  assert.equal(hasObjectiveAnswer({ roundId: "prediction-room", answer: "The same number" }), true);
  assert.equal(hasObjectiveAnswer({ roundId: "big-quiz", answer: "" }), true);
});

test("real answer scoring combines first-correct, event and skill-power bonuses", () => {
  assert.deepEqual(scoreAnswer(100, "Correct answer · 100 points", true, null, null), {
    points: 150, detail: "Correct answer · 100 points · FIRST CORRECT +50"
  });
  assert.equal(scoreAnswer(100, "Correct", true, selectSpecialEvent(0.1, 0.5), null).points, 175);
  assert.equal(scoreAnswer(100, "Correct", false, selectSpecialEvent(0.1, 0), null).points, 150);
  assert.equal(scoreAnswer(100, "Correct", false, selectSpecialEvent(0.1, 0.9), null).points, 125);
  assert.equal(scoreAnswer(100, "Correct", true, null, "double-up").points, 250);
  assert.equal(scoreAnswer(100, "Correct", true, selectSpecialEvent(0.1, 0), "double-up").points, 350);
  assert.equal(scoreAnswer(0, "Incorrect", true, selectSpecialEvent(0.1, 0.9), "double-up").points, 0);
});

test("Score Swipe takes at most 50 points and grants a small fallback bonus when there is nothing to steal", () => {
  assert.equal(scoreSwipeAmount(200), 50);
  assert.equal(scoreSwipeAmount(12), 12);
  assert.equal(scoreSwipeAmount(0), 50);
  assert.equal(scoreSwipeAmount(-5), 50);
});
