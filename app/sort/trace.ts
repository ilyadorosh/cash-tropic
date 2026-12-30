/**
 * Sorting, recorded. Every algorithm runs once at full speed and leaves a
 * trace of small steps. The page then moves along that trace in both
 * directions, because every step also knows how to undo itself.
 */

/** Look at two places, swap two places, or put a value down. */
export const LOOK = 0;
export const SWAP = 1;
export const PUT = 2;
/** One round in which every grain moves at once. */
export const ROUND = 3;

export interface Trace {
  /** kind, a, b, and what stood there before. Four numbers per step. */
  steps: Int32Array;
  count: number;
}

class Tape {
  values: number[];
  private out: number[] = [];
  count = 0;
  constructor(
    values: number[],
    private keep = true,
  ) {
    this.values = values.slice();
  }
  private add(kind: number, a: number, b: number, was = 0) {
    this.count++;
    if (this.keep) this.out.push(kind, a, b, was);
  }
  /** Is a bigger than b? */
  bigger(a: number, b: number) {
    this.add(LOOK, a, b);
    return this.values[a] > this.values[b];
  }
  swap(a: number, b: number) {
    this.add(SWAP, a, b);
    const v = this.values[a];
    this.values[a] = this.values[b];
    this.values[b] = v;
  }
  put(a: number, value: number) {
    this.add(PUT, a, value, this.values[a]);
    this.values[a] = value;
  }
  round(n: number) {
    this.add(ROUND, n, 0);
  }
  done(): Trace {
    return { steps: Int32Array.from(this.out), count: this.count };
  }
}

function bubble(t: Tape) {
  for (let end = t.values.length - 1; end > 0; ) {
    let last = 0;
    for (let i = 0; i < end; i++)
      if (t.bigger(i, i + 1)) {
        t.swap(i, i + 1);
        last = i;
      }
    end = last;
  }
}
function insertion(t: Tape) {
  for (let i = 1; i < t.values.length; i++)
    for (let j = i; j > 0 && t.bigger(j - 1, j); j--) t.swap(j - 1, j);
}
function merge(t: Tape, from = 0, to = t.values.length) {
  if (to - from < 2) return;
  const mid = (from + to) >> 1;
  merge(t, from, mid);
  merge(t, mid, to);
  const out: number[] = [];
  let a = from;
  let b = mid;
  while (a < mid && b < to)
    out.push(t.bigger(a, b) ? t.values[b++] : t.values[a++]);
  while (a < mid) out.push(t.values[a++]);
  while (b < to) out.push(t.values[b++]);
  out.forEach((v, k) => t.put(from + k, v));
}
function quick(t: Tape, from = 0, to = t.values.length - 1) {
  if (from >= to) return;
  // The middle one decides, so tidy data is no trap.
  t.swap(from, (from + to) >> 1);
  let left = from;
  let right = to + 1;
  // Two fingers walk towards each other. Both stop at equal piles, which
  // keeps the halves even when there are only a few kinds.
  for (;;) {
    while (t.bigger(from, ++left) && left < to);
    while (t.bigger(--right, from) && right > from);
    if (left >= right) break;
    t.swap(left, right);
  }
  t.swap(from, right);
  quick(t, from, right - 1);
  quick(t, right + 1, to);
}
function heap(t: Tape) {
  const n = t.values.length;
  const sink = (i: number, end: number) => {
    for (;;) {
      let big = i;
      for (const child of [2 * i + 1, 2 * i + 2])
        if (child < end && t.bigger(child, big)) big = child;
      if (big === i) return;
      t.swap(i, big);
      i = big;
    }
  };
  for (let i = (n >> 1) - 1; i >= 0; i--) sink(i, n);
  for (let end = n - 1; end > 0; end--) {
    t.swap(0, end);
    sink(0, end);
  }
}

/**
 * Gravity, turned on its side. Every value is a pile of grains, and in every
 * round each grain slips to the right if there is room. Nothing is compared.
 * Row by row this is rule 184, the cellular automaton of a traffic jam.
 */
export class Sand {
  readonly n: number;
  readonly high: number;
  cells: Uint8Array;
  private next: Uint8Array;
  constructor(values: number[]) {
    this.n = values.length;
    this.high = Math.max(1, ...values);
    this.cells = new Uint8Array(this.n * this.high);
    this.next = new Uint8Array(this.cells.length);
    values.forEach((v, x) => {
      for (let y = 0; y < v; y++) this.cells[y * this.n + x] = 1;
    });
  }
  /** One round. Says whether anything moved. */
  fall() {
    const { n, high, cells, next } = this;
    next.set(cells);
    let moved = false;
    for (let y = 0; y < high; y++)
      for (let x = 0; x < n - 1; x++) {
        const i = y * n + x;
        if (cells[i] && !cells[i + 1]) {
          next[i] = 0;
          next[i + 1] = 1;
          moved = true;
        }
      }
    this.cells = next;
    this.next = cells;
    return moved;
  }
  values() {
    const out = new Array<number>(this.n).fill(0);
    for (let i = 0; i < this.cells.length; i++)
      out[i % this.n] += this.cells[i];
    return out;
  }
}
function gravity(t: Tape) {
  const sand = new Sand(t.values);
  while (sand.fall()) t.round(sand.n);
  t.values = sand.values();
}

export interface Way {
  id: string;
  name: string;
  /** How it thinks, in one breath. */
  how: string;
  run(t: Tape): void;
}
export const WAYS: Way[] = [
  {
    id: "bubble",
    name: "Bubble",
    how: "Compares neighbours and swaps them, over and over.",
    run: bubble,
  },
  {
    id: "insertion",
    name: "Insertion",
    how: "Takes the next one and walks it back to its place, like cards in your hand.",
    run: insertion,
  },
  {
    id: "heap",
    name: "Heap",
    how: "Keeps a small family tree where the biggest is always on top.",
    run: heap,
  },
  {
    id: "merge",
    name: "Merge",
    how: "Splits in half until it is trivial, then zips the halves together.",
    run: (t) => merge(t),
  },
  {
    id: "quick",
    name: "Quick",
    how: "Picks one, sends smaller left and bigger right, and repeats on both sides.",
    run: (t) => quick(t),
  },
  {
    id: "gravity",
    name: "Gravity",
    how: "Compares nothing. Sideways gravity pulls every grain at once, so each round has as many hands as there is sand.",
    run: gravity,
  },
];

export function record(way: Way, values: number[]) {
  const t = new Tape(values);
  way.run(t);
  return { ...t.done(), sorted: t.values };
}
/** How many steps it takes, without keeping them. */
export function cost(way: Way, values: number[]) {
  const t = new Tape(values, false);
  way.run(t);
  return t.count;
}

/** One row of sand on the page, at one moment of its trace. */
export class Lane {
  values: number[];
  at = 0;
  readonly count: number;
  private steps: Int32Array;
  private sand?: Sand;
  constructor(
    readonly way: Way,
    private start: number[],
  ) {
    const trace = record(way, start);
    this.steps = trace.steps;
    this.count = trace.count;
    this.values = start.slice();
    if (way.id === "gravity") this.sand = new Sand(start);
  }
  /** The grains themselves, for the lane where they fly on their own. */
  get cells() {
    return this.sand;
  }
  /** Goes to any moment, forwards or backwards. */
  seek(to: number) {
    const goal = Math.max(0, Math.min(this.count, Math.floor(to)));
    if (this.sand) {
      // Sand forgets where it came from, so it starts again to go back.
      if (goal < this.at) {
        this.sand = new Sand(this.start);
        this.at = 0;
      }
      for (; this.at < goal; this.at++) this.sand.fall();
      return;
    }
    const { steps, values } = this;
    for (; this.at < goal; this.at++) {
      const i = this.at * 4;
      if (steps[i] === SWAP) this.swap(steps[i + 1], steps[i + 2]);
      else if (steps[i] === PUT) values[steps[i + 1]] = steps[i + 2];
    }
    for (; this.at > goal; this.at--) {
      const i = (this.at - 1) * 4;
      if (steps[i] === SWAP) this.swap(steps[i + 1], steps[i + 2]);
      else if (steps[i] === PUT) values[steps[i + 1]] = steps[i + 3];
    }
  }
  private swap(a: number, b: number) {
    const { values } = this;
    const v = values[a];
    values[a] = values[b];
    values[b] = v;
  }
  /** What it has its hands on right now. */
  hands(): [kind: number, a: number, b: number] | undefined {
    if (this.at === 0 || this.at === this.count || this.sand) return undefined;
    const i = (this.at - 1) * 4;
    const [kind, a, b] = this.steps.subarray(i, i + 3);
    return [kind, a, kind === PUT ? a : b];
  }
}

export const SHAPES = [
  { id: "random", name: "Mixed up" },
  { id: "nearly", name: "Nearly tidy" },
  { id: "backwards", name: "Backwards" },
  { id: "few", name: "Few kinds" },
] as const;
export type Shape = (typeof SHAPES)[number]["id"];

/** Small, seeded chance, so the same n always looks the same. */
export function dice(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** n piles, 1 to `high` grains each. */
export function piles(shape: Shape, n: number, high: number, seed = 1) {
  const chance = dice(seed * 7919 + n);
  const pile = (k: number) => Math.max(1, Math.round(((k + 1) / n) * high));
  const v = Array.from({ length: n }, (_, k) => pile(k));
  const mix = () => {
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(chance() * (i + 1));
      [v[i], v[j]] = [v[j], v[i]];
    }
  };
  if (shape === "random") mix();
  if (shape === "backwards") v.reverse();
  if (shape === "few") {
    for (let i = 0; i < n; i++)
      v[i] = Math.max(1, Math.round((high * Math.ceil(((i + 1) / n) * 4)) / 4));
    mix();
  }
  if (shape === "nearly" && n > 1)
    for (let k = 0; k < Math.max(1, n / 12); k++) {
      const i = Math.floor(chance() * (n - 1));
      [v[i], v[i + 1]] = [v[i + 1], v[i]];
    }
  return v;
}

/** The fewest swaps that could ever do it, if you see everything at once. */
export function fewest(values: number[]) {
  const n = values.length;
  const order = values
    .map((v, i) => ({ v, i }))
    .sort((a, b) => a.v - b.v || a.i - b.i);
  const seen = new Uint8Array(n);
  let circles = 0;
  for (let i = 0; i < n; i++) {
    if (seen[i]) continue;
    circles++;
    for (let j = i; !seen[j]; j = order[j].i) seen[j] = 1;
  }
  return n - circles;
}
export const tidy = (v: number[]) => v.every((x, i) => !i || v[i - 1] <= x);
