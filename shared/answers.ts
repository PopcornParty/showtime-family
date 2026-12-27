export type ConnectedPlayer = { id: string; connected: boolean };
export type SubmittedAnswer = { playerId: string };

/** Returns true only when at least one player is connected and every connected player has answered. */
export function allConnectedPlayersAnswered(
  players: readonly ConnectedPlayer[],
  answers: Iterable<SubmittedAnswer>
): boolean {
  const connected = players.filter((player) => player.connected);
  if (connected.length === 0) return false;
  const answeredIds = new Set(Array.from(answers, (answer) => answer.playerId));
  return connected.every((player) => answeredIds.has(player.id));
}

/** Counts locked answers belonging to currently connected players only. */
export function countConnectedAnswers(
  players: readonly ConnectedPlayer[],
  answers: Iterable<SubmittedAnswer>
): number {
  const answeredIds = new Set(Array.from(answers, (answer) => answer.playerId));
  return players.reduce((count, player) => count + (player.connected && answeredIds.has(player.id) ? 1 : 0), 0);
}


/** Mystery-box answers are intentionally exact: wording and capitalisation must match. */
export function mysteryAnswerMatches(submitted: string, expected: string): boolean {
  return submitted === expected;
}
