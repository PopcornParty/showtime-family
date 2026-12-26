# SHOWTIME

A family game-show experience with one shared TV/PC host display and four private phone controllers.

## Status

The first implementation milestone establishes the complete responsive app shell, host lobby, phone joining flow, and a local playable show engine. The production multiplayer server is a separate deployment target and is documented in `docs/ARCHITECTURE.md`.

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` on the host device. For a same-network phone test, use the host computer's LAN address and port 3000.

## Build

```bash
npm run build
```

## Project plan

See `docs/` for the full implementation specification and roadmap.
