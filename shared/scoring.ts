export function closestWinsPoints(distances: number[]): number[] {
  const rankPoints = [200, 150, 100, 50];
  const result = new Array<number>(distances.length);
  let start = 0;

  while (start < distances.length) {
    let end = start + 1;
    while (end < distances.length && distances[end] === distances[start]) end += 1;

    const groupPoints = rankPoints.slice(start, end);
    const points = groupPoints.length
      ? Math.round(groupPoints.reduce((sum, value) => sum + value, 0) / groupPoints.length)
      : 0;

    for (let index = start; index < end; index += 1) result[index] = points;
    start = end;
  }

  return result;
}

export function summarizePoll(answers: string[]): {
  winners: string[];
  distribution: { option: string; count: number }[];
} {
  const counts = new Map<string, number>();
  for (const answer of answers) counts.set(answer, (counts.get(answer) ?? 0) + 1);
  const distribution = [...counts.entries()]
    .map(([option, count]) => ({ option, count }))
    .sort((a, b) => b.count - a.count || a.option.localeCompare(b.option));
  const highest = distribution[0]?.count ?? 0;
  return {
    winners: distribution.filter((item) => item.count === highest).map((item) => item.option),
    distribution
  };
}


export function hasObjectiveAnswer(question: { roundId: string; answer: string | number }): boolean {
  return !(question.roundId === "prediction-room" && String(question.answer).trim() === "");
}

export type SpecialEvent = {
  id: "golden" | "lightning" | "crowd";
  title: string;
  description: string;
  multiplier: number;
  correctBonus: number;
  firstCorrectBonus: number;
};

/** A special event appears on roughly 15% of questions. Inputs make it deterministic in tests. */
export function selectSpecialEvent(roll: number, variant: number): SpecialEvent | null {
  if (roll >= 0.15) return null;
  const events: SpecialEvent[] = [
    { id: "golden", title: "GOLDEN QUESTION", description: "All points scored on this question are multiplied by 1.5×.", multiplier: 1.5, correctBonus: 0, firstCorrectBonus: 50 },
    { id: "lightning", title: "LIGHTNING FINGERS", description: "The first correct answer gets a 75-point speed bonus.", multiplier: 1, correctBonus: 0, firstCorrectBonus: 75 },
    { id: "crowd", title: "CROWD FAVOURITE", description: "Everyone who scores earns +25 bonus points.", multiplier: 1, correctBonus: 25, firstCorrectBonus: 50 }
  ];
  return events[Math.max(0, Math.min(events.length - 1, Math.floor(variant * events.length)))];
}

/** Returns true for the first correct submitted answer, using server receipt order. */
export function firstCorrectPlayer<T extends { playerId: string; correct: boolean }>(results: readonly T[]): string | null {
  return results.find((result) => result.correct)?.playerId ?? null;
}

export type AnswerPower = "double-up" | "score-swipe" | null;

export function scoreAnswer(
  basePoints: number,
  detail: string,
  isFirstCorrect: boolean,
  event: SpecialEvent | null,
  power: AnswerPower
): { points: number; detail: string } {
  if (basePoints <= 0) return { points: basePoints, detail };
  const points = Math.round(
    basePoints * (event?.multiplier ?? 1) * (power === "double-up" ? 2 : 1)
    + (event?.correctBonus ?? 0)
    + (isFirstCorrect ? (event?.firstCorrectBonus ?? 50) : 0)
  );
  const bonuses = [
    isFirstCorrect ? "FIRST CORRECT +" + (event?.firstCorrectBonus ?? 50) : "",
    power === "double-up" ? "DOUBLE UP ×2" : "",
    event ? event.title : ""
  ].filter(Boolean);
  return { points, detail: detail + (bonuses.length ? " · " + bonuses.join(" · ") : "") };
}

export function scoreSwipeAmount(leaderScore: number): number {
  return Math.min(50, Math.max(0, leaderScore)) || 50;
}
