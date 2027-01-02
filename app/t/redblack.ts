/**
 * A sorted set, like TreeSet in Java. Smaller numbers go left and larger ones go
 * right. Red and black keep it flat: a red one never has a red child, and every
 * way down meets the same number of black ones.
 */
export interface Knot {
  key: number;
  left: number;
  right: number;
  up: number;
  red: boolean;
}
export interface Tree {
  /** In the order in which they came. */
  knots: Knot[];
  root: number;
  /** How often it had to turn a part of itself. */
  turns: number;
}

export function plant(keys: number[], rule = true): Tree {
  const knots: Knot[] = [];
  let root = -1;
  let turns = 0;
  const red = (i: number) => i >= 0 && knots[i].red;

  /** The child on this side goes up, and i goes down to the other side. */
  function turn(i: number, side: "left" | "right") {
    const other = side === "left" ? "right" : "left";
    const a = knots[i];
    const up = a[side];
    const b = knots[up];
    a[side] = b[other];
    if (b[other] >= 0) knots[b[other]].up = i;
    b.up = a.up;
    if (a.up < 0) root = up;
    else knots[a.up][knots[a.up].left === i ? "left" : "right"] = up;
    b[other] = i;
    a.up = up;
    turns++;
  }

  for (const key of keys) {
    let up = -1;
    for (let i = root; i >= 0; ) {
      up = i;
      i = key < knots[i].key ? knots[i].left : knots[i].right;
    }
    let i = knots.length;
    knots.push({ key, left: -1, right: -1, up, red: true });
    if (up < 0) root = i;
    else knots[up][key < knots[up].key ? "left" : "right"] = i;
    if (!rule) continue;
    while (red(knots[i].up)) {
      let mum = knots[i].up;
      const old = knots[mum].up;
      const side = knots[old].left === mum ? "left" : "right";
      const other = side === "left" ? "right" : "left";
      const aunt = knots[old][other];
      if (red(aunt)) {
        knots[mum].red = knots[aunt].red = false;
        knots[old].red = true;
        i = old;
        continue;
      }
      if (knots[mum][other] === i) {
        turn(mum, other);
        i = mum;
        mum = knots[i].up;
      }
      knots[mum].red = false;
      knots[old].red = true;
      turn(old, side);
    }
    knots[root].red = false;
  }
  return { knots, root, turns };
}

/** How deep each one is, and which place it has when they are sorted. */
export function places({ knots, root }: Tree) {
  const deep = new Int32Array(knots.length);
  const rank = new Int32Array(knots.length);
  const way: number[] = [];
  let n = 0;
  for (let i = root; i >= 0 || way.length; ) {
    for (; i >= 0; i = knots[i].left) {
      deep[i] = knots[i].up < 0 ? 0 : deep[knots[i].up] + 1;
      way.push(i);
    }
    i = way.pop()!;
    rank[i] = n++;
    i = knots[i].right;
  }
  return { deep, rank };
}
