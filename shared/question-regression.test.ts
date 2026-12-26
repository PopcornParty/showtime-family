import assert from "node:assert/strict";
import test from "node:test";
import { QUESTIONS, ROUNDS } from "./questions";

// Two separately reported regression tests per curated question: 300 checks
// across the complete 150-question bank.
for (const question of QUESTIONS) {
  test(`content and round metadata: ${question.id}`, () => {
    assert.ok(question.prompt.trim(), "prompt must not be empty");
    assert.ok(question.category.trim(), "category must not be empty");
    assert.ok(question.explanation.trim(), "explanation must not be empty");
    assert.ok(ROUNDS.some((round) => round.id === question.roundId), "question must belong to a playable round");
  });

  test(`answer and timer configuration: ${question.id}`, () => {
    assert.ok(Number.isInteger(question.timeLimit) && question.timeLimit >= 20 && question.timeLimit <= 45,
      "timer must be an integer between 20 and 45 seconds");
    if (question.type === "number") {
      assert.ok(typeof question.answer === "number" && Number.isFinite(question.answer), "estimation answer must be finite");
      assert.ok(question.unit?.trim(), "estimation question must provide a unit");
    } else if (question.type === "mystery") {
      assert.equal(question.clues?.length, 3, "mystery questions must have three clues");
      assert.ok(question.clues?.every((clue) => clue.trim()), "all mystery clues must be usable");
    } else {
      assert.ok(question.options && question.options.length >= 2, "choice question must have options");
      assert.equal(new Set(question.options).size, question.options.length, "choice options must be unique");
      if (question.answer !== "") assert.ok(question.options.includes(String(question.answer)), "correct answer must be a listed option");
    }
  });
}
