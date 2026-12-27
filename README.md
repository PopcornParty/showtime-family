# SHOWTIME

A group game-show experience for friends, families, parties and other groups with a host-player phone, up to seven other private phone controllers, and a read-only TV display.

## Status

The current build includes a responsive host display and phone controllers, all six round types, 338 curated questions, Full, Family Mix, Quick Show, Blitz, Party Mix, Brain Battle, Herd Mentality, Mystery Marathon and custom show modes, shuffled question sets, reconnect credentials, server-side scoring, and poll vote breakdowns. Local development uses Node.js + Socket.IO; the Cloudflare production runtime uses a Durable Object and native WebSockets.

GitHub Actions runs type-checking, unit tests, local and Cloudflare multiplayer integration tests, a production frontend build, and a Wrangler Worker dry-run. See `docs/DEVICE_SETUP.md` for connecting the host-player phone, other phones and TV, and `docs/DEPLOYMENT.md` for Cloudflare deployment settings.

## Family demo

For a simple family play-through, follow [the family demo guide](docs/FAMILY_DEMO.md). It covers setup, Quick Show, troubleshooting and the final hands-on device checklist.

**Readiness:** GitHub Actions runs type-checking, the automated test suite, the production build and a Cloudflare deployment dry-run. A successful run on the latest changes, a live deployment and physical iPhone/Android/TV browser checks still need confirmation; a parent or guardian must manage the Cloudflare deployment.

## Privacy

Answers stay in server memory during a round and are not written to application logs or a database. Other players receive only the answer count until reveal. See [the privacy notes](docs/PRIVACY.md) for the exact boundaries and limitations.

## Run locally

```bash
npm install
npm run dev
```

For a local multiplayer test, open `http://PC-LAN-IP:3000` on the host-player phone, other phones and TV device. Create the room on the host phone; all devices must be on the same Wi-Fi.

## Game modes

- Full Show: all 338 curated questions across the six rounds.
- Family Mix: a shuffled 75% selection (257 questions) across all six rounds.
- Quick Show: three randomly selected questions per round (18 questions total).\n- Blitz: 24 random questions from across the bank.\n- Party Mix: 36 random questions from across the bank.\n- Brain Battle: knowledge, estimation, comparisons and final-round questions, without polls or Mystery Box.\n- Herd Mentality: majority-vote polls only.\n- Mystery Marathon: clue-based Mystery Box questions only.\n- Custom Show: choose which rounds to include and set a question count from 6 to 120.
- Question order is shuffled once at the start and stays fixed for that room.
- Family polls reveal the vote distribution; tied top choices share the win. First correct answers earn a speed bonus, random special events can change scoring, and every player can use one Double Up or Score Swipe power per show.

The curated question bank contains exactly 202 unique questions: 44 Big Quiz, 33 Closest Wins, 34 Higher or Lower, 37 Prediction Room, 28 Mystery Box, and 26 Final Showdown. Family Mix selects about 75% (153 questions); Quick Show selects 18. The Prediction Room now includes 16 Herd Mentality-style family polls. Correct answers earn a 50-point first-correct bonus; occasional Golden Question, Lightning Fingers and Crowd Favourite events add small twists. Event frequency and bonuses are deliberately limited so knowledge and good decisions remain more important than luck. Every player has one Double Up or Score Swipe power per show. Mystery Box accepts case, article and singular/plural variations.

## Build

```bash
npm run build
npm test
```

## Project plan

See `docs/` for the full implementation specification and roadmap.
