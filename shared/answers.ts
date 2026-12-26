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
