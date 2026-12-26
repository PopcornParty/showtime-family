import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "./index";

test("Worker health endpoint reports the Durable Objects runtime", async () => {
  const response = await worker.fetch(new Request("https://showtime.example/health"), {} as never);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true,
    service: "showtime",
    runtime: "cloudflare-durable-objects"
  });
});

test("Worker rejects cross-origin WebSocket connections", async () => {
  const request = new Request("https://showtime.example/ws", {
    headers: {
      Upgrade: "websocket",
      Origin: "https://attacker.example"
    }
  });
  const response = await worker.fetch(request, {} as never);
  assert.equal(response.status, 403);
});

test("Worker requires a WebSocket upgrade on the realtime route", async () => {
  const request = new Request("https://showtime.example/ws");
  const response = await worker.fetch(request, {} as never);
  assert.equal(response.status, 426);
});
