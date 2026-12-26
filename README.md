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

## Game modes

- Full Show: all curated questions across the six rounds.
- Quick Show: three randomly selected questions per round (18 questions total).
- Question order is shuffled once at the start and stays fixed for that room.
- Family polls reveal the vote distribution; tied top choices share the win.

The curated question bank meets the project plan minimums: 24 Big Quiz, 15 Closest Wins, 18 Higher or Lower, 12 Prediction Room, 12 Mystery Box, and 12 Final Showdown questions (93 total).

## Build

```bash
npm run build
npm test
```

## Project plan

See `docs/` for the full implementation specification and roadmap.
