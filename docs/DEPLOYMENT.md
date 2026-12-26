# Running and deploying SHOWTIME

## Local playtest

1. Install Node.js 20 or newer.
2. Clone this repository.
3. Run `npm install`.
4. Run `npm run dev`.
5. On the host PC, open `http://localhost:3000` and select HOST A SHOW.
6. Find the PC's local IPv4 address (Windows: run `ipconfig` and use the IPv4 address for the active Wi-Fi/Ethernet adapter).
7. Connect phones to the same Wi-Fi and open `http://PC-LAN-IP:3000/?join=ROOMCODE` or scan the QR code on the TV.
8. Allow Node.js through the Windows private-network firewall prompt if Windows asks.

The PC must remain awake and connected while the game is running. This local mode is ideal for testing together in one home.

## Production hosting

The frontend and multiplayer server are separate deployables. The frontend is a Vite static build (`npm run build`, output folder `dist`). The backend is the Node process started by `npm start`; it needs a persistent service with WebSocket support. GitHub Pages is only a static host and cannot run the Socket.IO server.

For a production frontend, set `VITE_SERVER_URL` to the public HTTPS origin of the backend before building. For the backend, set `CLIENT_ORIGIN` to the exact public frontend origin and `PORT` to the platform-provided port. Configure both origins to use HTTPS/WSS. Do not leave wildcard CORS enabled on a public deployment.

## Current limitation

The first implementation keeps room state in server memory. If the server restarts, active rooms end. A public family release should add room expiry, persistent storage, robust host reconnection and rate limiting before being treated as production-ready.
