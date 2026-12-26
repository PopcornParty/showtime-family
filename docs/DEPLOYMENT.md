# Running and deploying SHOWTIME

## Local playtest

1. Install Node.js 20 or newer.
2. Clone this repository.
3. Run `npm install`.
4. Run `npm run dev`.
5. Find the PC's local IPv4 address (Windows: run `ipconfig` and use the IPv4 address for the active Wi-Fi/Ethernet adapter).
6. On the host-player phone, open `http://PC-LAN-IP:3000` (not `localhost`) and create a party. The phone becomes player one and controls the show. The Vite development server forwards live Socket.IO traffic to the game server.
7. Connect the other phones and TV device to the same Wi-Fi and open the same PC LAN address. Choose Join as player on player phones and TV display only on the TV, then enter the room code. The host phone displays a QR code for the TV link.
8. Allow Node.js through the Windows private-network firewall prompt if Windows asks.

The PC must remain awake and connected while the game is running. The host phone remains a normal player and can start/continue the game. This local mode is ideal for testing together in one home.

## Production hosting

The production target is one Cloudflare Worker serving both the Vite frontend and multiplayer WebSocket endpoint. A Durable Object named `ShowtimeHub` owns the live room state and persists snapshots between Worker activations. The older Express + Socket.IO server remains the local-development path.

GitHub Pages alone cannot host the multiplayer backend because it only serves static files.

## Cloudflare Workers deployment

The Cloudflare deployment uses a single Durable Object named `ShowtimeHub` to coordinate room state and native browser WebSockets. The Worker also serves the Vite frontend from its static assets binding.

In the Cloudflare Git-connected Worker build settings use:

- Production branch: `main`
- Root directory: `/`
- Build command: `npm run build`
- Deploy command: `npm run deploy`
- Build output directory: leave blank (Wrangler reads `dist` from `wrangler.toml`)
- Environment variables: none required for the initial deployment

Do not create the `ROOMS` binding manually in the dashboard. The binding, `ShowtimeHub` class and first Durable Object migration are declared in `wrangler.toml`; Wrangler applies them during deployment. Keep the Worker name aligned with the `name` field in that file (`showtime-family`).

The browser uses `/ws` on the same origin for its WebSocket connection. The `/health` endpoint performs a readiness check against the `ShowtimeHub` Durable Object and returns HTTP 503 if the Durable Object cannot respond; a successful response confirms the Worker can reach its realtime coordinator. The existing Express/Socket.IO server remains available for local development; Cloudflare production uses the Worker implementation.

The Durable Object stores room snapshots in its persistent storage and schedules question deadlines, mystery clues and room expiry with alarms. A single named Durable Object coordinates all rooms in this initial deployment. This is a practical first deployment architecture; it should be load-tested before large public use.
