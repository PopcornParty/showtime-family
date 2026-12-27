# SHOWTIME family demo guide

This is the short run sheet for showing SHOWTIME to your family.

## Before everyone gathers

The live SHOWTIME URL has passed an initial family smoke test: the LG TV browser, host and two additional players reached the first Quick Show round and completed its three questions. The full eight-player setup, portrait layout and complete six-round show should still be tested on the actual family devices.

A parent or guardian should manage the Cloudflare account and deployment. Open the same HTTPS Worker URL on every device. Devices can be on different Wi-Fi networks, but each needs internet access.

## Set up the room

1. On the host phone, open the deployed SHOWTIME URL.
2. Choose **Create party · Play & host**, enter a first name or nickname, and create the room.
3. Keep this phone open. It is both the host controller and player one.
4. On the TV browser, open the same URL, choose **TV display only**, enter the five-character room code and connect.
5. On each other phone, open the URL, choose **Join as player**, enter the room code and a first name or nickname.
6. Keep player phones in portrait orientation. The room supports up to eight players total, including the host.

The TV is a display only. It does not count as a player and cannot control the game.

## First family demonstration

- Start with **Quick Show**. It selects three questions from each of the six rounds (18 questions total), so it is a shorter first run.
- The host answers on the host phone just like everyone else.
- Everyone reads the question on the TV and submits privately on their own phone.
- Answers reveal when all connected players have answered, or when that question's timer expires.
- Use the host phone to pause/resume or continue after a reveal.
- The final screen shows the scores and champion.

Once the short run works on every device, try **Full Show** for all 202 questions.

## Quick troubleshooting

- **Room code not found:** check that every device is using the exact same deployed URL and current room code.
- **TV joined as a player:** return to the home screen and choose **TV display only**. Do not use the player join option on the TV.
- **A phone reconnects:** leave the page open briefly; its saved room session should reconnect. If the host reconnects mid-question, the question remains paused until the host resumes.
- **A device cannot connect:** check its internet connection and reload the deployed URL. Keep the host phone online throughout the show.
- **The show has expired:** create a new room and have everyone rejoin.

## Family privacy

Use first names or nicknames only. No account or personal details are needed. Answers are kept private from other players until reveal. Avoid sharing screenshots that show private answers or room details outside your family.

## Final hands-on checklist

Before calling the eight-player update fully family-night ready, test one Quick Show with the actual devices you intend to use:

- [ ] Host iPhone Safari: create room, submit an answer, pause/resume, continue.
- [ ] Up to seven additional phones: join successfully, so eight players including the host are present.
- [ ] At least one other phone: join, answer a multiple-choice question and a numeric estimate.
- [ ] Keep player phones in portrait orientation; check that the controller stays readable if a phone is accidentally rotated.
- [ ] TV browser: join as display only and follow a question, reveal and leaderboard.
- [ ] Confirm the host appears in the player list and scores.
- [ ] Confirm the TV has no game-control buttons and is not counted as a player.
- [ ] Refresh the TV during a question and confirm it reconnects.
- [ ] Refresh the host during a question and confirm the game pauses and resumes safely.
- [ ] Finish Quick Show and check the final leaderboard.

The automated test suite cannot replace this real-device run. If anything behaves unexpectedly, note the device/browser and what screen you were on.
