# SHOWTIME privacy and answer handling

## During a live round

- A submitted answer is held in the active room's server memory.
- The server sends the room only the number of answers received while the question is open.
- The question payload omits the correct answer and explanation until reveal.
- Individual submitted answers and scoring details are sent to the room only when the round is revealed.
- Answers are not written to files, a database, analytics, or application logs by this codebase.
- The server's normal startup message contains no player or answer information.

## GitHub and deployment logs

GitHub Actions runs automated tests and builds. It does not receive live room traffic. Successful test output reports test results, not players' live answers. Do not add answer values, room tokens, or player credentials to workflow output, issue comments, screenshots, or public bug reports.

## Important limits

This is privacy-conscious handling, not end-to-end encryption. The server operator can technically inspect answers while they are held in server memory. Anyone with access to the server process or its hosting account may also have operational access. The current in-memory design loses active rooms when the server restarts.

For a private family session, share the room code only with the people invited. Do not put real names or sensitive personal information into player names.
