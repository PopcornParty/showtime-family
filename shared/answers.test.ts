import assert from "node:assert/strict";
import test from "node:test";
import { allConnectedPlayersAnswered } from "./answers";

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
