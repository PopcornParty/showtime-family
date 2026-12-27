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


/** Normalise harmless differences in Mystery Box answers without accepting unrelated guesses. */
export function normaliseMysteryAnswer(value: string): string {
  const words = value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
  while (words.length && /^(a|an|the)$/.test(words[0])) words.shift();
  return words.map((word) => {
    if (word.length > 4 && word.endsWith("ies")) return word.slice(0, -3) + "y";
    if (/(ches|shes|xes|zes|sses)$/.test(word)) return word.slice(0, -2);
    if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
    return word;
  }).join(" ");
}

export function mysteryAnswerMatches(submitted: string, expected: string, variants: readonly string[] = []): boolean {
  const guess = normaliseMysteryAnswer(submitted);
  if (!guess) return false;
  return [expected, ...variants].some((answer) => {
    const normalised = normaliseMysteryAnswer(answer);
    return normalised === guess || normalised.replace(/\s/g, "") === guess.replace(/\s/g, "");
  });
}

/** A deadline is closed at the exact boundary, not only after the timer callback runs. */
export function answerDeadlinePassed(deadline: number | null, now: number): boolean {
  return deadline !== null && now >= deadline;
}
