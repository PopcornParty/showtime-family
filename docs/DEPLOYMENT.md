# Running and deploying SHOWTIME

## Local playtest

1. Install Node.js 20 or newer.
2. Clone this repository.
3. Run `npm install`.
4. Run `npm run dev`.
5. Find the PC's local IPv4 address (Windows: run `ipconfig` and use the IPv4 address for the active Wi-Fi/Ethernet adapter).
6. On the host PC, open `http://PC-LAN-IP:3000` (not `localhost`) and select HOST A SHOW. The Vite development server forwards live Socket.IO traffic to the game server.
7. Connect phones to the same Wi-Fi and open the join link shown on the TV, or enter the five-character room code at the same address. The host can copy the join link directly.
8. Allow Node.js through the Windows private-network firewall prompt if Windows asks.

The PC must remain awake and connected while the game is running. This local mode is ideal for testing together in one home.

## Production hosting

The frontend and multiplayer server are separate deployables. The frontend is a Vite static build (`npm run build`, output folder `dist`). The backend is the Node process started by `npm start`; it needs a persistent service with WebSocket support. GitHub Pages is only a static host and cannot run the Socket.IO server.

For a production frontend, set `VITE_SERVER_URL` to the public HTTPS origin of the backend before building. For the backend, set `NODE_ENV=production`, `CLIENT_ORIGIN` to the exact public frontend origin (multiple origins may be comma-separated), and `PORT` to the platform-provided port. Configure both origins to use HTTPS/WSS. Do not leave wildcard CORS enabled on a public deployment.

## Current limitation

The first implementation keeps room state in server memory. If the server restarts, active rooms end. A public family release still needs durable room storage, robust host takeover, browser/integration tests, and real-device testing before being treated as production-ready. Server-side token hashing, player reconnect credentials, event rate limits, payload size limits, room expiry and production origin restrictions are now implemented.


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

The browser uses `/ws` on the same origin for its WebSocket connection. The `/health` endpoint provides a basic runtime check. The existing Express/Socket.IO server remains available for local development; Cloudflare production uses the Worker implementation.

The Durable Object stores room snapshots in its persistent storage and schedules question deadlines, mystery clues and room expiry with alarms. A single named Durable Object coordinates all rooms in this initial deployment. This is a practical first deployment architecture; it should be load-tested before large public use.
