import assert from "node:assert/strict";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomInt } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import testCase from "node:test";
import { QUESTIONS } from "../shared/questions";

type WireMessage = { type: "ack"; id: number; data: any } | { type: "event"; event: string; data: any };

function openSocket(url: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const timeout = setTimeout(() => reject(new Error("Worker WebSocket connection timed out.")), 10000);
    socket.addEventListener("open", () => { clearTimeout(timeout); resolve(socket); }, { once: true });
    socket.addEventListener("error", () => { clearTimeout(timeout); reject(new Error("Worker WebSocket connection failed.")); }, { once: true });
  });
}

function send(socket: WebSocket, event: string, payload: unknown, id: number): Promise<any> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.removeEventListener("message", onMessage);
      reject(new Error("Timed out waiting for " + event + " acknowledgement."));
    }, 8000);
    const onMessage = (raw: MessageEvent) => {
      const message = JSON.parse(String(raw.data)) as WireMessage;
      if (message.type !== "ack" || message.id !== id) return;
      clearTimeout(timeout);
      socket.removeEventListener("message", onMessage);
      resolve(message.data);
    };
    socket.addEventListener("message", onMessage);
    socket.send(JSON.stringify({ type: "event", event, payload, id }));
  });
}

function waitForEvent(socket: WebSocket, event: string, predicate: (data: any) => boolean, label = event): Promise<any> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.removeEventListener("message", onMessage);
      reject(new Error("Timed out waiting for Worker event: " + label));
    }, 10000);
    const onMessage = (raw: MessageEvent) => {
      const message = JSON.parse(String(raw.data)) as WireMessage;
      if (message.type !== "event" || message.event !== event || !predicate(message.data)) return;
      clearTimeout(timeout);
      socket.removeEventListener("message", onMessage);
      resolve(message.data);
    };
    socket.addEventListener("message", onMessage);
  });
}

testCase("Cloudflare Worker Durable Object runs a private-answer multiplayer round", async (t) => {
  const build = spawnSync(process.execPath, ["node_modules/vite/bin/vite.js", "build"], { cwd: process.cwd(), encoding: "utf8" });
  assert.equal(build.status, 0, "Vite assets must build before Wrangler starts: " + build.stdout + build.stderr);
  const port = randomInt(52000, 60000);
  const url = `http://127.0.0.1:${port}`;
  const child: ChildProcess = spawn(process.execPath, [
    "node_modules/wrangler/bin/wrangler.js", "dev", "--local", "--ip", "127.0.0.1", "--port", String(port)
  ], { cwd: process.cwd(), env: { ...process.env, NO_COLOR: "1" }, stdio: ["ignore", "pipe", "pipe"] });
  const sockets: WebSocket[] = [];
  let output = "";
  child.stdout?.on("data", (chunk: Buffer) => { output += chunk.toString(); });
  child.stderr?.on("data", (chunk: Buffer) => { output += chunk.toString(); });
  t.after(() => {
    for (const socket of sockets) if (socket.readyState < WebSocket.CLOSING) socket.close();
    child.kill("SIGTERM");
  });

  let ready = false;
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline && !ready) {
    if (child.exitCode !== null) throw new Error("Wrangler dev exited early: " + output);
    try { ready = (await fetch(url + "/health")).ok; }
    catch { await delay(250); }
  }
  assert.equal(ready, true, "local Wrangler Worker should become healthy: " + output);
  const health = await fetch(url + "/health");
  assert.equal(health.status, 200, "health should confirm the Durable Object is reachable");
  assert.deepEqual(await health.json(), {
    ok: true,
    service: "showtime",
    runtime: "cloudflare-durable-objects",
    durableObject: "ready"
  });

  // A room must start with fewer than eight players; a solo host is valid.
  const soloHost = await openSocket(url.replace("http:", "ws:") + "/ws");
  sockets.push(soloHost);
  const soloRoom = await send(soloHost, "create-room", { name: "Solo Host" }, 900);
  assert.equal(soloRoom.ok, true);
  const soloQuestion = waitForEvent(soloHost, "state", (state) => state.phase === "question", "solo host can start");
  const soloStarted = await send(soloHost, "host-action", { roomCode: soloRoom.roomCode, token: soloRoom.token, action: "start-short" }, 901);
  assert.equal(soloStarted.ok, true, "a room must not require eight players to start");
  assert.equal((await soloQuestion).players.length, 1, "a host-only room should start with one player");
  soloHost.close();

  const host = await openSocket(url.replace("http:", "ws:") + "/ws");
  sockets.push(host);
  const created = await send(host, "create-room", { name: "Host Player" }, 1);
  assert.equal(created.ok, true, "host should create a room");
  assert.ok(created.playerId && created.playerToken, "the host must receive a real player identity and separate player credential");

  const invalidCode = created.roomCode === "AAAAA" ? "BBBBB" : "AAAAA";
  const invalidCodeProbe = await openSocket(url.replace("http:", "ws:") + "/ws");
  sockets.push(invalidCodeProbe);
  const invalid = await send(invalidCodeProbe, "join-room", { roomCode: invalidCode, name: "Invalid" }, 30);
  assert.equal(invalid.ok, false);
  assert.match(invalid.error || "", /room code not found/i, "unknown room codes must be rejected");
  const players: WebSocket[] = [];
  const playerSessions: { playerId: string; token: string }[] = [];
  for (let index = 0; index < 7; index += 1) {
    const player = await openSocket(url.replace("http:", "ws:") + "/ws");
    sockets.push(player);
    players.push(player);
    const joined = await send(player, "join-room", { roomCode: created.roomCode, name: index === 0 ? "Test\u0000 Player 1" : "Test Player " + (index + 1) }, index + 2);
    assert.equal(joined.ok, true, "each of the seven additional players should join the Durable Object room");
    if (index === 0) assert.equal(joined.playerId.length > 0, true, "joined player should receive a session identity");
    playerSessions.push({ playerId: joined.playerId, token: joined.token });
    if (index === 0) {
      const duplicateNameSocket = await openSocket(url.replace("http:", "ws:") + "/ws");
      sockets.push(duplicateNameSocket);
      const duplicateName = await send(duplicateNameSocket, "join-room", {
        roomCode: created.roomCode, name: "testplayer1"
      }, 31);
      assert.equal(duplicateName.ok, false, "names that differ only by spaces and letter case must not duplicate a player");
      assert.match(duplicateName.error || "", /already in this room/i);
      const blankName = await send(duplicateNameSocket, "join-room", {
        roomCode: created.roomCode, name: "   "
      }, 32);
      assert.equal(blankName.ok, false, "blank player names must be rejected");
    }
  }
  const tv = await openSocket(url.replace("http:", "ws:") + "/ws");
  sockets.push(tv);
  const tvState = waitForEvent(tv, "state", (state) => state.phase === "lobby", "TV receives lobby state");
  const tvJoined = await send(tv, "join-tv", { roomCode: created.roomCode }, 60);
  assert.equal(tvJoined.ok, true, "a TV should join as a display-only viewer");
  const playerCannotKick = await send(players[0], "tv-kick-player", { roomCode: created.roomCode, playerId: playerSessions[6].playerId }, 63);
  assert.equal(playerCannotKick.ok, false, "a normal player must not be able to use TV moderation");
  assert.match(playerCannotKick.error || "", /TV display/i);
  const tvCloseAttempt = await send(tv, "tv-close-room", { roomCode: created.roomCode }, 64);
  assert.equal(tvCloseAttempt.ok, false, "the TV must not be able to close the room");
  const roomStillOpen = await send(tv, "join-tv", { roomCode: created.roomCode }, 65);
  assert.equal(roomStillOpen.ok, true, "read-only TV actions must leave the room available");
  const tvHostAttempt = await send(tv, "host-action", { roomCode: created.roomCode, token: created.token, action: "start" }, 61);
  assert.equal(tvHostAttempt.ok, false, "a TV viewer must never be allowed to control the show");
  const tvCannotClaimHostPlayer = await send(tv, "resume-player", { roomCode: created.roomCode, playerId: created.playerId, token: created.playerToken }, 62);
  assert.equal(tvCannotClaimHostPlayer.ok, false, "the host-player must reconnect through the host credential, not a player credential");
  await tvState;
  const extraPlayersDisconnected = waitForEvent(tv, "state", (state) => playerSessions.slice(3).every((session) => state.players.some((player: any) => player.id === session.playerId && !player.connected)), "extra capacity-test players disconnected");
  for (let index = 3; index < players.length; index += 1) players[index].close();
  await extraPlayersDisconnected;
  const fifth = await openSocket(url.replace("http:", "ws:") + "/ws");
  sockets.push(fifth);
  const rejected = await send(fifth, "join-room", { roomCode: created.roomCode, name: "Player Nine" }, 6);
  assert.equal(rejected.ok, false, "the Worker must reject a ninth player");

  const questionPromise = waitForEvent(players[0], "state", (state) => state.phase === "question", "initial question");
  const started = await send(host, "host-action", { roomCode: created.roomCode, token: created.token, action: "start-short" }, 7);
  assert.equal(started.ok, true);
  const questionState = await questionPromise;
  assert.ok(Number.isFinite(questionState.serverTime), "question state includes authoritative server time");
  assert.ok(questionState.question?.options?.length, "first Big Quiz question should have choices");
  assert.equal(questionState.players[0].name, "Host Player", "the host must also appear in the player list");
  assert.equal(questionState.players[1].name, "Test Player 1", "control characters must be removed from player names");
  assert.equal(questionState.players.length, 8, "the host counts toward the eight-player limit");
  assert.equal(questionState.question.answer, undefined, "correct answer must remain private");
  assert.equal(questionState.correctAnswer, null);
  tv.close();
  const tvReconnect = await openSocket(url.replace("http:", "ws:") + "/ws");
  sockets.push(tvReconnect);
  const tvReconnectStatePromise = waitForEvent(tvReconnect, "state", (state) => state.phase === "question", "TV restores the active question after reconnect");
  const tvRejoined = await send(tvReconnect, "join-tv", { roomCode: created.roomCode }, 63);
  assert.equal(tvRejoined.ok, true, "TV should be able to rejoin an active show");
  const tvReconnectState = await tvReconnectStatePromise;
  assert.equal(tvReconnectState.question.id, questionState.question.id, "TV reconnect should restore the same active question");
  assert.equal(tvReconnectState.question.answer, undefined, "TV reconnect must not expose the private answer");
  const tvReconnectHostAttempt = await send(tvReconnect, "host-action", { roomCode: created.roomCode, token: created.token, action: "pause" }, 64);
  assert.equal(tvReconnectHostAttempt.ok, false, "a reconnected TV must remain display-only");
  // A player who manually leaves can reclaim the same seat during the live question.
  const manualLeaver = await openSocket(url.replace("http:", "ws:") + "/ws");
  sockets.push(manualLeaver);
  const firstMidRoundResume = await send(manualLeaver, "resume-player", { roomCode: created.roomCode, playerId: playerSessions[6].playerId, token: playerSessions[6].token }, 66);
  assert.equal(firstMidRoundResume.ok, true, "a disconnected player can resume during a live question");
  const manualLeave = await send(manualLeaver, "leave-session", { roomCode: created.roomCode, playerId: playerSessions[6].playerId, role: "player" }, 67);
  assert.equal(manualLeave.ok, true, "a player may leave during a live question");
  const manualRejoinSocket = await openSocket(url.replace("http:", "ws:") + "/ws");
  sockets.push(manualRejoinSocket);
  const manualRejoinedState = waitForEvent(tvReconnect, "state", (state) => state.phase === "question" && state.players.some((player: any) => player.id === playerSessions[6].playerId && player.connected), "manual player rejoined during round");
  const manualRejoin = await send(manualRejoinSocket, "resume-player", { roomCode: created.roomCode, playerId: playerSessions[6].playerId, token: playerSessions[6].token }, 67);
  assert.equal(manualRejoin.ok, true, "a player who left manually can rejoin mid-round");
  await manualRejoinedState;
  const kickedEvent = waitForEvent(manualRejoinSocket, "player-kicked", (data) => data.playerId === playerSessions[6].playerId, "TV kick notification reaches removed player");
  const kickState = waitForEvent(tvReconnect, "state", (state) => !state.players.some((player: any) => player.id === playerSessions[6].playerId), "TV kick removes player from live room");
  const tvKick = await send(tvReconnect, "tv-kick-player", { roomCode: created.roomCode, playerId: playerSessions[6].playerId }, 68);
  assert.equal(tvKick.ok, true, "the connected TV may remove a player during a live round");
  await Promise.all([kickedEvent, kickState]);
  const kickedRejoinSocket = await openSocket(url.replace("http:", "ws:") + "/ws");
  sockets.push(kickedRejoinSocket);
  const kickedRejoin = await send(kickedRejoinSocket, "resume-player", { roomCode: created.roomCode, playerId: playerSessions[6].playerId, token: playerSessions[6].token }, 69);
  assert.equal(kickedRejoin.ok, false, "a removed player cannot reclaim their old seat");

  const bankQuestion = QUESTIONS.find((question) => question.id === questionState.question.id);
  assert.ok(bankQuestion, "the active question must exist in the curated bank");
  const correctAnswer = String(bankQuestion.answer);
  assert.ok(questionState.question.options.includes(correctAnswer), "the private answer must match one of the published options");
  const invalidChoice = await send(players[1], "submit-answer", {
    roomCode: created.roomCode,
    value: "definitely-not-an-option"
  }, 70);
  assert.equal(invalidChoice.ok, false, "the Worker must reject answers outside the published options");
  assert.match(invalidChoice.error || "", /listed answers/i);

  const unauthorizedHostAction = await send(players[0], "host-action", {
    roomCode: created.roomCode,
    token: created.token,
    action: "pause"
  }, 8);
  assert.equal(unauthorizedHostAction.ok, false, "a player socket must not be able to use the host token");

  // A dropped host can resume with its secret token; the active question stays paused until resumed.
  const hostDisconnected = waitForEvent(players[0], "host-disconnected", () => true);
  host.close();
  await hostDisconnected;
  let resumedHost = await openSocket(url.replace("http:", "ws:") + "/ws");
  sockets.push(resumedHost);
  const hostResumedEvent = waitForEvent(players[0], "host-reconnected", () => true);
  const hostStatePromise = waitForEvent(resumedHost, "state", (state) => state.phase === "question" && state.paused, "paused state after host reconnect");
  const hostResume = await send(resumedHost, "resume-host", { roomCode: created.roomCode, token: created.token }, 50);
  assert.equal(hostResume.ok, true, "host should resume using its session token");
  await hostResumedEvent;
  const hostState = await hostStatePromise;
  assert.equal(hostState.paused, true, "host reconnect must preserve the paused question");
  const unpausedState = waitForEvent(players[0], "state", (state) => state.phase === "question" && !state.paused, "resumed question after host reconnect");
  const resumed = await send(resumedHost, "host-action", { roomCode: created.roomCode, token: created.token, action: "resume" }, 51);
  assert.equal(resumed.ok, true);
  const activeQuestionState = await unpausedState;

  // Pausing freezes the remaining question time; waiting while paused must not consume it.
  const pausedAgainPromise = waitForEvent(resumedHost, "state", (state) => state.phase === "question" && state.paused, "question pauses");
  const pauseAgain = await send(resumedHost, "host-action", { roomCode: created.roomCode, token: created.token, action: "pause" }, 79);
  assert.equal(pauseAgain.ok, true);
  const pausedAgain = await pausedAgainPromise;
  const expectedRemainingMs = activeQuestionState.deadline - pausedAgain.serverTime;
  assert.ok(expectedRemainingMs > 0, "the question should have time remaining when paused");
  await delay(1200);
  const resumedAgainPromise = waitForEvent(resumedHost, "state", (state) => state.phase === "question" && !state.paused, "question resumes with its remaining time");
  const resumeAgain = await send(resumedHost, "host-action", { roomCode: created.roomCode, token: created.token, action: "resume" }, 80);
  assert.equal(resumeAgain.ok, true);
  const resumedAgain = await resumedAgainPromise;
  const restoredRemainingMs = resumedAgain.deadline - resumedAgain.serverTime;
  assert.ok(Math.abs(restoredRemainingMs - expectedRemainingMs) < 500, "time spent paused must not be deducted from the question timer");

  // A second host resume supersedes the still-open host socket. Its delayed
  // close must not pause the active show or emit a false host-disconnected.
  const oldHostClose = new Promise<CloseEvent>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Superseded host socket stayed open.")), 5000);
    resumedHost.addEventListener("close", (event) => { clearTimeout(timeout); resolve(event); }, { once: true });
  });
  const replacementHost = await openSocket(url.replace("http:", "ws:") + "/ws");
  sockets.push(replacementHost);
  const replacementHostState = waitForEvent(replacementHost, "state", (state) => state.phase === "question" && !state.paused, "replacement host state");
  const hostReplacement = await send(replacementHost, "resume-host", { roomCode: created.roomCode, token: created.token }, 75);
  assert.equal(hostReplacement.ok, true, "host should be able to resume on a replacement connection");
  const oldHostCloseEvent = await oldHostClose;
  assert.equal(oldHostCloseEvent.code, 4001, "the superseded host socket should close");
  const replacementHostStateSnapshot = await replacementHostState;
  assert.equal(replacementHostStateSnapshot.paused, false, "closing the old host socket must not pause the active show");
  resumedHost = replacementHost;

  // A dropped player can resume with its session token and retain the same identity.
  players[0].close();
  // Let the local Durable Object deliver its close callback before resuming on a fresh socket.
  await delay(150);
  const resumedPlayer = await openSocket(url.replace("http:", "ws:") + "/ws");
  sockets.push(resumedPlayer);
  const wrongPlayerToken = await send(resumedPlayer, "resume-player", {
    roomCode: created.roomCode,
    playerId: playerSessions[0].playerId,
    token: playerSessions[1].token
  }, 71);
  assert.equal(wrongPlayerToken.ok, false, "a different player session token must not resume this player");
  const playerReconnectedPromise = waitForEvent(resumedHost, "state", (state) => state.players.some((p: any) => p.id === playerSessions[0].playerId && p.connected), "player reconnected state");
  const playerResume = await send(resumedPlayer, "resume-player", {
    roomCode: created.roomCode,
    playerId: playerSessions[0].playerId,
    token: playerSessions[0].token
  }, 52);
  assert.equal(playerResume.ok, true, "player should resume using its session token");
  players[0] = resumedPlayer;
  const playerReconnected = await playerReconnectedPromise;
  assert.ok(playerReconnected.players.find((p: any) => p.id === playerSessions[0].playerId), "reconnected player should retain the same player ID");

  // A second reconnect must close the superseded socket without marking the
  // newly connected player offline when the old socket's close callback runs.
  const supersededClose = new Promise<CloseEvent>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Superseded player socket stayed open.")), 5000);
    resumedPlayer.addEventListener("close", (event) => { clearTimeout(timeout); resolve(event); }, { once: true });
  });
  const replacementPlayer = await openSocket(url.replace("http:", "ws:") + "/ws");
  sockets.push(replacementPlayer);
  const replacementConnected = waitForEvent(resumedHost, "state", (state) => state.players.some((p: any) => p.id === playerSessions[0].playerId && p.connected), "replacement player session");
  const replacementResume = await send(replacementPlayer, "resume-player", {
    roomCode: created.roomCode,
    playerId: playerSessions[0].playerId,
    token: playerSessions[0].token
  }, 74);
  assert.equal(replacementResume.ok, true, "the same player may resume on a replacement connection");
  const supersededEvent = await supersededClose;
  assert.equal(supersededEvent.code, 4001, "the old player connection should be closed as superseded");
  const replacementState = await replacementConnected;
  assert.equal(replacementState.players.find((p: any) => p.id === playerSessions[0].playerId)?.connected, true, "closing the old socket must not mark the replacement session offline");
  const sameSocketResume = await send(replacementPlayer, "resume-player", { roomCode: created.roomCode, playerId: playerSessions[0].playerId, token: playerSessions[0].token }, 81);
  assert.equal(sameSocketResume.ok, true, "repeating a resume on the active socket should be harmless");
  await delay(50);
  assert.equal(replacementPlayer.readyState, WebSocket.OPEN, "resuming on the same socket must not close that socket");
  players[0] = replacementPlayer;

  // Several phones can refresh together without losing their player seats or
  // disturbing the current question.
  const batchIds = [1, 2];
  const batchSockets = await Promise.all(batchIds.map(async (index) => {
    players[index].close();
    await delay(150);
    const socket = await openSocket(url.replace("http:", "ws:") + "/ws");
    sockets.push(socket);
    return socket;
  }));
  const batchState = waitForEvent(resumedHost, "state", (state) =>
    state.phase === "question" && batchIds.every((index) =>
      state.players.some((player: any) => player.id === playerSessions[index].playerId && player.connected)
    ), "all simultaneously refreshed players are reconnected");
  const batchResumes = await Promise.all(batchIds.map((index, offset) =>
    send(batchSockets[offset], "resume-player", {
      roomCode: created.roomCode,
      playerId: playerSessions[index].playerId,
      token: playerSessions[index].token
    }, 82 + index)
  ));
  assert.ok(batchResumes.every((result) => result.ok), "every player in a simultaneous reconnect batch should resume");
  const batchRestored = await batchState;
  assert.equal(batchRestored.phase, "question", "batch reconnect must not advance or reset the question");
  for (let offset = 0; offset < batchIds.length; offset += 1) players[batchIds[offset]] = batchSockets[offset];

  const privateStatePromise = waitForEvent(resumedHost, "state", (state) => state.phase === "question" && state.answersReceived === 1, "private first-answer state");
  const firstAnswer = await send(players[0], "submit-answer", {
    roomCode: created.roomCode,
    value: correctAnswer
  }, 10);
  assert.equal(firstAnswer.ok, true);
  // Several phones that have already locked answers can refresh together;
  // each must recover its own locked state without submitting twice.
  const secondLockedAnswer = await send(players[2], "submit-answer", {
    roomCode: created.roomCode,
    value: correctAnswer
  }, 83);
  assert.equal(secondLockedAnswer.ok, true, "a second player should be able to lock while another answer is already stored");
  players[0].close();
  players[2].close();
  await delay(150);
  const answeredPlayerSockets = await Promise.all([0, 2].map(async () => {
    const socket = await openSocket(url.replace("http:", "ws:") + "/ws");
    sockets.push(socket);
    return socket;
  }));
  const answeredIds = [0, 2];
  const lockedEvents = answeredPlayerSockets.map((socket, offset) =>
    waitForEvent(socket, "answer-locked", (data) => data.playerId === playerSessions[answeredIds[offset]].playerId, "restored answer lock after simultaneous reconnect")
  );
  const answeredResumes = await Promise.all(answeredIds.map((index, offset) =>
    send(answeredPlayerSockets[offset], "resume-player", {
      roomCode: created.roomCode,
      playerId: playerSessions[index].playerId,
      token: playerSessions[index].token
    }, 73 + index)
  ));
  assert.ok(answeredResumes.every((result) => result.ok), "both answered players should reconnect successfully");
  await Promise.all(lockedEvents);
  players[0] = answeredPlayerSockets[0];
  players[2] = answeredPlayerSockets[1];
  const duplicateAnswers = await Promise.all([0, 2].map((index) =>
    send(players[index], "submit-answer", { roomCode: created.roomCode, value: correctAnswer }, 85 + index)
  ));
  assert.ok(duplicateAnswers.every((result) => result.ok && result.alreadyLocked),
    "retries from both reconnected players must acknowledge their original locked answers");
  const privateState = await privateStatePromise;
  assert.equal(privateState.revealedAnswers, null);
  assert.equal(privateState.correctAnswer, null);

  // The host's own locked answer must be restored after a host-page refresh.
  const hostAnswerBeforeReconnect = await send(resumedHost, "submit-answer", { roomCode: created.roomCode, value: correctAnswer }, 76);
  assert.equal(hostAnswerBeforeReconnect.ok, true);
  const hostDisconnectedAfterAnswer = waitForEvent(players[0], "host-disconnected", () => true);
  resumedHost.close();
  await hostDisconnectedAfterAnswer;
  const answeredHostSocket = await openSocket(url.replace("http:", "ws:") + "/ws");
  sockets.push(answeredHostSocket);
  const hostAnswerLocked = waitForEvent(answeredHostSocket, "answer-locked", (data) => data.playerId === created.playerId, "restored host answer lock after reconnect");
  const hostResumeState = waitForEvent(answeredHostSocket, "state", (state) => state.phase === "question" && state.paused, "host question remains paused after answer restore");
  const hostResumeAfterAnswer = await send(answeredHostSocket, "resume-host", { roomCode: created.roomCode, token: created.token }, 77);
  assert.equal(hostResumeAfterAnswer.ok, true);
  await hostAnswerLocked;
  await hostResumeState;
  const hostResumeAction = await send(answeredHostSocket, "host-action", { roomCode: created.roomCode, token: created.token, action: "resume" }, 78);
  assert.equal(hostResumeAction.ok, true);
  await hostResumeState;
  resumedHost = answeredHostSocket;

  // A player who disconnects without answering must not hold the round open.
  // This player was disconnected before the show and rejoins during the question.
  const disconnectedPlayerId = playerSessions[3].playerId;

  // Two tabs can attempt to restore the same player at almost exactly the
  // same time. Only the latest socket may remain active; the superseded
  // connection must not be able to mark the replacement player offline.
  const concurrentResumes = await Promise.all([0, 1].map(async () => {
    const socket = await openSocket(url.replace("http:", "ws:") + "/ws");
    sockets.push(socket);
    return socket;
  }));
  const supersededConnection = Promise.race(concurrentResumes.map((socket) =>
    new Promise<WebSocket>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Concurrent resume did not supersede the older socket.")), 5000);
      socket.addEventListener("close", () => { clearTimeout(timeout); resolve(socket); }, { once: true });
    })
  ));
  const concurrentResults = await Promise.all(concurrentResumes.map((socket, index) =>
    send(socket, "resume-player", {
      roomCode: created.roomCode,
      playerId: disconnectedPlayerId,
      token: playerSessions[3].token
    }, 110 + index)
  ));
  assert.ok(concurrentResults.every((result) => result.ok), "both simultaneous valid resume requests should be acknowledged");
  const supersededSocket = await supersededConnection;
  const activeSocket = concurrentResumes.find((socket) => socket !== supersededSocket)!;
  await delay(50);
  assert.equal(supersededSocket.readyState, WebSocket.CLOSED, "one concurrent resume must supersede the other connection");
  assert.equal(activeSocket.readyState, WebSocket.OPEN, "the winning concurrent resume must remain connected");
  const replacementOnline = waitForEvent(resumedHost, "state", (state) =>
    state.phase === "question" && state.players.some((player: any) => player.id === disconnectedPlayerId && player.connected),
    "winning concurrent player resume remains online");
  const stableResume = await send(activeSocket, "resume-player", {
    roomCode: created.roomCode,
    playerId: disconnectedPlayerId,
    token: playerSessions[3].token
  }, 112);
  assert.equal(stableResume.ok, true, "the winning connection must remain valid after concurrent resumes settle");
  await replacementOnline;
  const finalOffline = waitForEvent(resumedHost, "state", (state) =>
    state.phase === "question" && state.players.some((player: any) => player.id === disconnectedPlayerId && !player.connected),
    "unanswered player disconnect is reflected after concurrent resume");
  activeSocket.close();
  await finalOffline;

  // The host and two connected players had already locked answers; the final connected player now submits.
  const revealPromise = waitForEvent(players[0], "state", (state) => state.phase === "reveal", "automatic reveal after all connected players answer");
  const lastConnectedAnswer = await send(players[1], "submit-answer", {
    roomCode: created.roomCode,
    value: correctAnswer
  }, 113);
  assert.equal(lastConnectedAnswer.ok, true);
  const finalState = await revealPromise;
  assert.equal(finalState.revealedAnswers?.length, 4, "all four submitted answers, including the host-player, should be revealed together");
  assert.ok(finalState.revealedAnswers?.every((answer: any) => answer.correct), "all connected players submitted the correct Big Quiz answer");
  const firstCorrect = finalState.revealedAnswers?.find((answer: any) => answer.playerId === playerSessions[0].playerId);
  const laterCorrect = finalState.revealedAnswers?.filter((answer: any) => answer.playerId !== playerSessions[0].playerId) || [];
  assert.ok(firstCorrect?.detail?.includes("FIRST CORRECT"), "the first player to answer correctly must receive the speed-bonus marker");
  assert.ok(firstCorrect.points > 100, "the first correct answer must earn more than the base award");
  assert.ok(laterCorrect.every((answer: any) => answer.points >= 100), "later correct answers earn at least the standard 100 points; random events may add more");
  assert.equal(finalState.players.find((player: any) => player.id === playerSessions[0].playerId)?.score, firstCorrect.points);
  assert.ok(finalState.players.filter((player: any) => player.connected && player.id !== playerSessions[0].playerId).every((player: any) => player.score >= 100), "server-side scoring should update every connected player's leaderboard score");
  assert.equal(finalState.players.find((player: any) => player.id === disconnectedPlayerId)?.score, 0, "a disconnected player who did not answer should not receive points");

  // The frame limit is measured in UTF-8 bytes, not JavaScript UTF-16 code units.
  const oversized = await openSocket(url.replace("http:", "ws:") + "/ws");
  sockets.push(oversized);
  const closed = new Promise<CloseEvent>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Oversized WebSocket frame was not closed.")), 5000);
    oversized.addEventListener("close", (event) => { clearTimeout(timeout); resolve(event); }, { once: true });
  });
  const oversizedPayload = JSON.stringify({ type: "event", event: "unknown", payload: { text: "😀".repeat(5000) }, id: 999 });
  assert.ok(oversizedPayload.length < 16_384, "test frame must fit the old UTF-16 code-unit limit");
  assert.ok(new TextEncoder().encode(oversizedPayload).byteLength > 16_384, "test frame must exceed the UTF-8 byte limit");
  oversized.send(oversizedPayload);
  const closeEvent = await closed;
  assert.equal(closeEvent.code, 1009, "oversized UTF-8 frames must be rejected");

  // Continue the same room through a complete Quick Show without exceeding
  // the per-IP join-attempt limit exercised above.
  const visitedRounds = new Set<string>([finalState.roundId]);
  const visitedQuestions = new Set<string>([finalState.question.id]);
  const firstNextPromise = waitForEvent(resumedHost, "state", (state) => state.phase === "question" || state.phase === "finished", "Quick Show second question");
  const firstNext = await send(resumedHost, "host-action", {
    roomCode: created.roomCode, token: created.token, action: "next"
  }, 100);
  assert.equal(firstNext.ok, true);
  let current = await firstNextPromise;
  let actionId = 101;
  while (current.phase === "question" && visitedQuestions.size <= 18) {
    assert.ok(current.question?.id, "each Quick Show question should have an ID");
    visitedQuestions.add(current.question.id);
    assert.ok(current.roundId);
    visitedRounds.add(current.roundId);
    const nextState = waitForEvent(resumedHost, "state", (state) => state.phase === "question" || state.phase === "finished", "Quick Show progression");
    const skipped = await send(resumedHost, "host-action", {
      roomCode: created.roomCode, token: created.token, action: "skip"
    }, actionId++);
    assert.equal(skipped.ok, true, "Quick Show skip failed at " + current.roundId + "/" + current.question?.id + " (client phase " + current.phase + "): " + skipped.error);
    const next = await send(resumedHost, "host-action", {
      roomCode: created.roomCode, token: created.token, action: "next"
    }, actionId++);
    assert.equal(next.ok, true);
    current = await nextState;
  }
  assert.equal(current.phase, "finished", "Quick Show should finish after all 18 questions");
  assert.equal(visitedQuestions.size, 18, "Quick Show should visit exactly 18 unique questions");
  assert.equal(visitedRounds.size, 6, "Quick Show must include all six rounds");
});


testCase("Worker allows shows to start with intermediate player counts", async (t) => {
  const build = spawnSync(process.execPath, ["node_modules/vite/bin/vite.js", "build"], { cwd: process.cwd(), encoding: "utf8" });
  assert.equal(build.status, 0, "Vite assets must build before Wrangler starts: " + build.stdout + build.stderr);
  const port = randomInt(52000, 60000);
  const url = `http://127.0.0.1:${port}`;
  const child: ChildProcess = spawn(process.execPath, [
    "node_modules/wrangler/bin/wrangler.js", "dev", "--local", "--ip", "127.0.0.1", "--port", String(port)
  ], { cwd: process.cwd(), env: { ...process.env, NO_COLOR: "1" }, stdio: ["ignore", "pipe", "pipe"] });
  const sockets: WebSocket[] = [];
  let output = "";
  child.stdout?.on("data", (chunk: Buffer) => { output += chunk.toString(); });
  child.stderr?.on("data", (chunk: Buffer) => { output += chunk.toString(); });
  t.after(() => {
    for (const socket of sockets) if (socket.readyState < WebSocket.CLOSING) socket.close();
    child.kill("SIGTERM");
  });

  let ready = false;
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline && !ready) {
    if (child.exitCode !== null) throw new Error("Wrangler dev exited early: " + output);
    try { ready = (await fetch(url + "/health")).ok; }
    catch { await delay(250); }
  }
  assert.equal(ready, true, "local Wrangler Worker should become healthy: " + output);

  let messageId = 1;
  const runRoom = async (count: number) => {
    const host = await openSocket(url.replace("http:", "ws:") + "/ws");
    sockets.push(host);
    const created = await send(host, "create-room", { name: `Host ${count}` }, messageId++);
    assert.equal(created.ok, true, `${count}-player room should be created`);
    for (let index = 1; index < count; index += 1) {
      const player = await openSocket(url.replace("http:", "ws:") + "/ws");
      sockets.push(player);
      const joined = await send(player, "join-room", { roomCode: created.roomCode, name: `Player ${count}-${index}` }, messageId++);
      assert.equal(joined.ok, true, `${count}-player room should accept player ${index + 1}`);
    }
    const question = waitForEvent(host, "state", (state) => state.phase === "question", `${count}-player show starts`);
    const started = await send(host, "host-action", {
      roomCode: created.roomCode, token: created.token, action: "start-short"
    }, messageId++);
    assert.equal(started.ok, true, `${count}-player show should start`);
    const state = await question;
    assert.equal(state.players.length, count, `show should start with exactly ${count} players`);
  };

  await runRoom(2);
  await runRoom(7);
});
