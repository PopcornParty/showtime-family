# SHOWTIME

A group game-show experience for friends, families, parties and other groups with a host-player phone, up to seven other private phone controllers, and a read-only TV display.

## Status

The current build includes a responsive host display and phone controllers, all six round types, 440 curated questions, Full, Group Mix, Quick Show, Blitz, Party Mix, Brain Battle, Herd Mentality, Mystery Marathon and custom show modes, shuffled question sets, reconnect credentials, server-side scoring, and poll vote breakdowns. Local development uses Node.js + Socket.IO; the Cloudflare production runtime uses a Durable Object and native WebSockets.

GitHub Actions runs type-checking, unit tests, local and Cloudflare multiplayer integration tests, a production frontend build, and a Wrangler Worker dry-run. See `docs/DEVICE_SETUP.md` for connecting the host-player phone, other phones and TV, and `docs/DEPLOYMENT.md` for Cloudflare deployment settings.

## Group demo

For a simple group play-through, follow [the group demo guide](docs/FAMILY_DEMO.md). It covers setup, Quick Show, troubleshooting and the final hands-on device checklist.

**Readiness:** GitHub Actions runs type-checking, the automated test suite, the production build and a Cloudflare deployment dry-run. A live deployment and physical iPhone/Android/TV browser checks still need confirmation; a parent or guardian must manage the Cloudflare deployment.

## Privacy

Answers are kept in private server-side room state and included in Cloudflare Durable Object snapshots so active rooms can recover; answer values are not written to application logs or analytics. Other players receive only the answer count until reveal. See [the privacy notes](docs/PRIVACY.md) for the exact boundaries and limitations.

## Run locally

```bash
npm install
npm run dev
```

For a local multiplayer test, open `http://PC-LAN-IP:3000` on the host-player phone, other phones and TV device. Create the room on the host phone; all devices must be on the same Wi-Fi.

## Game modes

- Full Show: all 440 curated questions across the six rounds.
- Group Mix: a shuffled 75% selection (332 questions) across all six rounds.
- Quick Show: three randomly selected questions per round (18 questions total).
- Blitz: 24 random questions from across the bank.
- Party Mix: 36 random questions from across the bank.
- Brain Battle: knowledge, estimation, comparisons and final-round questions, without polls or Mystery Box.
- Herd Mentality: majority-vote polls only.
- Mystery Marathon: clue-based Mystery Box questions only.
- Speed Run: 30 random questions with a maximum 12-second timer.
- Spotlight Quiz: Big Quiz knowledge questions only.
- Estimation Showdown: Closest Wins number questions only.
- This or That: Higher or Lower comparisons only.
- Final Showdown: confidence-scored final-round questions only.
- Custom Show: choose which rounds to include and set a question count from 6 to 120.
- Question order is shuffled once at the start and stays fixed for that room.
- Polls reveal the vote distribution; tied top choices share the win. First-correct bonuses only apply when a question has an objectively correct answer. Every player can use one Double Up or Score Swipe power per show.

The original 202 question records are kept intact; 238 additional questions live in a separate question file, bringing the curated bank to 440 unique questions: 87 Big Quiz, 71 Closest Wins, 72 Higher or Lower, 80 Prediction Room, 66 Mystery Box, and 64 Final Showdown. Group Mix selects 332 questions; Quick Show selects 18. The Prediction Room includes 59 Herd Mentality polls plus 12 original family polls (71 opinion polls available in Herd Mentality mode), with a mix of funny, everyday and opinion-based prompts. Correct answers earn a 50-point first-correct bonus. Golden Question, Lightning Fingers and Crowd Favourite appear occasionally, with restrained scoring effects so knowledge and good decisions remain more important than luck. Mystery Box accepts harmless case, punctuation, article, spacing and singular/plural variations.
 
## Build

```bash
npm run build
npm test
```

## Project plan

See `docs/` for the full implementation specification and roadmap.
