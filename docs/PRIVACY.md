# SHOWTIME privacy and answer handling

## During a live round

- A submitted answer is held in the active room's authoritative server-side state.
- The Cloudflare production runtime saves room snapshots in Cloudflare Durable Object storage so a room can recover if its Worker instance is suspended or restarted. These snapshots include submitted answers while a round is in progress.
- The server sends the room only the number of answers received while the question is open.
- The question payload omits the correct answer and explanation until reveal.
- Individual submitted answers and scoring details are sent to the room only when the round is revealed.
- Application code does not write answer values, room tokens, or player credentials to application logs or analytics.
- Room snapshots are deleted when a room expires after 30 minutes without activity. The local Node development server continues to hold room state in process memory only.

## GitHub and deployment logs

GitHub Actions runs automated tests and builds. It does not receive live room traffic. Successful test output reports test results, not players' live answers. Do not add answer values, room tokens, or player credentials to workflow output, issue comments, screenshots, or public bug reports.

## Important limits

This is privacy-conscious handling, not end-to-end encryption. The server operator and Cloudflare's hosting infrastructure process the room data needed to run the show. Anyone with access to the relevant Cloudflare account or operational infrastructure may have access to stored room data. Answers are hidden from other players until reveal, but they are not secret from the service operator.

For a private family session, share the room code only with the people invited. Do not put real names or sensitive personal information into player names.
