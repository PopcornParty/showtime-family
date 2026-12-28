// Deployment marker: this entry point serves /health, /ws and the built app through one Worker.
import { ROUNDS, roundQuestions, buildQuestionSets } from "../shared/questions";
import { allConnectedPlayersAnswered, countConnectedAnswers, mysteryAnswerMatches, answerDeadlinePassed } from "../shared/answers";
import type { GameState, Player, Question } from "../shared/types";
import { closestWinsPoints, summarizePoll, selectSpecialEvent, hasObjectiveAnswer, scoreAnswer, scoreSwipeAmount } from "../shared/scoring";
import { shuffleWith } from "../shared/shuffle";

export interface Env {
  ROOMS: DurableObjectNamespace<ShowtimeHub>;
  ASSETS: Fetcher;
}

type Answer = { playerId: string; value: string; power?: "double-up" | "score-swipe" | null };
type Room = {
  code: string; hostSocketId: string; hostPlayerId: string; tokenHash: string;
  playerTokens: Record<string, string>; playerSockets: Record<string, string>;
  questionSets: Question[][]; players: Player[]; phase: GameState["phase"];
  ri: number; qi: number; q: Question | null; answers: Answer[];
  revealed: GameState["revealedAnswers"]; deadline: number | null;
  paused: boolean; remaining: number; clueIndex: number;
  pollWinner: string | null; pollResults: { option: string; count: number }[] | null; specialEvent: GameState["specialEvent"];
  lastActivity: number; nextClueAt: number | null;
};
type ClientMessage = { type: "event"; event: string; payload?: any; id?: number } | { type: "ready" };

const colours = ["#F3B94F", "#65B8E8", "#E88B9C", "#8BCB9A", "#B69AE8", "#F09A62", "#65C9BE", "#D58BBF"];
const clean = (value: string) => value.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
const code = () => { const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; const bytes = crypto.getRandomValues(new Uint8Array(5)); return [...bytes].map((value) => alphabet[value % alphabet.length]).join(""); };
const hash = async (value: string) => {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
};
const object = (value: unknown): Record<string, any> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/ws") {
      const origin = request.headers.get("Origin");
      if (origin && origin !== url.origin) return new Response("Origin not allowed", { status: 403 });
      if (request.headers.get("Upgrade") !== "websocket") return new Response("WebSocket upgrade required", { status: 426 });
      const id = env.ROOMS.idFromName("showtime-global");
      return env.ROOMS.get(id).fetch(request);
    }
    if (url.pathname === "/health") {
      try {
        const id = env.ROOMS.idFromName("showtime-global");
        const response = await env.ROOMS.get(id).fetch(new Request(new URL("/internal-health", request.url)));
        if (!response.ok) throw new Error("Durable Object health check failed");
        return Response.json({ ok: true, service: "showtime", runtime: "cloudflare-durable-objects", durableObject: "ready" });
      } catch {
        return Response.json({ ok: false, service: "showtime", runtime: "cloudflare-durable-objects", durableObject: "unavailable" }, { status: 503 });
      }
    }
    return env.ASSETS.fetch(request);
  }
};

export class ShowtimeHub {
  private rooms = new Map<string, Room>();
  private limiter = new Map<string, { count: number; resetAt: number }>();
  private ready: Promise<void>;

  constructor(private state: DurableObjectState, private env: Env) {
    this.ready = state.blockConcurrencyWhile(async () => {
      const saved = await state.storage.get<Record<string, Room>>("rooms");
      if (saved) this.rooms = new Map(Object.entries(saved));
    });
  }

  async fetch(request: Request): Promise<Response> {
    await this.ready;
    if (new URL(request.url).pathname === "/internal-health") {
      return Response.json({ ok: true, activeRooms: this.rooms.size });
    }
    if (request.headers.get("Upgrade") !== "websocket") return new Response("WebSocket upgrade required", { status: 426 });
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    this.state.acceptWebSocket(server);
    server.serializeAttachment({ socketId: crypto.randomUUID(), ip: request.headers.get("cf-connecting-ip") || "unknown", roomCode: null, playerId: null });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    await this.ready;
    const rawText = typeof raw === "string" ? raw : new TextDecoder().decode(raw);
    if (new TextEncoder().encode(rawText).byteLength > 16_384) { try { ws.close(1009, "Message too large"); } catch {} return; }
    let message: ClientMessage;
    try { message = JSON.parse(rawText) as ClientMessage; }
    catch { return; }
    if (message.type === "ready") return;
    if (message.type !== "event" || typeof message.event !== "string" || (message.id !== undefined && (!Number.isSafeInteger(message.id) || message.id < 0))) return;
    const attachment = (ws.deserializeAttachment() || {}) as { socketId: string; ip?: string; roomCode?: string | null; playerId?: string | null; viewer?: boolean };
    const payload = object(message.payload);
    const ack = (data: unknown) => {
      if (message.id !== undefined) ws.send(JSON.stringify({ type: "ack", id: message.id, data }));
    };
    const emit = (event: string, data: unknown) => ws.send(JSON.stringify({ type: "event", event, data }));

    if (message.event === "create-room") {
      if (!this.allow(attachment.ip || attachment.socketId, "create-room", 5, 60000)) return ack({ ok: false, error: "Too many room requests. Try again shortly." });
      const hostName = (typeof payload.name === "string" ? payload.name : "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 18);
      if (!hostName) return ack({ ok: false, error: "Choose your player name first." });
      let roomCode = code(); while (this.rooms.has(roomCode)) roomCode = code();
      const token = crypto.randomUUID(), playerToken = crypto.randomUUID(), hostPlayerId = crypto.randomUUID();
      const hostPlayer: Player = { id: hostPlayerId, name: hostName, color: colours[0], score: 0, connected: true };
      const room: Room = {
        code: roomCode, hostSocketId: attachment.socketId, hostPlayerId, tokenHash: await hash(token),
        playerTokens: { [hostPlayerId]: await hash(playerToken) }, playerSockets: { [hostPlayerId]: attachment.socketId },
        questionSets: [], players: [hostPlayer], phase: "lobby",
        ri: 0, qi: 0, q: null, answers: [], revealed: null, deadline: null, paused: false,
        remaining: 0, clueIndex: 0, pollWinner: null, pollResults: null, specialEvent: null,
        lastActivity: Date.now(), nextClueAt: null
      };
      this.rooms.set(roomCode, room);
      ws.serializeAttachment({ ...attachment, roomCode, playerId: hostPlayerId, viewer: false });
      ack({ ok: true, roomCode, token, playerId: hostPlayerId, playerToken, name: hostName }); this.broadcast(room); await this.persist(); await this.schedule();
      return;
    }

    if (message.event === "resume-host") {
      const roomCode = String(payload.roomCode || "").toUpperCase();
      const room = this.rooms.get(roomCode);
      if (!this.allow(attachment.ip || attachment.socketId, "resume-host", 20, 60000)) return ack({ ok: false, error: "Too many reconnect attempts. Try again shortly." });
      if (!room || room.tokenHash !== await hash(String(payload.token || ""))) return ack({ ok: false, error: "Host session expired." });
      const previousSocketId = room.hostSocketId;
      room.hostSocketId = attachment.socketId;
      room.playerSockets[room.hostPlayerId] = attachment.socketId;
      const hostPlayer = room.players.find((player) => player.id === room.hostPlayerId);
      if (hostPlayer) hostPlayer.connected = true;
      ws.serializeAttachment({ ...attachment, roomCode, playerId: room.hostPlayerId, viewer: false });
      this.closePreviousSocket(roomCode, previousSocketId, room.hostPlayerId, attachment.socketId);
      this.broadcastEvent(roomCode, "host-reconnected", null);
      ack({ ok: true }); this.broadcast(room);
      if (room.answers.some((answer) => answer.playerId === room.hostPlayerId)) emit("answer-locked", { playerId: room.hostPlayerId });
      await this.touch(room); return;
    }

    if (message.event === "resume-player") {
      const roomCode = String(payload.roomCode || "").toUpperCase();
      const room = this.rooms.get(roomCode);
      const playerId = String(payload.playerId || "");
      const player = room?.players.find((p) => p.id === playerId);
      if (!this.allow(attachment.ip || attachment.socketId, "resume-player", 20, 60000)) return ack({ ok: false, error: "Too many reconnect attempts. Try again shortly." });
      if (!room || playerId === room.hostPlayerId || !player || room.playerTokens[playerId] !== await hash(String(payload.token || ""))) return ack({ ok: false, error: "Player session expired. Use the host session for the host-player." });
      const previousSocketId = room.playerSockets[playerId];
      room.playerSockets[playerId] = attachment.socketId; player.connected = true;
      ws.serializeAttachment({ ...attachment, roomCode, playerId });
      this.closePreviousSocket(roomCode, previousSocketId, playerId, attachment.socketId);
      ack({ ok: true }); this.broadcast(room); if (room.answers.some((answer) => answer.playerId === playerId)) emit("answer-locked", { playerId }); await this.touch(room); return;
    }

    if (message.event === "join-room" && !this.allow(attachment.ip || attachment.socketId, "join-room", 12, 60000)) return ack({ ok: false, error: "Too many join attempts. Try again shortly." });
    if (message.event === "submit-answer" && !this.allow(attachment.playerId || attachment.socketId, "submit-answer", 30, 60000)) return ack({ ok: false, error: "Too many answer attempts. Try again shortly." });
    const roomCode = String(payload.roomCode || "").toUpperCase();
    const room = this.rooms.get(roomCode);
    if (!room) return ack({ ok: false, error: message.event === "join-room" ? "Room code not found." : "Room not found." });

    if (message.event === "tv-close-room") {
      return ack({ ok: false, error: "The TV is display-only. Use the host phone to manage the show." });
    }

    if (message.event === "join-tv") {
      if (!room) return ack({ ok: false, error: "Room code not found." });
      ws.serializeAttachment({ ...attachment, roomCode, playerId: null, viewer: true });
      ack({ ok: true, roomCode }); this.broadcast(room); await this.touch(room); return;
    }

    if (message.event === "leave-tv") {
      if (attachment.playerId !== null || attachment.roomCode !== roomCode) return ack({ ok: false, error: "This TV display session is not active." });
      ws.serializeAttachment({ ...attachment, roomCode: null, playerId: null, viewer: false });
      ack({ ok: true }); await this.touch(room); return;
    }

    if (message.event === "join-room") {
      if (room.phase !== "lobby") return ack({ ok: false, error: "The show has already started." });
      if (room.players.length >= 8) return ack({ ok: false, error: "This room already has eight players." });
      const name = (typeof payload.name === "string" ? payload.name : "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 18);
      if (!name) return ack({ ok: false, error: "Enter a name." });
      if (room.players.some((player) => clean(player.name) === clean(name))) return ack({ ok: false, error: "That name is already in this room. Use REJOIN YOUR ROOM if this is your existing player." });
      const player: Player = { id: crypto.randomUUID(), name, color: colours[room.players.length], score: 0, connected: true };
      const token = crypto.randomUUID();
      room.players.push(player); room.playerTokens[player.id] = await hash(token);
      room.playerSockets[player.id] = attachment.socketId;
      ws.serializeAttachment({ ...attachment, roomCode, playerId: player.id });
      ack({ ok: true, playerId: player.id, token }); this.broadcast(room); await this.touch(room); return;
    }

    if (message.event === "leave-session" || message.event === "leave-room") {
      const role = String(payload.role || "player");
      const playerId = String(payload.playerId || "");
      if (role === "host") {
        if (room.hostSocketId !== attachment.socketId || room.tokenHash !== await hash(String(payload.token || "")) || playerId !== room.hostPlayerId) {
          return ack({ ok: false, error: "This host session cannot leave the room." });
        }
        room.hostSocketId = "";
        delete room.playerSockets[room.hostPlayerId];
        const hostPlayer = room.players.find((player) => player.id === room.hostPlayerId);
        if (hostPlayer) hostPlayer.connected = false;
        ws.serializeAttachment({ ...attachment, roomCode: null, playerId: null });
      } else {
        if (!playerId || playerId === room.hostPlayerId || attachment.playerId !== playerId || room.playerSockets[playerId] !== attachment.socketId) {
          return ack({ ok: false, error: "This player session cannot leave the room." });
        }
        delete room.playerSockets[playerId];
        const player = room.players.find((item) => item.id === playerId);
        if (player) player.connected = false;
        ws.serializeAttachment({ ...attachment, roomCode: null, playerId: null });
      }
      this.broadcast(room);
      await this.touch(room);
      ack({ ok: true });
      return;
    }

    if (message.event === "tv-kick-player") {
      if (!attachment.viewer || attachment.roomCode !== roomCode) return ack({ ok: false, error: "Only the connected TV display can remove players." });
      if (!this.allow(attachment.socketId, "tv-kick-player", 20, 60000)) return ack({ ok: false, error: "Too many player removals. Try again shortly." });
      const playerId = String(payload.playerId || "");
      const player = room.players.find((item) => item.id === playerId);
      if (!player || playerId === room.hostPlayerId) return ack({ ok: false, error: "That player cannot be removed." });
      const playerSocketId = room.playerSockets[playerId];
      if (playerSocketId) this.sendSocketEvent(playerSocketId, "player-kicked", { playerId });
      delete room.playerSockets[playerId]; delete room.playerTokens[playerId];
      room.players = room.players.filter((item) => item.id !== playerId);
      room.answers = room.answers.filter((answer) => answer.playerId !== playerId);
      room.revealed = room.revealed?.filter((answer) => answer.playerId !== playerId) ?? null;
      this.broadcast(room);
      if (room.phase === "question" && allConnectedPlayersAnswered(room.players, room.answers)) this.reveal(room);
      await this.touch(room); ack({ ok: true }); return;
    }

    if (message.event === "tv-close-room") {
      return ack({ ok: false, error: "The TV cannot close the room." });
    }

    if (message.event === "host-action") {
      if (!this.allow(attachment.ip || attachment.socketId, "host-action", 60, 60000)) return ack({ ok: false, error: "Too many host actions. Try again shortly." });
      if (room.hostSocketId !== attachment.socketId || room.tokenHash !== await hash(String(payload.token || ""))) return ack({ ok: false, error: "Host permission required." });
      const action = String(payload.action || "");
      if (["start", "start-short", "start-medium", "start-herd", "start-mystery", "start-brain", "start-blitz", "start-party", "start-custom", "start-speed", "start-spotlight", "start-estimation", "start-comparison", "start-final"].includes(action) && room.phase === "lobby" && room.players.length) {
        room.ri = 0; room.qi = 0;
        room.questionSets = buildQuestionSets(action === "start" ? "start" : action, {
          rounds: Array.isArray(payload.settings?.rounds) ? payload.settings.rounds.map(String) : undefined,
          questionCount: Number(payload.settings?.questionCount) || 30
        });
        this.ask(room);
      } else if (action === "reveal") this.reveal(room);
      else if (action === "next" && room.phase === "reveal") { room.qi++; this.ask(room); }
      else if (action === "pause" && room.phase === "question" && !room.paused) {
        room.remaining = Math.max(0, (room.deadline || Date.now()) - Date.now());
        room.paused = true; room.deadline = null; room.nextClueAt = null;
      } else if (action === "resume" && room.phase === "question" && room.paused) {
        room.paused = false; room.deadline = Date.now() + room.remaining;
        room.nextClueAt = room.q?.type === "mystery" && room.clueIndex < 2 ? Date.now() + 15000 : null;
      } else if (action === "skip" && (room.phase === "question" || room.phase === "reveal")) {
        room.phase = "reveal"; room.deadline = null; room.nextClueAt = null; room.revealed = [];
      } else if (action === "end") {
        room.phase = "finished"; room.q = null; room.deadline = null; room.nextClueAt = null;
      } else return ack({ ok: false, error: "Action unavailable in phase: " + room.phase });
      this.broadcast(room); await this.touch(room); ack({ ok: true }); return;
    }

    if (message.event === "submit-answer") {
      const playerId = attachment.playerId || "";
      const player = room.players.find((p) => p.id === playerId);
      if (!player || room.playerSockets[playerId] !== attachment.socketId || room.phase !== "question" || room.paused) return ack({ ok: false, error: "Answers are closed." });
      if (room.answers.some((a) => a.playerId === playerId)) return ack({ ok: true, alreadyLocked: true });
      if (answerDeadlinePassed(room.deadline, Date.now())) { this.reveal(room); return ack({ ok: false, error: "Time is up." }); }
      const raw = String(payload.value || "").slice(0, 120), q = room.q;
      if (!raw.trim() || !q) return ack({ ok: false, error: "Choose an answer first." });
      const selected = raw.split("|")[0];
      if (q.type === "number" && !Number.isFinite(Number(raw))) return ack({ ok: false, error: "Enter a valid number." });
      if (q.type !== "number" && q.type !== "mystery" && !q.options?.includes(selected)) return ack({ ok: false, error: "Choose one of the listed answers." });
      if (q.type === "confidence") {
        const confidence = Number(raw.split("|")[1] || 1);
        if (!Number.isInteger(confidence) || confidence < 1 || confidence > 3) return ack({ ok: false, error: "Choose a valid confidence level." });
      }
      const power = payload.power === "double-up" || payload.power === "score-swipe" ? payload.power : null;
      if (power && player.powerUsed) return ack({ ok: false, error: "Your once-per-game power has already been used." });
      if (power) player.powerUsed = true;
      const value = q.type === "mystery" ? String(room.clueIndex + 1) + "|" + raw : raw;
      room.answers.push({ playerId, value, power });
      ack({ ok: true }); this.broadcast(room);
      // A disconnected player must not hold the round open indefinitely.
      // Their existing locked answer is still retained if they answered before disconnecting.
      if (allConnectedPlayersAnswered(room.players, room.answers)) this.reveal(room);
      await this.touch(room); return;
    }
    ack({ ok: false, error: "Unknown event." });
  }

  async webSocketClose(ws: WebSocket): Promise<void> { await this.disconnect(ws); }
  async webSocketError(ws: WebSocket): Promise<void> { await this.disconnect(ws); }

  async alarm(): Promise<void> {
    await this.ready;
    const now = Date.now();
    for (const [code, room] of this.rooms) {
      if (now - room.lastActivity > 30 * 60 * 1000) {
        this.rooms.delete(code); this.broadcastEvent(code, "room-expired", null); continue;
      }
      if (room.phase === "question" && !room.paused && room.deadline && now >= room.deadline) this.reveal(room);
      else if (room.phase === "question" && !room.paused && room.nextClueAt && now >= room.nextClueAt && room.clueIndex < 2) {
        room.clueIndex++; room.nextClueAt = room.clueIndex < 2 ? now + 15000 : null; this.broadcast(room);
      }
    }
    await this.persist(); await this.schedule();
  }

  private async disconnect(ws: WebSocket) {
    await this.ready;
    const a = (ws.deserializeAttachment() || {}) as { socketId?: string; ip?: string; roomCode?: string | null; playerId?: string | null };
    if (!a.roomCode) return;
    const room = this.rooms.get(a.roomCode); if (!room) return;
    if (a.playerId && room.playerSockets[a.playerId] === a.socketId) {
      delete room.playerSockets[a.playerId];
      const player = room.players.find((p) => p.id === a.playerId); if (player) player.connected = false;
      this.broadcast(room);
    }
    if (room.hostSocketId === a.socketId) {
      if (room.phase === "question" && !room.paused) {
        room.remaining = Math.max(0, (room.deadline || Date.now()) - Date.now());
        room.paused = true; room.deadline = null; room.nextClueAt = null;
      }
      this.broadcastEvent(room.code, "host-disconnected", null); this.broadcast(room);
    } else if (a.playerId && room.phase === "question" && !room.paused) {
      const connectedPlayers = room.players.filter((player) => player.connected);
      if (connectedPlayers.length > 0 && connectedPlayers.every((player) => room.answers.some((answer) => answer.playerId === player.id))) {
        this.reveal(room);
      }
    }
    await this.touch(room);
  }

  private closePreviousSocket(roomCode: string, previousSocketId: string | undefined, playerId: string | null, currentSocketId: string) {
    if (!previousSocketId || previousSocketId === currentSocketId) return;
    for (const socket of this.state.getWebSockets()) {
      const attachment = (socket.deserializeAttachment() || {}) as { socketId?: string; roomCode?: string | null; playerId?: string | null };
      if (attachment.roomCode === roomCode && attachment.socketId === previousSocketId && attachment.playerId === playerId && socket.readyState === WebSocket.OPEN) {
        try { socket.close(4001, "Session resumed on another connection"); } catch {}
      }
    }
  }

  private allow(key: string, event: string, limit: number, windowMs: number): boolean {
    const id = key + ":" + event, now = Date.now();
    if (this.limiter.size > 1000) {
      for (const [entry, bucket] of this.limiter) if (now >= bucket.resetAt) this.limiter.delete(entry);
      while (this.limiter.size > 1000) this.limiter.delete(this.limiter.keys().next().value!);
    }
    let bucket = this.limiter.get(id);
    if (!bucket || now >= bucket.resetAt) { bucket = { count: 0, resetAt: now + windowMs }; this.limiter.set(id, bucket); }
    if (bucket.count >= limit) return false;
    bucket.count++; return true;
  }

  private stateOf(room: Room): GameState {
    const q = room.q;
    return {
      roomCode: room.code, phase: room.phase, specialEvent: room.specialEvent ?? null, players: room.players.map((p) => ({ ...p, powerUsed: !!p.powerUsed, isHost: p.id === room.hostPlayerId })),
      roundIndex: room.ri, activeRoundIndex: room.questionSets.slice(0, room.ri).filter((set) => set.length > 0).length, totalRounds: room.questionSets.filter((set) => set.length > 0).length, questionIndex: room.qi, roundId: q?.roundId ?? null, serverTime: Date.now(),
      question: q ? { id: q.id, roundId: q.roundId, category: q.category, prompt: q.prompt, type: q.type,
        options: q.options, timeLimit: q.timeLimit, sliderMax: q.sliderMax, clues: q.clues?.slice(0, room.phase === "reveal" ? 3 : room.clueIndex + 1), unit: q.unit } : null,
      answersReceived: countConnectedAnswers(room.players, room.answers), deadline: room.deadline, paused: room.paused,
      clueIndex: room.clueIndex, revealedAnswers: room.revealed, correctAnswer: room.phase === "reveal" ? (room.pollWinner || q?.answer || null) : null,
      pollResults: room.phase === "reveal" ? room.pollResults : null,
      explanation: room.phase === "reveal" ? (q?.explanation ?? null) : null
    };
  }

  private broadcast(room: Room) {
    room.lastActivity = Date.now();
    this.broadcastEvent(room.code, "state", this.stateOf(room));
  }
  private sendSocketEvent(socketId: string, event: string, data: unknown) {
    for (const ws of this.state.getWebSockets()) {
      const attachment = (ws.deserializeAttachment() || {}) as { socketId?: string; roomCode?: string | null; playerId?: string | null; viewer?: boolean };
      if (attachment.socketId === socketId && ws.readyState === WebSocket.OPEN) {
        try { ws.send(JSON.stringify({ type: "event", event, data })); } catch {}
        ws.serializeAttachment({ ...attachment, roomCode: null, playerId: null, viewer: false });
        return;
      }
    }
  }
  private broadcastEvent(roomCode: string, event: string, data: unknown) {
    for (const ws of this.state.getWebSockets()) {
      const a = (ws.deserializeAttachment() || {}) as { roomCode?: string | null };
      if (a.roomCode === roomCode && ws.readyState === WebSocket.OPEN) {
        try { ws.send(JSON.stringify({ type: "event", event, data })); } catch {}
      }
    }
  }
  private reveal(room: Room) {
    if (room.phase !== "question" || !room.q) return;
    room.phase = "reveal"; room.deadline = null; room.nextClueAt = null;
    const q = room.q, list = room.answers;
    let out: NonNullable<GameState["revealedAnswers"]> = [];
    if (q.roundId === "closest-wins") {
      const rank = list.map((a) => ({ ...a, distance: Math.abs(Number(a.value) - Number(q.answer)) })).sort((a, b) => a.distance - b.distance);
      const points = closestWinsPoints(rank.map((a) => a.distance));
      out = rank.map((a, i) => {
        const first = rank.findIndex((item) => item.distance === a.distance);
        const tied = rank.filter((item) => item.distance === a.distance).length > 1;
        const place = first + 1, ordinal = place === 1 ? "1st" : place === 2 ? "2nd" : place === 3 ? "3rd" : place + "th";
        return { playerId: a.playerId, value: a.value, correct: a.distance === 0, points: points[i] ?? 0,
          detail: ordinal + " closest · " + a.distance + " " + (q.unit || "away") + (tied ? " · shared place" : "") };
      });
    } else if (q.roundId === "mystery-box") {
      out = list.map((a) => {
        const bits = a.value.split("|"), guess = bits.slice(1).join("|");
        const ok = mysteryAnswerMatches(guess, String(q.answer), q.answerVariants || []);
        const points = ok ? ([200, 150, 100][Number(bits[0]) - 1] ?? 100) : 0;
        const clue = Math.min(3, Math.max(1, Number(bits[0]) || 1));
        return { playerId: a.playerId, value: guess, correct: ok, points,
          detail: ok ? "Solved on clue " + clue + " · " + points + " point clue bonus" : "Not quite · answer submitted on clue " + clue };
      });
    } else {
      const poll = q.roundId === "prediction-room" && !q.answer;
      let winners: string[] = [];
      if (poll) {
        const summary = summarizePoll(list.map((a) => a.value.split("|")[0]));
        winners = summary.winners; room.pollWinner = winners.join(" / "); room.pollResults = summary.distribution;
      }
      out = list.map((a) => {
        const bits = a.value.split("|");
        const ok = poll ? winners.includes(bits[0]) : clean(bits[0]) === clean(String(q.answer));
        const confidence = Number(bits[1] || 1);
        const points = ok ? (q.roundId === "final-showdown" ? [100, 150, 200][confidence - 1] : 100) : 0;
        const detail = poll ? (ok ? "Top family vote · shared winners score" : "Not among the most popular votes")
          : q.roundId === "final-showdown" ? (ok ? (["Low", "Medium", "High"][confidence - 1] || "Low") + " confidence · " + ([1, 1.5, 2][confidence - 1] || 1) + "× points" : "Incorrect answer · no points")
          : (ok ? "Correct answer · 100 points" : "Incorrect answer · no points");
        return { playerId: a.playerId, value: bits[0], correct: ok, points, detail };
      });
    }
    const firstCorrectId = q.roundId === "prediction-room" && !q.answer ? null : list.find((answer) => out.some((result) => result.playerId === answer.playerId && result.correct))?.playerId;
    for (const result of out) {
      const answer = list.find((item) => item.playerId === result.playerId);
      const base = result.points, event = room.specialEvent;
      const scored = scoreAnswer(base, result.detail || "Correct", result.playerId === firstCorrectId, event, answer?.power ?? null);
      result.points = scored.points;
      result.detail = scored.detail;
      const player = room.players.find((p) => p.id === result.playerId);
      if (player && answer?.power === "score-swipe" && base > 0) {
        const leader = room.players.filter((p) => p.id !== player.id).sort((a, b) => b.score - a.score)[0];
        const stolen = leader ? scoreSwipeAmount(leader.score) : 0;
        if (leader && stolen > 0) { leader.score -= stolen; result.points += stolen; result.detail = (result.detail || "") + " · SCORE SWIPE +" + stolen + " from " + leader.name; }
        else { result.points += 50; result.detail = (result.detail || "") + " · SCORE SWIPE +50 bonus"; }
      }
      if (player) player.score += result.points;
    }
    room.revealed = out; this.broadcast(room);
  }
  private ask(room: Room) {
    const round = ROUNDS[room.ri];
    if (!round) { room.phase = "finished"; room.q = null; room.deadline = null; room.nextClueAt = null; this.broadcast(room); return; }
    const questions = room.questionSets[room.ri] ?? roundQuestions(round.id);
    if (room.qi >= questions.length) { room.ri++; room.qi = 0; this.ask(room); return; }
    room.q = questions[room.qi]; room.answers = []; room.revealed = null; room.pollWinner = null; room.pollResults = null; room.specialEvent = hasObjectiveAnswer(room.q) ? selectSpecialEvent(Math.random(), Math.random()) : null;
    room.clueIndex = 0; room.phase = "question"; room.paused = false;
    room.deadline = Date.now() + room.q.timeLimit * 1000;
    room.nextClueAt = room.q.type === "mystery" ? Date.now() + 15000 : null;
    this.broadcast(room);
  }
  private async touch(room: Room) { room.lastActivity = Date.now(); await this.persist(); await this.schedule(); }
  private async persist() {
    await this.state.storage.put("rooms", Object.fromEntries(this.rooms));
  }
  private async schedule() {
    const now = Date.now(); let next = Infinity;
    for (const room of this.rooms.values()) {
      next = Math.min(next, room.lastActivity + 30 * 60 * 1000);
      if (room.phase === "question" && !room.paused && room.deadline) next = Math.min(next, room.deadline);
      if (room.phase === "question" && !room.paused && room.nextClueAt) next = Math.min(next, room.nextClueAt);
    }
    if (Number.isFinite(next)) await this.state.storage.setAlarm(Math.max(now + 1000, next));
    else await this.state.storage.deleteAlarm();
  }
}
