import type { Kind } from "./concepts";
import type { Store } from "./stores";

/** Conveyor belts on a small grid. No drawing here, so it can be tested. */
export const W = 16;
export const H = 11;
/** East, south, west, north. */
export const DIRS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];
export const at = (x: number, y: number) => y * W + x;
export const INTAKE = at(0, 1);
export const STORE_AT: Record<Store, number> = {
  keep: at(15, 1),
  fade: at(15, 5),
  carve: at(15, 9),
};
const FIXED = new Map<number, Store | "intake">([
  [INTAKE, "intake"],
  ...Object.entries(STORE_AT).map(([s, c]) => [c, s] as [number, Store]),
]);

export interface Belt {
  dir: number;
  /** A sorter lets its own kind straight on and turns the rest aside. */
  sort?: Kind;
}
export type Layout = Map<number, Belt>;
export type Tool = "belt" | Kind | "erase";

const next = (cell: number, dir: number) => {
  const x = (cell % W) + DIRS[dir][0];
  const y = Math.floor(cell / W) + DIRS[dir][1];
  return x < 0 || y < 0 || x >= W || y >= H ? -1 : at(x, y);
};

/** The cells between two, sideways first, so quick strokes leave no gaps. */
export function between(a: number, b: number): number[] {
  const out = [a];
  let c = a;
  while (c !== b) {
    const dx = (b % W) - (c % W);
    c = next(c, dx ? (dx > 0 ? 0 : 2) : b > c ? 1 : 3);
    out.push(c);
  }
  return out;
}

const toward = (a: number, b: number) =>
  DIRS.findIndex((_, d) => next(a, d) === b);

/** Applies one step of a stroke, from the previous cell to this one. */
export function draw(layout: Layout, tool: Tool, from: number, to: number) {
  for (const [i, c] of Array.from(between(from, to).entries())) {
    const fixed = FIXED.has(c);
    if (tool === "erase") {
      const b = layout.get(c);
      // The first pass takes the sorter off, so belts are not lost by mistake.
      if (b?.sort) layout.set(c, { dir: b.dir });
      else layout.delete(c);
    } else if (tool === "belt") {
      const back = i ? between(from, to)[i - 1] : -1;
      if (back >= 0) {
        const dir = toward(back, c);
        const b = layout.get(back);
        if (b) layout.set(back, { ...b, dir });
        if (!fixed && !layout.has(c)) layout.set(c, { dir });
      } else if (!fixed && !layout.has(c)) layout.set(c, { dir: 0 });
    } else if (layout.has(c)) layout.set(c, { ...layout.get(c)!, sort: tool });
  }
}

/** Ideas are kept, things fade, and people are carved. */
export function starter(): Layout {
  const l: Layout = new Map();
  const run = (a: number, b: number) => draw(l, "belt", a, b);
  run(INTAKE, STORE_AT.keep);
  run(at(3, 2), at(3, 9));
  run(at(3, 9), STORE_AT.carve);
  run(at(4, 5), STORE_AT.fade);
  l.set(at(3, 1), { dir: 0, sort: "idea" });
  l.set(at(3, 5), { dir: 1, sort: "life" });
  return l;
}

export function parse(saved: unknown): Layout | null {
  if (!Array.isArray(saved)) return null;
  const l: Layout = new Map();
  for (const row of saved) {
    if (!Array.isArray(row)) return null;
    const [c, dir, sort] = row;
    if (!(c >= 0 && c < W * H) || !(dir in DIRS) || FIXED.has(c)) return null;
    const known = ["matter", "life", "idea"].includes(sort);
    l.set(c, known ? { dir, sort } : { dir });
  }
  return l;
}
export const pack = (l: Layout) =>
  Array.from(l, ([c, b]) => (b.sort ? [c, b.dir, b.sort] : [c, b.dir]));

export interface Crate {
  id: string;
  kind: Kind;
}
export interface Riding extends Crate {
  cell: number;
  was: number;
  dir: number;
  age: number;
  side: number;
}

export class Run {
  riding: Riding[] = [];
  delivered: { id: string; store: Store }[] = [];
  /** Where crates have nowhere to go, once nothing moves any more. */
  stuck: number | null = null;
  private waiting: Crate[];
  private still = 0;
  private flip = 0;

  constructor(
    private layout: Layout,
    crates: Crate[],
  ) {
    this.waiting = crates.slice();
  }

  get left() {
    return this.waiting.length;
  }
  get done() {
    return !this.waiting.length && !this.riding.length;
  }

  private open(to: number, dir: number) {
    if (to < 0) return false;
    const fixed = FIXED.get(to);
    if (fixed) return fixed !== "intake";
    const b = this.layout.get(to);
    return (
      !!b && (b.dir + 2) % 4 !== dir && !this.riding.some((r) => r.cell === to)
    );
  }

  /** Which way a crate leaves its cell, or -1 while it has to wait. */
  private exit(r: Riding) {
    const b = this.layout.get(r.cell);
    if (!b) return -1;
    if (!b.sort) return this.open(next(r.cell, b.dir), b.dir) ? b.dir : -1;
    if (b.sort === r.kind)
      return this.open(next(r.cell, r.dir), r.dir) ? r.dir : -1;
    const sides = [(r.dir + 1) % 4, (r.dir + 3) % 4];
    if (r.side) sides.reverse();
    return sides.find((d) => this.open(next(r.cell, d), d)) ?? -1;
  }

  tick() {
    if (this.done || this.stuck !== null) return;
    let moved = false;
    for (const r of this.riding.slice()) {
      r.was = r.cell;
      r.age++;
      const dir = this.exit(r);
      if (dir < 0) continue;
      moved = true;
      r.dir = dir;
      r.cell = next(r.cell, dir);
      const store = FIXED.get(r.cell);
      if (store && store !== "intake") {
        this.delivered.push({ id: r.id, store });
        this.riding.splice(this.riding.indexOf(r), 1);
      }
    }
    if (this.waiting.length) {
      const dir = DIRS.findIndex((_, d) => this.open(next(INTAKE, d), d));
      if (dir >= 0) {
        moved = true;
        this.riding.push({
          ...this.waiting.shift()!,
          cell: next(INTAKE, dir),
          was: INTAKE,
          dir,
          age: 0,
          side: this.flip++ % 2,
        });
      }
    }
    this.still = moved ? 0 : this.still + 1;
    const lost = this.riding.find((r) => r.age > W * H * 3);
    if (this.still > 5 || lost)
      this.stuck = lost?.cell ?? this.riding[0]?.cell ?? INTAKE;
  }
}
