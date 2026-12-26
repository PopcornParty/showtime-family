# SHOWTIME architecture

The browser application is React + TypeScript, built with Vite. The authoritative multiplayer service is Node.js + Express + Socket.IO. Shared game types and the curated question bank live in shared/ and are imported by both browser and server.

## Local development

Run npm install, then npm run dev. The web client listens on port 3000 and the Socket.IO server on port 4000. Open the host screen on the computer. Phones on the same Wi-Fi can open the computer's LAN address on port 3000.

## Production

Deploy the Node server to a persistent Node host with WebSocket support and deploy the Vite dist folder to a static host. Set VITE_SERVER_URL to the server HTTPS origin at build time. Configure CLIENT_ORIGIN to the exact frontend origin before public launch. GitHub Pages alone cannot run the authoritative multiplayer server.

## Trust boundaries

The server owns room membership, answer locking, timers, correctness and points. Clients never send a score. Correct answers and other players' answers are withheld until reveal. Host actions require the current host socket and a random room token. Host and player reconnect credentials are stored as SHA-256 hashes on the server; player reconnects require a separate private token, not just a player ID. Socket events have per-client rate limits, and inbound Socket.IO payloads are capped at 16 KB. Production browser origins are restricted to the comma-separated CLIENT_ORIGIN allowlist.

## Planned hardening

Add rate limiting, room expiry, durable storage, host reconnection/takeover, a first-party QR generator, automated unit and browser tests, and production origin restrictions before a public release.

## Show selection

The host can start a Full Show or a Quick Show. Quick Show takes three server-shuffled questions from each round. Each room's question set is fixed when the host starts, so reconnects do not change the order. Family poll reveals include the response distribution; tied top choices share the points.
