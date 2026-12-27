import assert from "node:assert/strict";
import test from "node:test";
import { allConnectedPlayersAnswered, countConnectedAnswers, mysteryAnswerMatches, normaliseMysteryAnswer, answerDeadlinePassed } from "./answers";

test("reveals when every connected player has answered even if another player disconnected", () => {
  const players = [{ id: "host", connected: true }, { id: "away", connected: false }];
  assert.equal(allConnectedPlayersAnswered(players, [{ playerId: "host" }]), true);
});

test("does not reveal while a connected player is still unanswered", () => {
  const players = [{ id: "host", connected: true }, { id: "guest", connected: true }, { id: "away", connected: false }];
  assert.equal(allConnectedPlayersAnswered(players, [{ playerId: "host" }]), false);
});

test("does not reveal when nobody is connected", () => {
  assert.equal(allConnectedPlayersAnswered([{ id: "away", connected: false }], []), false);
});

test("does not reveal for an empty room", () => {
  assert.equal(allConnectedPlayersAnswered([], []), false);
});

test("answers from disconnected players do not block connected-player completion", () => {
  const players = [{ id: "host", connected: true }, { id: "away", connected: false }];
  assert.equal(allConnectedPlayersAnswered(players, [{ playerId: "away" }, { playerId: "host" }]), true);
});


test("counts only answers from currently connected players", () => {
  const players = [{ id: "host", connected: true }, { id: "guest", connected: true }, { id: "away", connected: false }];
  const answers = [{ playerId: "host" }, { playerId: "away" }];
  assert.equal(countConnectedAnswers(players, answers), 1);
});

test("counts a reconnected player's existing locked answer", () => {
  const players = [{ id: "host", connected: true }, { id: "guest", connected: true }];
  const answers = [{ playerId: "host" }, { playerId: "guest" }];
  assert.equal(countConnectedAnswers(players, answers), 2);
});


test("Mystery Box accepts harmless case, article, punctuation and plural variations", () => {
  for (const guess of ["A lighthouse", "a lighthouse", "THE LIGHTHOUSE", "lighthouse", "Lighthouses", "the lighthouses", "lighthouse!", "Light house", "  a lighthouse  "]) {
    assert.equal(mysteryAnswerMatches(guess, "A lighthouse"), true, guess);
  }
  assert.equal(mysteryAnswerMatches("A lightbulb", "A lighthouse"), false);
  assert.equal(mysteryAnswerMatches("", "A lighthouse"), false);
  assert.equal(mysteryAnswerMatches("game controller", "A controller", ["game controller"]), true);
});

test("Mystery Box singularisation handles common English plurals", () => {
  assert.equal(normaliseMysteryAnswer("Lighthouses"), normaliseMysteryAnswer("A lighthouse"));
  assert.equal(normaliseMysteryAnswer("Boxes"), "box");
  assert.equal(normaliseMysteryAnswer("Berries"), "berry");
});

test("the answer deadline closes at the exact boundary even if the timer callback is delayed", () => {
  assert.equal(answerDeadlinePassed(5000, 4999), false);
  assert.equal(answerDeadlinePassed(5000, 5000), true);
  assert.equal(answerDeadlinePassed(5000, 5001), true);
  assert.equal(answerDeadlinePassed(null, 5001), false);
});
