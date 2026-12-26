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
