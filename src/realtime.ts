import { io } from "socket.io-client";

type Handler = (...args: any[]) => void;

class WorkerSocket {
  connected = false;
  private ws: WebSocket | null = null;
  private listeners = new Map<string, Set<Handler>>();
  private callbacks = new Map<number, Handler>();
  private nextId = 1;
  private retry = 500;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;

  constructor() { this.connect(); }

  on(event: string, handler: Handler) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(handler);
    return this;
  }

  off(event: string, handler?: Handler) {
    if (!handler) this.listeners.delete(event);
    else this.listeners.get(event)?.delete(handler);
    return this;
  }

  emit(event: string, payload?: unknown, callback?: Handler) {
    const id = callback ? this.nextId++ : undefined;
    if (callback && id !== undefined) this.callbacks.set(id, callback);
    const message = JSON.stringify({ type: "event", event, payload: payload ?? {}, id });
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(message);
    else if (callback && id !== undefined) {
      this.callbacks.delete(id);
      callback({ ok: false, error: "Not connected. Please wait for reconnection." });
    }
    return this;
  }

  disconnect() {
    this.closed = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.connected = false;
    try { this.ws?.close(1000, "Session closed"); } catch { /* Already closed. */ }
    return this;
  }

  private dispatch(event: string, data?: unknown) {
    for (const handler of this.listeners.get(event) || []) handler(data);
  }

  private connect() {
    if (this.closed) return;
    const protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${location.host}/ws`);
    this.ws = ws;
    ws.addEventListener("open", () => {
      this.connected = true;
      this.retry = 500;
      ws.send(JSON.stringify({ type: "ready" }));
      this.dispatch("connect");
    });
    ws.addEventListener("message", (event) => {
      try {
        const message = JSON.parse(String(event.data));
        if (message.type === "ack" && typeof message.id === "number") {
          const callback = this.callbacks.get(message.id);
          if (callback) { this.callbacks.delete(message.id); callback(message.data); }
        } else if (message.type === "event" && typeof message.event === "string") {
          this.dispatch(message.event, message.data);
        }
      } catch { /* Ignore malformed server messages. */ }
    });
    ws.addEventListener("close", (event) => {
      const wasConnected = this.connected;
      this.connected = false;
      if (wasConnected) this.dispatch("disconnect");
      this.callbacks.clear();
      // A 4001 close means another tab has deliberately resumed this player session.
      // Do not reconnect the old tab and create a takeover/reconnect loop.
      if (event.code === 4001) { this.closed = true; this.dispatch("session-taken-over"); return; }
      if (this.closed || this.retryTimer) return;
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        this.connect();
      }, this.retry);
      this.retry = Math.min(this.retry * 2, 10000);
    });
    ws.addEventListener("error", () => ws.close());
  }
}

export function createRealtimeClient(): any {
  if (import.meta.env.DEV) {
    const protocol = location.protocol === "https:" ? "https:" : "http:";
    return io(`${protocol}//${location.hostname}:4000`, { reconnection: true });
  }
  return new WorkerSocket();
}
