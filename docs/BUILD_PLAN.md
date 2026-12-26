# SHOWTIME implementation plan

The product is a family game show for four individual players. A PC connected to the TV is the shared presentation and host screen. Each person uses a private phone controller. No accounts, forced teams or elimination.

## Rounds

1. THE BIG QUIZ: eight general-knowledge multiple-choice questions, 100 points each.
2. CLOSEST WINS: numerical estimates, ranked 200/150/100/50 by closeness.
3. HIGHER OR LOWER: six two-choice comparisons, 100 points per correct answer.
4. THE PREDICTION ROOM: factual predictions and clearly labelled family opinion polls.
5. MYSTERY BOX: three clues; early correct guesses earn 200/150/100.
6. FINAL SHOWDOWN: three questions; correct answers earn 100/150/200 for low/medium/high confidence.

## Implemented in first milestone

- TV-first host interface and responsive portrait phone controller.
- Room creation, five-character room code, QR join link and four-player limit.
- Real-time state synchronisation using Socket.IO.
- Private answer collection and server-authoritative scoring/reveal.
- All six round types and starter question content.
- Host start, pause, resume, reveal, skip, next and end controls.
- Live scoreboard and final winner screen.

## Remaining before full release

- Automated unit, integration and end-to-end tests.
- Reconnect identity restoration and host recovery.
- Room expiry and persistence strategy.
- Self-hosted QR generation and strict production CORS.
- Expanded reviewed question packs to target 24 quiz, 15 closest, 18 higher/lower, 12 prediction, 12 mystery and 12 final prompts.
- Real-device playtesting on iPhone, Android and a 1080p TV.