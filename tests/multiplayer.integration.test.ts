import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { randomInt } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { io, type Socket } from "socket.io-client";
import testCase from "node:test";

type Ack = { ok: boolean; error?: string; roomCode?: string; token?: string; playerId?: string; alreadyLocked?: boolean };
type Snapshot = {
  phase: string;
  questionIndex: number;
  answersReceived: number;
  question: { options?: string[]; answer?: unknown; explanation?: unknown } | null;
  correctAnswer: unknown;
  revealedAnswers: unknown;
  players?: { id: string; connected: boolean; score: number }[];
};

function emitAck<T extends Ack>(socket: Socket, event: string, payload: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    socket.timeout(5000).emit(event, payload, (error: Error | null, response: T) => {
      if (error) reject(error);
      else resolve(response);
    });
  });
}

function waitForState(socket: Socket, predicate: (state: Snapshot) => boolean): Promise<Snapshot> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.off("state", onState);
      reject(new Error("Timed out waiting for game state."));
    }, 8000);
    const onState = (state: Snapshot) => {
      if (!predicate(state)) return;
      clearTimeout(timeout);
      socket.off("state", onState);
      resolve(state);
    };
    socket.on("state", onState);
  });
}

async function connect(url: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = io(url, { transports: ["websocket"], reconnection: false, timeout: 5000 });
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", reject);
  });
}

testCase("eight-player room lifecycle keeps answers private until reveal", async (t) => {
  const port = randomInt(42000, 52000);
  const url = `http://127.0.0.1:${port}`;
  const child: ChildProcess = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port), NODE_ENV: "test" },
    stdio: ["ignore", "pipe", "pipe"]
  });
  const sockets: Socket[] = [];
  let serverOutput = "";
  child.stdout?.on("data", (chunk: Buffer) => { serverOutput += chunk.toString(); });
  child.stderr?.on("data", (chunk: Buffer) => { serverOutput += chunk.toString(); });
  t.after(() => {
    for (const socket of sockets) socket.disconnect();
    child.kill("SIGTERM");
  });

  let ready = false;
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline && !ready) {
    if (child.exitCode !== null) throw new Error("SHOWTIME server exited before becoming ready.");
    try {
      const response = await fetch(url + "/health");
      ready = response.ok;
    } catch {
      await delay(100);
    }
  }
  assert.equal(ready, true, "server health endpoint should become available");

  // A room must start with fewer than eight players; a solo host is valid.
  const soloHost = await connect(url);
  sockets.push(soloHost);
  const soloRoom = await emitAck<Ack>(soloHost, "create-room", { name: "Solo Host" });
  assert.equal(soloRoom.ok, true);
  const soloQuestion = waitForState(soloHost, (state) => state.phase === "question");
  const soloStarted = await emitAck<Ack>(soloHost, "host-action", {
    roomCode: soloRoom.roomCode,
    token: soloRoom.token,
    action: "start-short"
  });
  assert.equal(soloStarted.ok, true, "a room must not require eight players to start");
  assert.equal((await soloQuestion).players?.length, 1, "a host-only room should start with one player");
  soloHost.disconnect();

  let host = await connect(url);
  sockets.push(host);
  const created = await emitAck< Ack >(host, "create-room", { name: "Host Player" });
  assert.equal(created.ok, true);
  assert.ok(created.roomCode && created.token && created.playerId);

  const replacementHost = await connect(url);
  sockets.push(replacementHost);
  const hostReconnectedState = waitForState(replacementHost, (state) => state.phase === "lobby" && state.players?.some((player) => player.id === created.playerId && player.connected) === true);
  const hostResumed = await emitAck<Ack>(replacementHost, "resume-host", { roomCode: created.roomCode, token: created.token });
  assert.equal(hostResumed.ok, true, "the host can reconnect using the host credential");
  host.disconnect();
  const stillConnectedHost = await hostReconnectedState;
  await delay(100);
  assert.equal(stillConnectedHost.players?.find((player) => player.id === created.playerId)?.connected, true, "closing the old host socket must not disconnect the replacement host player");
  host = replacementHost;

  const players: Socket[] = [];
  const playerSessions: { playerId: string; token: string }[] = [];
  for (let index = 0; index < 7; index += 1) {
    const player = await connect(url);
    sockets.push(player);
    players.push(player);
    const joined = await emitAck<Ack>(player, "join-room", {
      roomCode: created.roomCode,
      name: `Player ${index + 1}`
    });
    assert.equal(joined.ok, true);
    assert.ok(joined.playerId && joined.token);
    playerSessions.push({ playerId: joined.playerId!, token: joined.token! });
    if (index === 0) {
      const duplicateNameSocket = await connect(url);
      sockets.push(duplicateNameSocket);
      const duplicateName = await emitAck<Ack>(duplicateNameSocket, "join-room", {
        roomCode: created.roomCode, name: "player1"
      });
      assert.equal(duplicateName.ok, false, "names that differ only by spaces and letter case must not duplicate a player");
      assert.match(duplicateName.error || "", /already in this room/i);
      const blankName = await emitAck<Ack>(duplicateNameSocket, "join-room", {
        roomCode: created.roomCode, name: "   "
      });
      assert.equal(blankName.ok, false, "blank player names must be rejected");
    }
  }

  const extraPlayersDisconnected = waitForState(host, (state) => playerSessions.slice(3).every((session) => state.players?.some((player) => player.id === session.playerId && !player.connected) === true));
  for (let index = 3; index < players.length; index += 1) players[index].disconnect();
  await extraPlayersDisconnected;
  const oldPlayer = players[0];
  const disconnectedStatePromise = waitForState(host, (state) => state.players?.some((player) => player.id === playerSessions[0].playerId && !player.connected) ?? false);
  oldPlayer.disconnect();
  await disconnectedStatePromise;
  const reconnectingPlayer = await connect(url);
  sockets.push(reconnectingPlayer);
  const badResume = await emitAck<Ack>(reconnectingPlayer, "resume-player", {
    roomCode: created.roomCode,
    playerId: playerSessions[0].playerId,
    token: "not-the-player-token"
  });
  assert.equal(badResume.ok, false);
  const resumedStatePromise = waitForState(reconnectingPlayer, (state) => state.phase === "lobby");
  const resumed = await emitAck<Ack>(reconnectingPlayer, "resume-player", {
    roomCode: created.roomCode,
    ...playerSessions[0]
  });
  assert.equal(resumed.ok, true);
  assert.equal((await resumedStatePromise).phase, "lobby");
  players[0] = reconnectingPlayer;

  const fifth = await connect(url);
  sockets.push(fifth);
  const rejected = await emitAck<Ack>(fifth, "join-room", {
    roomCode: created.roomCode,
    name: "Ninth Player"
  });
  assert.equal(rejected.ok, false);
  assert.match(rejected.error || "", /eight players/i);

  const questionPromise = waitForState(players[0], (state) => state.phase === "question");
  const started = await emitAck<Ack>(host, "host-action", {
    roomCode: created.roomCode,
    token: created.token,
    action: "start"
  });
  assert.equal(started.ok, true);
  const questionState = await questionPromise;
  assert.ok(Number.isFinite(questionState.serverTime), "local question state includes authoritative server time");
  assert.ok(questionState.question?.options?.length);
  assert.equal(questionState.players?.length, 8, "the host counts as one of eight players");
  assert.equal(questionState.question?.answer, undefined);
  assert.equal(questionState.question?.explanation, undefined);
  assert.equal(questionState.correctAnswer, null);

  const privateStatePromise = waitForState(players[1], (state) => state.answersReceived === 1);
  const submittedValue = questionState.question!.options![0];
  const submitted = await emitAck<Ack>(players[0], "submit-answer", {
    roomCode: created.roomCode,
    value: submittedValue
  });
  assert.equal(submitted.ok, true);
  const duplicateSubmission = await emitAck<Ack>(players[0], "submit-answer", { roomCode: created.roomCode, value: questionState.question!.options![1] });
  assert.equal(duplicateSubmission.ok, true);
  assert.equal(duplicateSubmission.alreadyLocked, true);
  const privateState = await privateStatePromise;
  assert.equal(privateState.phase, "question");
  assert.equal(privateState.revealedAnswers, null);
  assert.equal(privateState.correctAnswer, null);
  assert.equal(privateState.question?.answer, undefined);

  // The local server must freeze the remaining timer while a host pauses the show.
  const pausedTimerStatePromise = waitForState(host, (state) => state.phase === "question" && state.paused);
  const pauseTimer = await emitAck<Ack>(host, "host-action", { roomCode: created.roomCode, token: created.token, action: "pause" });
  assert.equal(pauseTimer.ok, true);
  const pausedTimerState = await pausedTimerStatePromise;
  const expectedRemainingMs = privateState.deadline! - pausedTimerState.serverTime;
  assert.ok(expectedRemainingMs > 0, "the question should have time remaining when paused");
  await new Promise((resolve) => setTimeout(resolve, 1200));
  const resumedTimerStatePromise = waitForState(host, (state) => state.phase === "question" && !state.paused);
  const resumeTimer = await emitAck<Ack>(host, "host-action", { roomCode: created.roomCode, token: created.token, action: "resume" });
  assert.equal(resumeTimer.ok, true);
  const resumedTimerState = await resumedTimerStatePromise;
  assert.ok(Math.abs((resumedTimerState.deadline! - resumedTimerState.serverTime) - expectedRemainingMs) < 500, "time spent paused must not be deducted from the question timer");

  // The host's private answer must remain locked if their phone reconnects mid-question.
  const hostAnswer = await emitAck<Ack>(host, "submit-answer", { roomCode: created.roomCode, value: submittedValue });
  assert.equal(hostAnswer.ok, true);
  host.disconnect();
  const answerLockHost = await connect(url);
  sockets.push(answerLockHost);
  const lockPromise = new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("host answer lock was not restored after reconnect")), 3000);
    answerLockHost.once("answer-locked", () => { clearTimeout(timeout); resolve(); });
  });
  const pausedStatePromise = waitForState(answerLockHost, (state) => state.phase === "question" && state.paused === true);
  const answerLockResumed = await emitAck<Ack>(answerLockHost, "resume-host", { roomCode: created.roomCode, token: created.token });
  assert.equal(answerLockResumed.ok, true);
  await pausedStatePromise;
  await lockPromise;
  host = answerLockHost;
  const resumedQuestion = await emitAck<Ack>(host, "host-action", { roomCode: created.roomCode, token: created.token, action: "resume" });
  assert.equal(resumedQuestion.ok, true, "the host can resume the paused question after reconnect");

  const deniedHostAction = await emitAck<Ack>(players[1], "host-action", {
    roomCode: created.roomCode,
    token: created.token,
    action: "reveal"
  });
  assert.equal(deniedHostAction.ok, false);

  // A player can refresh/reconnect during a live question and keep the same seat.
  const playerOneId = playerSessions[1].playerId;
  const playerOneDisconnected = waitForState(host, (state) =>
    state.phase === "question" && state.players?.some((player) => player.id === playerOneId && !player.connected) === true
  );
  players[1].disconnect();
  await playerOneDisconnected;
  const replacementPlayerOne = await connect(url);
  sockets.push(replacementPlayerOne);
  const playerOneRestored = waitForState(host, (state) =>
    state.phase === "question" && state.players?.some((player) => player.id === playerOneId && player.connected) === true
  );
  const playerOneResume = await emitAck<Ack>(replacementPlayerOne, "resume-player", {
    roomCode: created.roomCode,
    playerId: playerOneId,
    token: playerSessions[1].token
  });
  assert.equal(playerOneResume.ok, true, "an existing player can reconnect after the show has started");
  assert.equal((await playerOneRestored).phase, "question", "reconnecting must not reset the active question");
  players[1] = replacementPlayerOne;

  // A disconnected player who has not answered must not block the connected players.
  const disconnectedPlayerId = playerSessions[2].playerId;
  const disconnectedPlayerState = waitForState(host, (state) =>
    state.phase === "question" && state.players?.some((player) => player.id === disconnectedPlayerId && !player.connected) === true
  );
  players[2].disconnect();
  await disconnectedPlayerState;
  const revealPromise = waitForState(host, (state) => state.phase === "reveal");
  const finalConnectedAnswer = await emitAck<Ack>(players[1], "submit-answer", {
    roomCode: created.roomCode,
    value: questionState.question!.options![1 % questionState.question!.options!.length]
  });
  assert.equal(finalConnectedAnswer.ok, true);
  const revealed = await revealPromise;
  assert.equal(revealed.revealedAnswers?.length, 3, "only the three connected players should be revealed");
  assert.ok(revealed.revealedAnswers);
  assert.equal(new Set(revealed.revealedAnswers?.map((answer) => answer.playerId)).size, 3, "every connected player should have exactly one revealed answer");
  assert.equal(revealed.players?.find((player) => player.id === disconnectedPlayerId)?.score, 0, "the disconnected unanswered player should receive no points");
  assert.notEqual(revealed.correctAnswer, null);
  assert.equal(serverOutput.includes(JSON.stringify({ roomCode: created.roomCode, value: submittedValue })), false, "server logs must never contain a submitted answer payload");
  const scoresBeforeDuplicateReveal = revealed.players?.map((player) => player.score);
  const duplicateReveal = await emitAck<Ack>(host, "host-action", { roomCode: created.roomCode, token: created.token, action: "reveal" });
  assert.equal(duplicateReveal.ok, true);
  const nextQuestionPromise = waitForState(host, (state) => state.phase === "question" && state.questionIndex === 1);
  const advanced = await emitAck<Ack>(host, "host-action", { roomCode: created.roomCode, token: created.token, action: "next" });
  assert.equal(advanced.ok, true);
  const nextQuestion = await nextQuestionPromise;
  assert.deepEqual(nextQuestion.players?.map((player) => player.score), scoresBeforeDuplicateReveal);
});


testCase("fallback server handles simultaneous answers from different players exactly once", async (t) => {
  const port = randomInt(42000, 52000);
  const url = `http://127.0.0.1:${port}`;
  const child: ChildProcess = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port), NODE_ENV: "test" },
    stdio: ["ignore", "pipe", "pipe"]
  });
  const sockets: Socket[] = [];
  let output = "";
  child.stdout?.on("data", (chunk: Buffer) => { output += chunk.toString(); });
  child.stderr?.on("data", (chunk: Buffer) => { output += chunk.toString(); });
  t.after(() => {
    for (const socket of sockets) socket.disconnect();
    child.kill("SIGTERM");
  });

  let ready = false;
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline && !ready) {
    if (child.exitCode !== null) throw new Error("SHOWTIME server exited before becoming ready: " + output);
    try { ready = (await fetch(url + "/health")).ok; }
    catch { await delay(100); }
  }
  assert.equal(ready, true);

  const host = await connect(url);
  sockets.push(host);
  const created = await emitAck<Ack>(host, "create-room", { name: "Host" });
  assert.equal(created.ok, true);

  const player = await connect(url);
  sockets.push(player);
  const joined = await emitAck<Ack>(player, "join-room", { roomCode: created.roomCode, name: "Player" });
  assert.equal(joined.ok, true);

  const questionPromise = waitForState(host, (state) => state.phase === "question");
  const started = await emitAck<Ack>(host, "host-action", {
    roomCode: created.roomCode, token: created.token, action: "start-short"
  });
  assert.equal(started.ok, true);
  const question = await questionPromise;
  const options = question.question?.options;
  assert.ok(options && options.length >= 2, "the selected question should offer at least two answers");

  const revealPromise = waitForState(host, (state) => state.phase === "reveal");
  const [hostAnswer, playerAnswer] = await Promise.all([
    emitAck<Ack>(host, "submit-answer", { roomCode: created.roomCode, value: options[0] }),
    emitAck<Ack>(player, "submit-answer", { roomCode: created.roomCode, value: options[1] })
  ]);
  assert.equal(hostAnswer.ok, true, "the host's concurrent answer should lock");
  assert.equal(playerAnswer.ok, true, "the other player's concurrent answer should lock");

  const revealed = await revealPromise;
  assert.equal(revealed.revealedAnswers?.length, 2, "both concurrent answers should be present");
  assert.equal(new Set(revealed.revealedAnswers?.map((answer) => answer.playerId)).size, 2,
    "each player should be scored exactly once");
  assert.ok(revealed.revealedAnswers?.every((answer) => Number.isFinite(answer.points)),
    "each revealed answer should have a finite score");
});


testCase("fallback server starts shows with intermediate player counts", async (t) => {
  const port = randomInt(42000, 52000);
  const url = `http://127.0.0.1:${port}`;
  const child: ChildProcess = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port), NODE_ENV: "test" },
    stdio: ["ignore", "pipe", "pipe"]
  });
  const sockets: Socket[] = [];
  let serverOutput = "";
  child.stdout?.on("data", (chunk: Buffer) => { serverOutput += chunk.toString(); });
  child.stderr?.on("data", (chunk: Buffer) => { serverOutput += chunk.toString(); });
  t.after(() => {
    for (const socket of sockets) socket.disconnect();
    child.kill("SIGTERM");
  });

  let ready = false;
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline && !ready) {
    if (child.exitCode !== null) throw new Error("SHOWTIME server exited before becoming ready: " + serverOutput);
    try { ready = (await fetch(url + "/health")).ok; }
    catch { await delay(100); }
  }
  assert.equal(ready, true, "fallback server health endpoint should become available");

  const runRoom = async (count: number) => {
    const host = await connect(url);
    sockets.push(host);
    const created = await emitAck<Ack>(host, "create-room", { name: `Host ${count}` });
    assert.equal(created.ok, true, `${count}-player room should be created`);
    for (let index = 1; index < count; index += 1) {
      const player = await connect(url);
      sockets.push(player);
      const joined = await emitAck<Ack>(player, "join-room", {
        roomCode: created.roomCode, name: `Player ${count}-${index}`
      });
      assert.equal(joined.ok, true, `${count}-player room should accept player ${index + 1}`);
    }
    const question = waitForState(host, (state) => state.phase === "question");
    const started = await emitAck<Ack>(host, "host-action", {
      roomCode: created.roomCode, token: created.token, action: "start-short"
    });
    assert.equal(started.ok, true, `${count}-player show should start`);
    const state = await question;
    assert.equal(state.players?.length, count, `show should start with exactly ${count} players`);
  };

  await runRoom(2);
  await runRoom(7);
});


testCase("fallback TV is read-only and player leave/rejoin stay permission-safe", async (t) => {
  const port = randomInt(42000, 52000);
  const url = `http://127.0.0.1:${port}`;
  const child: ChildProcess = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port), NODE_ENV: "test" },
    stdio: ["ignore", "pipe", "pipe"]
  });
  const sockets: Socket[] = [];
  let serverOutput = "";
  child.stdout?.on("data", (chunk: Buffer) => { serverOutput += chunk.toString(); });
  child.stderr?.on("data", (chunk: Buffer) => { serverOutput += chunk.toString(); });
  t.after(() => {
    for (const socket of sockets) socket.disconnect();
    child.kill("SIGTERM");
  });

  let ready = false;
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline && !ready) {
    if (child.exitCode !== null) throw new Error("SHOWTIME server exited before becoming ready: " + serverOutput);
    try { ready = (await fetch(url + "/health")).ok; }
    catch { await delay(100); }
  }
  assert.equal(ready, true, "fallback server health endpoint should become available");

  const host = await connect(url);
  sockets.push(host);
  const created = await emitAck<Ack>(host, "create-room", { name: "Host" });
  assert.equal(created.ok, true);

  const player = await connect(url);
  sockets.push(player);
  const joined = await emitAck<Ack>(player, "join-room", { roomCode: created.roomCode, name: "Player One" });
  assert.equal(joined.ok, true);

  const tv = await connect(url);
  sockets.push(tv);
  const tvJoined = await emitAck<Ack>(tv, "join-tv", { roomCode: created.roomCode });
  assert.equal(tvJoined.ok, true);

  const playerCannotKick = await emitAck<Ack>(player, "tv-kick-player", {
    roomCode: created.roomCode, playerId: joined.playerId
  });
  assert.equal(playerCannotKick.ok, false, "a player must not be able to use TV-only controls");

  const tvCannotKickHost = await emitAck<Ack>(tv, "tv-kick-player", {
    roomCode: created.roomCode, playerId: created.playerId
  });
  assert.equal(tvCannotKickHost.ok, false, "the TV must not be able to kick the host");

  const tvKickAttempt = await emitAck<Ack>(tv, "tv-kick-player", {
    roomCode: created.roomCode, playerId: joined.playerId
  });
  assert.equal(tvKickAttempt.ok, false, "the TV must not be able to kick players");
  assert.match(tvKickAttempt.error || "", /display-only/i);
  const tvCloseAttempt = await emitAck<Ack>(tv, "tv-close-room", { roomCode: created.roomCode });
  assert.equal(tvCloseAttempt.ok, false, "the TV must not be able to close the room");
  assert.match(tvCloseAttempt.error || "", /display-only/i);

  const replacementPlayer = await connect(url);
  sockets.push(replacementPlayer);
  const replacementJoin = await emitAck<Ack>(replacementPlayer, "join-room", {
    roomCode: created.roomCode, name: "Player Two"
  });
  assert.equal(replacementJoin.ok, true, "read-only TV attempts must not mutate the lobby");

  const leftState = waitForState(host, (state) =>
    state.players?.some((entry) => entry.id === replacementJoin.playerId && !entry.connected) === true
  );
  const left = await emitAck<Ack>(replacementPlayer, "leave-session", {
    roomCode: created.roomCode, playerId: replacementJoin.playerId, role: "player"
  });
  assert.equal(left.ok, true, "a player should be able to leave their own session");
  await leftState;

  const resumedPlayer = await connect(url);
  sockets.push(resumedPlayer);
  const resumedState = waitForState(host, (state) =>
    state.players?.some((entry) => entry.id === replacementJoin.playerId && entry.connected) === true
  );
  const resumed = await emitAck<Ack>(resumedPlayer, "resume-player", {
    roomCode: created.roomCode, playerId: replacementJoin.playerId, token: replacementJoin.token
  });
  assert.equal(resumed.ok, true, "a player who left should be able to rejoin with their session token");
  await resumedState;

  const hostCannotKick = await emitAck<Ack>(host, "tv-kick-player", {
    roomCode: created.roomCode, playerId: replacementJoin.playerId
  });
  assert.equal(hostCannotKick.ok, false, "the host phone must not impersonate the TV display");

  const hostStillPresent = await emitAck<Ack>(host, "host-action", {
    roomCode: created.roomCode, token: created.token, action: "start-short"
  });
  assert.equal(hostStillPresent.ok, true, "TV display-only controls must not close the host's room");
});
