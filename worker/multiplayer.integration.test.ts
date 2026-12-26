import assert from "node:assert/strict";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomInt } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import testCase from "node:test";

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

function waitForEvent(socket: WebSocket, event: string, predicate: (data: any) => boolean): Promise<any> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.removeEventListener("message", onMessage);
      reject(new Error("Timed out waiting for Worker event: " + event));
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

  const host = await openSocket(url.replace("http:", "ws:") + "/ws");
  sockets.push(host);
  const created = await send(host, "create-room", {}, 1);
  assert.equal(created.ok, true, "host should create a room");
  const player = await openSocket(url.replace("http:", "ws:") + "/ws");
  sockets.push(player);
  const joined = await send(player, "join-room", { roomCode: created.roomCode, name: "Test Player" }, 2);
  assert.equal(joined.ok, true, "player should join the Durable Object room");

  const questionPromise = waitForEvent(player, "state", (state) => state.phase === "question");
  const started = await send(host, "host-action", { roomCode: created.roomCode, token: created.token, action: "start" }, 3);
  assert.equal(started.ok, true);
  const questionState = await questionPromise;
  assert.ok(questionState.question?.options?.length, "first Big Quiz question should have choices");
  assert.equal(questionState.question.answer, undefined, "correct answer must remain private");
  assert.equal(questionState.correctAnswer, null);

  const privateStatePromise = waitForEvent(host, "state", (state) => state.phase === "question" && state.answersReceived === 1);
  const submitted = await send(player, "submit-answer", { roomCode: created.roomCode, value: questionState.question.options[0] }, 4);
  assert.equal(submitted.ok, true);
  const privateState = await privateStatePromise;
  assert.equal(privateState.revealedAnswers, null);
  assert.equal(privateState.correctAnswer, null);

  const revealPromise = waitForEvent(player, "state", (state) => state.phase === "reveal");
  const revealed = await send(host, "host-action", { roomCode: created.roomCode, token: created.token, action: "reveal" }, 5);
  assert.equal(revealed.ok, true);
  const finalState = await revealPromise;
  assert.ok(finalState.revealedAnswers?.length, "answer details should appear after reveal");
});
