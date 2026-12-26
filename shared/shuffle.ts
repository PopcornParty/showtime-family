export function shuffleWith<T>(items: readonly T[], pickIndex: (maxExclusive: number) => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = pickIndex(index + 1);
    if (!Number.isInteger(target) || target < 0 || target > index) {
      throw new RangeError("Shuffle index must be an integer within the requested range.");
    }
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}
