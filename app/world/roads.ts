import { PLACES } from "./places";

/**
 * The island's road network: a hex grid and A*, after ilyadorosh/hexatron
 * (2019). Pure logic, no drawing, so it can be tested on its own.
 */
export type Hex = number;

const SIZE = 1.9;
const SHORE = 52;
export const SPACING = SIZE * Math.sqrt(3);

const pack = (q: number, r: number): Hex => (q + 64) * 128 + (r + 64);
const qr = (h: Hex): [number, number] => [(h >> 7) - 64, (h & 127) - 64];

export const HOME_HEX = pack(0, 0);

export function center(h: Hex): [number, number] {
  const [q, r] = qr(h);
  return [SPACING * (q + r / 2), SIZE * 1.5 * r];
}

function round(q: number, r: number): Hex {
  const s = -q - r;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(s);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  if (dq > dr && dq > Math.abs(rs - s)) rq = -rr - rs;
  else if (dr > Math.abs(rs - s)) rr = -rq - rs;
  return pack(rq, rr);
}

export function hexAt(x: number, z: number): Hex {
  const r = z / (SIZE * 1.5);
  return round(x / SPACING - r / 2, r);
}

export function distance(a: Hex, b: Hex) {
  const [aq, ar] = qr(a);
  const [bq, br] = qr(b);
  const q = aq - bq;
  const r = ar - br;
  return (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
}

/** Every hex on the straight line between two, so fast strokes leave no gaps. */
export function line(a: Hex, b: Hex): Hex[] {
  const n = distance(a, b);
  const [aq, ar] = qr(a);
  const [bq, br] = qr(b);
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = n ? i / n : 0;
    return round(aq + (bq - aq) * t + 1e-6, ar + (br - ar) * t + 1e-6);
  });
}

const STEPS = [128, 127, -1, -128, -127, 1];
export const neighbors = (h: Hex) => STEPS.map((s) => h + s);

/** The hexes around the lighthouse. Vans start here; always road. */
export const DEPOT = new Set(neighbors(HOME_HEX));

const far = (h: Hex, x: number, z: number) => {
  const [hx, hz] = center(h);
  return Math.hypot(hx - x, hz - z);
};

/** Everywhere a road may go: on land and not under a building. */
export const LAND = new Set<Hex>();
for (let q = -20; q <= 20; q++)
  for (let r = -20; r <= 20; r++) {
    const h = pack(q, r);
    if (
      h !== HOME_HEX &&
      far(h, 0, 0) < SHORE &&
      PLACES.every((p) => far(h, p.x, p.z) > 4.3)
    )
      LAND.add(h);
  }

/** Hexes from which a van can reach each place's door. */
export const DOORS = new Map(
  PLACES.map((p) => [
    p.slug,
    Array.from(LAND)
      .filter((h) => far(h, p.x, p.z) < 7.7)
      .sort((a, b) => far(a, p.x, p.z) - far(b, p.x, p.z)),
  ]),
);

/**
 * A*. `cost` is the price of driving onto a hex and must be at least 1, which
 * is how traffic makes vans look for another way round.
 */
export function route(
  roads: Set<Hex>,
  start: Hex,
  goals: Iterable<Hex>,
  cost: (h: Hex) => number = () => 1,
): Hex[] | null {
  const goal = new Set(goals);
  const targets = Array.from(goal);
  if (!targets.length) return null;
  const estimate = (h: Hex) => Math.min(...targets.map((g) => distance(h, g)));
  const from = new Map<Hex, Hex>();
  const spent = new Map<Hex, number>([[start, 0]]);
  const open: [number, Hex][] = [[estimate(start), start]];
  const closed = new Set<Hex>();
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
      if (!roads.has(next) || closed.has(next)) continue;
      const g = spent.get(at)! + cost(next);
      if (g >= (spent.get(next) ?? Infinity)) continue;
      spent.set(next, g);
      from.set(next, at);
      const f = g + estimate(next);
      let i = open.length;
      while (i > 0 && open[i - 1][0] < f) i--;
      open.splice(i, 0, [f, next]);
    }
  }
  return null;
}

/** Which places the lighthouse can reach, and the door tile used for each. */
export function served(roads: Set<Hex>): Map<string, Hex> {
  const reached = new Set(DEPOT);
  const queue = Array.from(DEPOT);
  for (const at of queue)
    for (const next of neighbors(at))
      if (roads.has(next) && !reached.has(next)) {
        reached.add(next);
        queue.push(next);
      }
  const out = new Map<string, Hex>();
  DOORS.forEach((doors, slug) => {
    const door = doors.find((h) => reached.has(h));
    if (door !== undefined) out.set(slug, door);
  });
  return out;
}

/** Draws the cheapest road from the existing network to a place. */
export function connect(roads: Set<Hex>, slug: string) {
  // Existing road is nearly free, so new branches join it where they can.
  // Costs are scaled so none is below 1.
  const path = route(LAND, Array.from(DEPOT)[0], DOORS.get(slug)!, (h) =>
    roads.has(h) || DEPOT.has(h) ? 1 : 6,
  );
  path?.forEach((h) => roads.add(h));
}

export function starterRoads(): Set<Hex> {
  const roads = new Set(DEPOT);
  ["act-in-love-v3", "turing-quest-1d", "0d-to-5d"].forEach((s) =>
    connect(roads, s),
  );
  return roads;
}

/** Tiles the visitor has laid; the depot is not counted. */
export const tileCount = (roads: Set<Hex>) => roads.size - DEPOT.size;

const KEY = "world:roads";

export function loadRoads(): Set<Hex> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (Array.isArray(saved))
      return new Set([
        ...Array.from(DEPOT),
        ...saved.filter((h) => LAND.has(h)),
      ]);
  } catch {
    // Unreadable or blocked storage: start fresh.
  }
  return starterRoads();
}

export function saveRoads(roads: Set<Hex>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(Array.from(roads)));
  } catch {
    // Private browsing: the roads last for this visit.
  }
}
