import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "./index";

const healthyEnv = {
  ROOMS: {
    idFromName: (name: string) => name,
    get: () => ({ fetch: async (request: Request) => {
      assert.equal(new URL(request.url).pathname, "/internal-health");
      return Response.json({ ok: true, activeRooms: 0 });
    } })
  }
} as never;

test("Worker health endpoint verifies the Durable Object runtime", async () => {
  const response = await worker.fetch(new Request("https://showtime.example/health"), healthyEnv);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true,
    service: "showtime",
    runtime: "cloudflare-durable-objects",
    durableObject: "ready"
  });
});

test("Worker health endpoint reports unavailable when the Durable Object cannot respond", async () => {
  const unavailableEnv = {
    ROOMS: {
      idFromName: () => "showtime-global",
      get: () => ({ fetch: async () => { throw new Error("unavailable"); } })
    }
  } as never;
  const response = await worker.fetch(new Request("https://showtime.example/health"), unavailableEnv);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    ok: false,
    service: "showtime",
    runtime: "cloudflare-durable-objects",
    durableObject: "unavailable"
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
