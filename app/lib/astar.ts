/**
 * A* over anything whose nodes are numbers. `estimate` must never exceed the
 * true remaining cost, or the path found may not be the cheapest.
 */
export function astar(
  start: number,
  goals: Iterable<number>,
  neighbors: (node: number) => number[],
  estimate: (node: number, goal: number) => number,
  cost: (node: number) => number = () => 1,
): number[] | null {
  const goal = new Set(goals);
  const targets = Array.from(goal);
  if (!targets.length) return null;
  const guess = (n: number) => Math.min(...targets.map((g) => estimate(n, g)));
  const from = new Map<number, number>();
  const spent = new Map<number, number>([[start, 0]]);
  const open: [number, number][] = [[guess(start), start]];
  const closed = new Set<number>();
  while (open.length) {
    const at = open.pop()![1];
    if (closed.has(at)) continue;
    closed.add(at);
    if (goal.has(at)) {
      const path = [at];
      while (path[0] !== start) path.unshift(from.get(path[0])!);
      return path;
    }
    for (const next of neighbors(at)) {
      if (closed.has(next)) continue;
      const g = spent.get(at)! + cost(next);
      if (g >= (spent.get(next) ?? Infinity)) continue;
      spent.set(next, g);
      from.set(next, at);
      const f = g + guess(next);
      let i = open.length;
      while (i > 0 && open[i - 1][0] < f) i--;
      open.splice(i, 0, [f, next]);
    }
  }
  return null;
}
