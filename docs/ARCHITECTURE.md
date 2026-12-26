# SHOWTIME architecture

The browser application is React + TypeScript, built with Vite. Local development uses Node.js + Express + Socket.IO; production uses a Cloudflare Worker with a Durable Object and native WebSockets. Shared game types and the curated question bank live in shared/ and are imported by both runtimes.

## Local development

Run npm install, then npm run dev. The web client listens on port 3000 and the local Socket.IO server on port 4000. Create a party on a host-player phone, join player phones, and connect the TV as a read-only viewer. All local devices must use the PC's LAN address and same Wi-Fi.

## Production

Deploy the Node server to a persistent Node host with WebSocket support and deploy the Vite dist folder to a static host. Set VITE_SERVER_URL to the server HTTPS origin at build time. Configure CLIENT_ORIGIN to the exact frontend origin before public launch. GitHub Pages alone cannot run the authoritative multiplayer server.

## Trust boundaries

The server owns room membership, answer locking, timers, correctness and points. Clients never send a score. Correct answers and other players' answers are withheld until reveal. Host actions require the current host socket and a random room token. Host and player reconnect credentials are stored as SHA-256 hashes on the server; player reconnects require a separate private token, not just a player ID. Socket events have per-client rate limits, and inbound Socket.IO payloads are capped at 16 KB. Production browser origins are restricted to the comma-separated CLIENT_ORIGIN allowlist.

## Planned hardening

Add rate limiting, room expiry, durable storage, host reconnection/takeover, a first-party QR generator, automated unit and browser tests, and production origin restrictions before a public release.

## Show selection

The host-player creates the room on their phone, participates as a normal player, and controls Start, pause/resume, reveal and Continue. The TV joins as a read-only viewer and cannot control the room. Other phones join as players. Quick Show takes three server-shuffled questions from each round. Each room's question set is fixed when the host starts, so reconnects do not change the order. Family poll reveals include the response distribution; tied top choices share the points.
