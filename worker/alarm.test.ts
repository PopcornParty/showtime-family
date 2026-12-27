import assert from "node:assert/strict";
import test from "node:test";
import { ShowtimeHub } from "./index";
import { ROUNDS, roundQuestions } from "../shared/questions";

function makeHub() {
  let saved: unknown;
  let alarmAt: number | null = null;
  const storage = {
    get: async () => saved,
    put: async (_key: string, value: unknown) => { saved = value; },
    setAlarm: async (time: number) => { alarmAt = time; },
    deleteAlarm: async () => { alarmAt = null; }
  };
  const state = {
    storage,
    blockConcurrencyWhile: async (callback: () => Promise<void>) => callback(),
    getWebSockets: () => []
  } as unknown as DurableObjectState;
  const hub = new ShowtimeHub(state, {} as never);
  return { hub, getAlarm: () => alarmAt, getSaved: () => saved, restart: () => new ShowtimeHub(state, {} as never) };
}

function room(overrides: Record<string, unknown> = {}): any {
  return {
    code: "ABCDE", hostSocketId: "host-socket", tokenHash: "hash",
    playerTokens: {}, playerSockets: {}, questionSets: [],
    players: [{ id: "p1", name: "Player", color: "#fff", score: 0, connected: true }],
    phase: "question", ri: 0, qi: 0,
    q: { id: "q1", roundId: "big-quiz", category: "TEST", prompt: "Test?", type: "choice",
      options: ["A", "B"], answer: "A", explanation: "Test explanation", timeLimit: 20 },
    answers: [{ playerId: "p1", value: "A" }], revealed: null,
    deadline: Date.now() - 1000, paused: false, remaining: 0, clueIndex: 0,
    pollWinner: null, pollResults: null, lastActivity: Date.now(), nextClueAt: null,
    ...overrides
  };
}

test("question deadline alarm reveals answers and awards points only once", async () => {
  const { hub, getAlarm, getSaved } = makeHub();
  const game = room();
  (hub as any).rooms.set("ABCDE", game);

  await hub.alarm();

  assert.equal(game.phase, "reveal");
  assert.equal(game.deadline, null);
  assert.equal(game.revealed?.length, 1);
  assert.equal(game.revealed?.[0].correct, true);
  assert.equal(game.players[0].score, 150);
  assert.ok(getSaved());
  assert.ok(getAlarm());

  await hub.alarm();
  assert.equal(game.players[0].score, 150, "a repeated alarm must not award the same answer twice");
});

test("mystery clue alarm reveals one clue at a time", async () => {
  const { hub } = makeHub();
  const game = room({
    q: { id: "m1", roundId: "mystery-box", category: "TEST", prompt: "Guess it", type: "mystery",
      answer: "secret", explanation: "A mystery", clues: ["Clue one", "Clue two", "Clue three"], timeLimit: 60 },
    answers: [], deadline: Date.now() + 60000, clueIndex: 0, nextClueAt: Date.now() - 1000
  });
  (hub as any).rooms.set("ABCDE", game);

  await hub.alarm();
  assert.equal(game.clueIndex, 1);
  assert.ok((game.nextClueAt || 0) > Date.now());

  await hub.alarm();
  assert.equal(game.clueIndex, 1, "a clue must not advance twice before its next deadline");
});

test("paused questions do not auto-reveal or advance mystery clues", async () => {
  const { hub } = makeHub();
  const game = room({
    paused: true, deadline: null, nextClueAt: null,
    q: { id: "m1", roundId: "mystery-box", category: "TEST", prompt: "Guess it", type: "mystery",
      answer: "secret", explanation: "A mystery", clues: ["One", "Two", "Three"], timeLimit: 60 }
  });
  (hub as any).rooms.set("ABCDE", game);

  await hub.alarm();

  assert.equal(game.phase, "question");
  assert.equal(game.clueIndex, 0);
});

test("inactive rooms expire and are removed from durable state", async () => {
  const { hub, getSaved } = makeHub();
  (hub as any).rooms.set("ABCDE", room({
    phase: "lobby", q: null, answers: [], deadline: null,
    lastActivity: Date.now() - 31 * 60 * 1000
  }));

  await hub.alarm();

  assert.equal((hub as any).rooms.has("ABCDE"), false);
  assert.deepEqual(getSaved(), {});
});

test("active game state and timer deadline survive a Durable Object restart", async () => {
  const { hub, getAlarm, restart } = makeHub();
  const game = room({
    deadline: Date.now() + 45_000,
    lastActivity: Date.now(),
    answers: [{ playerId: "p1", value: "A" }]
  });
  (hub as any).rooms.set("ABCDE", game);
  await (hub as any).persist();
  await (hub as any).schedule();

  const recovered = restart();
  await recovered.alarm();

  const restored = (recovered as any).rooms.get("ABCDE");
  assert.ok(restored, "the active room should load from Durable Object storage");
  assert.equal(restored.phase, "question");
  assert.equal(restored.answers.length, 1, "submitted answers should survive restart");
  assert.equal(restored.players[0].score, 0, "scores must not be awarded before reveal");
  assert.ok(getAlarm() && getAlarm()! > Date.now(), "the recovered question deadline should be scheduled again");
});

test("an expired question is revealed exactly once after a Durable Object restart", async () => {
  const { hub, restart, getSaved } = makeHub();
  const game = room({ deadline: Date.now() - 5000, lastActivity: Date.now() });
  (hub as any).rooms.set("ABCDE", game);
  await (hub as any).persist();

  const recovered = restart();
  await recovered.alarm();
  const restored = (recovered as any).rooms.get("ABCDE");
  assert.equal(restored.phase, "reveal");
  assert.equal(restored.players[0].score, 150);
  assert.equal(restored.revealed.length, 1);

  await recovered.alarm();
  assert.equal(restored.players[0].score, 150, "recovery must not award points twice");
  assert.ok(getSaved());
});

test("a stale socket close cannot disconnect a player who has already reconnected", async () => {
  const { hub } = makeHub();
  const game = room({
    playerSockets: { p1: "new-socket" },
    players: [{ id: "p1", name: "Player", color: "#fff", score: 0, connected: true }]
  });
  (hub as any).rooms.set("ABCDE", game);
  const staleSocket = {
    deserializeAttachment: () => ({ socketId: "old-socket", roomCode: "ABCDE", playerId: "p1" })
  } as unknown as WebSocket;

  await hub.webSocketClose(staleSocket);

  assert.equal(game.players[0].connected, true);
  assert.equal(game.playerSockets.p1, "new-socket");
});

test("a stale host socket close cannot pause a game after host reconnection", async () => {
  const { hub } = makeHub();
  const game = room({ hostSocketId: "new-host-socket", paused: false, deadline: Date.now() + 30000 });
  (hub as any).rooms.set("ABCDE", game);
  const staleSocket = {
    deserializeAttachment: () => ({ socketId: "old-host-socket", roomCode: "ABCDE", playerId: null })
  } as unknown as WebSocket;

  await hub.webSocketClose(staleSocket);

  assert.equal(game.paused, false);
  assert.equal(game.hostSocketId, "new-host-socket");
});


test("remaining players trigger automatic reveal when an unanswered player disconnects", async () => {
  const { hub } = makeHub();
  const game = room({
    hostSocketId: "host-socket",
    hostPlayerId: "p1",
    players: [
      { id: "p1", name: "Host", color: "#fff", score: 0, connected: true },
      { id: "p2", name: "Leaving player", color: "#fff", score: 0, connected: true }
    ],
    playerSockets: { p1: "host-socket", p2: "leaving-socket" },
    answers: [{ playerId: "p1", value: "A" }],
    deadline: Date.now() + 30000,
    phase: "question"
  });
  (hub as any).rooms.set("ABCDE", game);
  const leavingSocket = {
    deserializeAttachment: () => ({ socketId: "leaving-socket", roomCode: "ABCDE", playerId: "p2" })
  } as unknown as WebSocket;

  await hub.webSocketClose(leavingSocket);

  assert.equal(game.players[1].connected, false);
  assert.equal(game.phase, "reveal", "the only remaining connected player has already answered");
  assert.equal(game.revealed?.length, 1);
  assert.equal(game.players[0].score, 150);
});

test("closest wins reveal ranks by distance and shares tied places", () => {
  const { hub } = makeHub();
  const game = room({
    phase: "question",
    q: { id: "closest-1", roundId: "closest-wins", category: "TEST", prompt: "Closest?", type: "number",
      answer: 100, explanation: "Test", timeLimit: 30 },
    players: [
      { id: "p1", name: "One", color: "#fff", score: 0, connected: true },
      { id: "p2", name: "Two", color: "#fff", score: 0, connected: true },
      { id: "p3", name: "Three", color: "#fff", score: 0, connected: true },
      { id: "p4", name: "Four", color: "#fff", score: 0, connected: true }
    ],
    answers: [
      { playerId: "p1", value: "100" },
      { playerId: "p2", value: "102" },
      { playerId: "p3", value: "102" },
      { playerId: "p4", value: "110" }
    ]
  });
  (hub as any).reveal(game);
  assert.deepEqual(game.revealed.map((answer: any) => [answer.playerId, answer.points]), [
    ["p1", 250], ["p2", 125], ["p3", 125], ["p4", 50]
  ]);
  assert.deepEqual(game.players.map((player: any) => player.score), [250, 125, 125, 50]);
});

test("Final Showdown confidence multiplies the award only for correct answers", () => {
  const { hub } = makeHub();
  const game = room({
    phase: "question",
    q: { id: "final-1", roundId: "final-showdown", category: "TEST", prompt: "Final?", type: "confidence",
      answer: "correct", explanation: "Test", timeLimit: 30 },
    players: [
      { id: "p1", name: "One", color: "#fff", score: 0, connected: true },
      { id: "p2", name: "Two", color: "#fff", score: 0, connected: true },
      { id: "p3", name: "Three", color: "#fff", score: 0, connected: true }
    ],
    answers: [
      { playerId: "p1", value: "correct|1" },
      { playerId: "p2", value: "correct|3" },
      { playerId: "p3", value: "wrong|3" }
    ]
  });
  (hub as any).reveal(game);
  assert.deepEqual(game.revealed.map((answer: any) => [answer.playerId, answer.correct, answer.points]), [
    ["p1", true, 150], ["p2", true, 200], ["p3", false, 0]
  ]);
  assert.deepEqual(game.players.map((player: any) => player.score), [150, 200, 0]);
});


test("Mystery Box awards more points for solving with earlier clues", () => {
  const { hub } = makeHub();
  const game = room({
    q: { id: "mystery-score", roundId: "mystery-box", category: "TEST", prompt: "What am I?", type: "mystery",
      answer: "A clock", explanation: "It tells the time.", timeLimit: 45, clues: ["Clue one", "Clue two", "Clue three"] },
    players: [
      { id: "p1", name: "One", color: "#fff", score: 0, connected: true },
      { id: "p2", name: "Two", color: "#fff", score: 0, connected: true },
      { id: "p3", name: "Three", color: "#fff", score: 0, connected: true },
      { id: "p4", name: "Four", color: "#fff", score: 0, connected: true }
    ],
    answers: [
      { playerId: "p1", value: "1|A clock" },
      { playerId: "p2", value: "2|A clock" },
      { playerId: "p3", value: "3|A clock" },
      { playerId: "p4", value: "2|A calendar" }
    ]
  });
  (hub as any).reveal(game);
  assert.deepEqual(game.revealed.map((answer: any) => answer.points), [250, 150, 100, 0]);
  assert.deepEqual(game.players.map((player: any) => player.score), [250, 150, 100, 0]);
});

test("Prediction Room awards points to the most popular family vote", () => {
  const { hub } = makeHub();
  const game = room({
    q: { id: "poll-score", roundId: "prediction-room", category: "TEST", prompt: "What will win?", type: "prediction",
      options: ["A", "B", "C"], answer: "", explanation: "The family vote decides.", timeLimit: 30 },
    players: [
      { id: "p1", name: "One", color: "#fff", score: 0, connected: true },
      { id: "p2", name: "Two", color: "#fff", score: 0, connected: true },
      { id: "p3", name: "Three", color: "#fff", score: 0, connected: true },
      { id: "p4", name: "Four", color: "#fff", score: 0, connected: true }
    ],
    answers: [
      { playerId: "p1", value: "A" },
      { playerId: "p2", value: "B" },
      { playerId: "p3", value: "A" },
      { playerId: "p4", value: "C" }
    ]
  });
  (hub as any).reveal(game);
  assert.equal(game.pollWinner, "A");
  assert.deepEqual(game.pollResults, [{ option: "A", count: 2 }, { option: "B", count: 1 }, { option: "C", count: 1 }]);
  assert.deepEqual(game.revealed.map((answer: any) => answer.points), [100, 0, 100, 0]);
  assert.deepEqual(game.players.map((player: any) => player.score), [100, 0, 100, 0]);
});

test("Higher or Lower awards points only for the correct comparison", () => {
  const { hub } = makeHub();
  const game = room({
    q: { id: "higher-lower-score", roundId: "higher-lower", category: "TEST", prompt: "Higher or lower?", type: "binary",
      options: ["Higher", "Lower"], answer: "Higher", explanation: "Test explanation.", timeLimit: 25 },
    players: [
      { id: "p1", name: "One", color: "#fff", score: 0, connected: true },
      { id: "p2", name: "Two", color: "#fff", score: 0, connected: true }
    ],
    answers: [{ playerId: "p1", value: "Higher" }, { playerId: "p2", value: "Lower" }]
  });
  (hub as any).reveal(game);
  assert.deepEqual(game.revealed.map((answer: any) => [answer.correct, answer.points]), [[true, 150], [false, 0]]);
  assert.deepEqual(game.players.map((player: any) => player.score), [150, 0]);
});

test("Double Up doubles a correct answer and Score Swipe transfers points from the leader", () => {
  const { hub } = makeHub();
  const game = room({
    players: [
      { id: "p1", name: "Double", color: "#fff", score: 0, connected: true },
      { id: "p2", name: "Swipe", color: "#fff", score: 0, connected: true }
    ],
    answers: [
      { playerId: "p1", value: "A", power: "double-up" },
      { playerId: "p2", value: "A", power: "score-swipe" }
    ]
  });
  (hub as any).reveal(game);
  assert.deepEqual(game.revealed.map((answer: any) => answer.points), [250, 150]);
  assert.deepEqual(game.players.map((player: any) => player.score), [200, 150]);
  assert.equal(game.players[0].powerUsed, undefined, "the power-use flag is set at submission, not during scoring");
});

test("Golden Question doubles correct-answer points while keeping the speed bonus visible", () => {
  const { hub } = makeHub();
  const game = room({
    specialEvent: { id: "golden", title: "GOLDEN QUESTION", description: "Double points", multiplier: 2, correctBonus: 0, firstCorrectBonus: 50 }
  });
  (hub as any).reveal(game);
  assert.equal(game.revealed[0].points, 250);
  assert.match(game.revealed[0].detail, /FIRST CORRECT \+50/);
  assert.match(game.revealed[0].detail, /GOLDEN QUESTION/);
});

test("every game round automatically reveals its answer when its question deadline expires", async () => {
  for (const round of ROUNDS) {
    const question = roundQuestions(round.id)[0];
    assert.ok(question, `${round.id} must have a timed question`);
    let value = String(question.answer);
    if (question.type === "mystery") value = "1|" + value;
    else if (question.type === "confidence") value += "|2";
    else if (round.id === "prediction-room" && !question.answer) value = question.options?.[0] || "";
    const { hub } = makeHub();
    const game = room({
      q: question,
      answers: [{ playerId: "p1", value }],
      deadline: Date.now() - 1000,
      phase: "question",
      pollWinner: null,
      pollResults: null
    });
    (hub as any).rooms.set("ABCDE", game);
    await hub.alarm();
    assert.equal(game.phase, "reveal", `${round.id} should auto-reveal at its deadline`);
    assert.equal(game.revealed?.length, 1, `${round.id} should reveal the submitted answer`);
    const awarded = game.players[0].score;
    await hub.alarm();
    assert.equal(game.players[0].score, awarded, `${round.id} must not award points twice`);
  }
});
