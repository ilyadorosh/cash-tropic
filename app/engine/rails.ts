import { type Box, wrap } from "./machines";
import { type Earth, NX, NZ, RAIL } from "./matter";

/**
 * Trains. They know nothing of the land: they follow whatever rail lies in
 * front of them, also the piece you have just put there.
 */
export type Goods = "" | "ore" | "steel" | "engine" | "car";
/** Where a freight train waits, and what it takes away from there. */
export interface Halt {
  x: number;
  z: number;
  name: string;
  /** What it needs here, and what it leaves with. */
  takes: Goods;
  gives: Goods;
}
type Cell = [x: number, y: number, z: number];
export interface Train {
  kind: "freight" | "local";
  /** The cells it runs on, from the last one to those ahead. */
  path: Cell[];
  /** Where on the path its nose is. */
  at: number;
  speed: number;
  /** Seconds left at this stop. */
  wait: number;
  /** Nothing to run on, or something in the way. */
  stuck: boolean;
  /** One for every wagon. */
  goods: Goods[];
  /** How many rounds of goods it brought to their end. */
  made: number;
  last: string;
}
/** A part of a train, and the floor on top of it. */
export interface Deck {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  /** Half its width and length, and how high you stand on it. */
  hx: number;
  hz: number;
  top: number;
}

const WAYS = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];
/** From one wagon to the next, in cells. */
export const LONG = { freight: 7, local: 10 };
const PACE = { freight: 15, local: 26 };
/** What each part is, in front the one that pulls. */
const PARTS = { freight: 6, local: 3 };
export const length = (t: Train) => PARTS[t.kind] * LONG[t.kind];

/** The rail after this one, straight on if there is a choice. */
export function onward(e: Earth, from: Cell, now: Cell): Cell | null {
  const [dx, dz] = [now[0] - from[0], now[2] - from[2]];
  const all = WAYS.filter(([a, b]) => a !== -dx || b !== -dz).sort(
    ([a, b], [c, d]) => c * dx + d * dz - (a * dx + b * dz),
  );
  for (const [a, b] of all)
    for (const up of [0, 1, -1]) {
      const c: Cell = [now[0] + a, now[1] + up, now[2] + b];
      if (e.get(...c) === RAIL) return c;
    }
  return null;
}

/** Puts a train on the rails, with its nose here and the rest behind it. */
export function put(
  e: Earth,
  kind: Train["kind"],
  nose: Cell,
  ahead: [number, number],
): Train {
  const path: Cell[] = [nose];
  // Its tail lies where it came from.
  let was: Cell = [nose[0] + ahead[0], nose[1], nose[2] + ahead[1]];
  let now = nose;
  const long = PARTS[kind] * LONG[kind] + 4;
  while (path.length < long) {
    const next = onward(e, was, now) ?? [
      now[0] * 2 - was[0],
      now[1],
      now[2] * 2 - was[2],
    ];
    was = now;
    now = next as Cell;
    path.unshift(now);
  }
  return {
    kind,
    path,
    at: path.length - 1,
    speed: 0,
    wait: 0,
    stuck: false,
    goods: Array(PARTS[kind] - 1).fill(""),
    made: 0,
    last: "",
  };
}

/** A point on its way, so many cells behind the nose, with the corners round. */
function point(t: Train, back: number) {
  const { path } = t;
  const on = (u: number) => {
    const v = Math.max(0, Math.min(path.length - 1, u));
    const i = Math.min(path.length - 2, Math.floor(v));
    const f = v - i;
    return [0, 1, 2].map((k) => path[i][k] * (1 - f) + path[i + 1][k] * f);
  };
  const u = t.at - back;
  const all = [-1.6, -0.8, 0, 0.8, 1.6].map((d) => on(u + d));
  return [0, 1, 2].map((k) => all.reduce((n, p) => n + p[k], 0) / 5 + 0.5);
}

export function decks(t: Train): Deck[] {
  const long = LONG[t.kind];
  return Array.from({ length: PARTS[t.kind] }, (_, i) => {
    const a = point(t, i * long + long * 0.18);
    const b = point(t, i * long + long * 0.82);
    const flat = Math.hypot(a[0] - b[0], a[2] - b[2]) || 1;
    const goods = i ? t.goods[i - 1] : "";
    return {
      x: (a[0] + b[0]) / 2,
      // A rail is the top of its cell.
      y: (a[1] + b[1]) / 2 + 0.5,
      z: (a[2] + b[2]) / 2,
      yaw: Math.atan2(a[0] - b[0], a[2] - b[2]),
      pitch: Math.atan2(a[1] - b[1], flat),
      hx: 0.74,
      hz: long / 2 - 0.35,
      top:
        t.kind === "local"
          ? 1.86
          : i === 0
            ? 1.75
            : goods === "ore"
              ? 1.05
              : goods
                ? 1.12
                : 0.62,
    };
  });
}

/**
 * One moment. A freight train stops where there is something to do, and waits
 * at a gap until somebody closes it. The local one turns round at the end.
 */
export function ride(
  t: Train,
  e: Earth,
  halts: Halt[],
  dt: number,
  blocked: (x: number, y: number, z: number) => boolean = () => false,
): Halt | null {
  if (t.wait > 0) {
    t.wait -= dt;
    t.speed = 0;
    return null;
  }
  const { path } = t;
  // It sees as far as it needs to stop.
  const see = 3 + (t.speed * t.speed) / 26;
  while (path.length - 1 < t.at + see + 2) {
    const [a, b] = path.slice(-2);
    let next = onward(e, a, b);
    // The land ends here, the line doesn't.
    const edge = !e.beyond && (b[0] >= NX - 1 || b[2] >= NZ - 1);
    if (!next && t.kind === "local" && edge)
      if (b[0] < NX + length(t) + 30)
        next = [b[0] + (b[0] - a[0]), b[1], b[2] + (b[2] - a[2])];
    if (!next) break;
    path.push(next);
  }
  let free = path.length - 1 - t.at;
  const end = free < see;
  for (let i = 1; i < see; i++) {
    const c = path[Math.floor(t.at) + i];
    if (!c) break;
    // Out there, behind the edge, nobody has built anything.
    const here = !!e.beyond || (c[0] < NX && c[2] < NZ);
    const wall = here && e.solid(c[0], c[1] + 1, c[2]);
    if (wall || blocked(c[0], c[1], c[2])) {
      free = Math.max(0, i - 2);
      break;
    }
  }
  const want = Math.min(PACE[t.kind], Math.sqrt(Math.max(0, free) * 26));
  t.speed += Math.max(-26 * dt, Math.min(5 * dt, want - t.speed));
  if (t.speed < 0.1 && free < 0.2) t.speed = 0;
  t.stuck = t.speed === 0;
  if (t.stuck && end && t.kind === "local" && free < 0.2) {
    // The driver walks to the other end.
    const rest = t.at - length(t);
    path.reverse();
    t.at = path.length - 1 - rest;
    t.wait = 9;
    return null;
  }
  const was = Math.floor(t.at);
  t.at = Math.min(path.length - 1, t.at + t.speed * dt);
  let halt: Halt | null = null;
  if (Math.floor(t.at) > was) {
    const [x, , z] = path[Math.floor(t.at)];
    halt = halts.find((h) => h.x === x && h.z === z) ?? null;
    if (halt) {
      t.wait = t.kind === "local" ? 9 : 5;
      t.last = halt.name;
      if (t.kind === "freight") {
        const had = t.goods[0];
        // Without what it needs, a factory has nothing to give.
        if (!halt.takes || had === halt.takes) {
          t.goods.fill(halt.gives);
          if (had === "car" && halt.takes === "car") t.made += t.goods.length;
        }
      }
    }
  }
  // What lies far behind is forgotten.
  const old = Math.floor(t.at - length(t)) - 6;
  if (old > 40) {
    path.splice(0, old);
    t.at -= old;
  }
  return halt;
}

const RED = [0.62, 0.05, 0.04];
const GREY = [0.32, 0.34, 0.37];
const DARK = [0.06, 0.065, 0.08];
const PALE = [0.82, 0.84, 0.84];
const GLASS = [0.08, 0.13, 0.17];
const BLUE = [0.06, 0.2, 0.36];
const PAINT = [
  [0.7, 0.09, 0.06],
  [0.08, 0.25, 0.52],
  [0.8, 0.79, 0.74],
  [0.12, 0.36, 0.26],
  [0.82, 0.48, 0.09],
];

/** What it looks like, one list for every part. */
export function wagons(
  t: Train,
  night = 0,
  open = false,
): Array<{ far: Deck; b: Box[] }> {
  return decks(t).flatMap((d, i) => {
    // Whatever left the land is out of sight.
    if (!open && (d.x > NX - 1 || d.z > NZ - 1 || d.x < 1 || d.z < 1))
      return [];
    const b: Box[] = [];
    const [s, c] = [Math.sin(d.yaw), Math.cos(d.yaw)];
    const add = (
      x: number,
      y: number,
      z: number,
      hx: number,
      hy: number,
      hz: number,
      k: number[],
      glow = 0,
    ) =>
      b.push([
        d.x + c * x + s * z,
        d.y + y + z * Math.tan(d.pitch),
        d.z - s * x + c * z,
        ...[hx, hy, hz, d.yaw, d.pitch, k[0], k[1], k[2], glow],
      ] as Box);
    const l = d.hz;
    add(0, 0.24, l * 0.62, 0.52, 0.22, 0.75, DARK);
    add(0, 0.24, -l * 0.62, 0.52, 0.22, 0.75, DARK);
    if (t.kind === "local") {
      add(0, 0.75, 0, 0.74, 0.4, l, RED);
      add(0, 1.33, 0, 0.745, 0.24, l - 0.25, GLASS, 0.05 + night * 0.12);
      if (night > 0.5)
        add(0, 1.33, 0, 0.75, 0.13, l - 0.5, [1, 0.72, 0.4], 0.7);
      add(0, 1.72, 0, 0.7, 0.14, l, PALE);
      if (i === 0 || i === PARTS.local - 1) {
        const w = i ? -1 : 1;
        add(0, 1.3, w * (l + 0.02), 0.6, 0.28, 0.06, GLASS, 0.1);
        for (const x of [-0.5, 0.5])
          add(x, 0.72, w * (l + 0.03), 0.1, 0.07, 0.04, [1, 0.9, 0.7], 1.8);
      }
    } else if (i === 0) {
      add(0, 0.62, 0, 0.74, 0.16, l, GREY);
      add(0, 1.1, -0.5, 0.62, 0.38, l - 0.7, BLUE);
      add(0, 1.3, l - 0.8, 0.72, 0.52, 0.72, BLUE);
      add(0, 1.46, l - 0.06, 0.6, 0.22, 0.04, GLASS, 0.1);
      add(0, 0.8, 0, 0.75, 0.05, l, PALE);
      for (const x of [-0.5, 0.5])
        add(x, 0.78, l + 0.02, 0.1, 0.07, 0.04, [1, 0.9, 0.7], 1.8);
    } else {
      const what = t.goods[i - 1];
      add(0, 0.54, 0, 0.72, 0.09, l, GREY);
      if (what === "ore") {
        for (const x of [-0.7, 0.7]) add(x, 0.84, 0, 0.05, 0.26, l, GREY);
        for (const z of [-l, l]) add(0, 0.84, z, 0.72, 0.26, 0.05, GREY);
        add(0, 0.8, 0, 0.66, 0.24, l - 0.1, [0.3, 0.13, 0.08]);
      } else if (what === "steel")
        for (const z of [-l * 0.62, 0, l * 0.62])
          add(0, 0.88, z, 0.55, 0.25, 0.5, [0.5, 0.52, 0.56]);
      else if (what === "engine")
        for (const z of [-l * 0.5, l * 0.5]) {
          add(0, 0.8, z, 0.4, 0.17, 0.95, [0.14, 0.36, 0.3]);
          for (const k of [-0.6, 0, 0.6])
            add(0, 1.02, z + k, 0.2, 0.1, 0.2, [0.55, 0.57, 0.6]);
        }
      else if (what === "car")
        for (const z of [-l * 0.5, l * 0.5]) {
          const k = PAINT[(i * 2 + (z > 0 ? 1 : 0)) % PAINT.length];
          add(0, 0.84, z, 0.47, 0.17, 1.12, k);
          add(0, 1.06, z - 0.1, 0.4, 0.13, 0.55, GLASS, 0.1);
        }
    }
    return [{ far: d, b }];
  });
}

/** Where on a deck you stand, or nothing if you don't. */
export function under(
  all: Deck[],
  p: { x: number; y: number; z: number },
  wide = 0.25,
) {
  for (const d of all) {
    const [dx, dz] = [p.x - d.x, p.z - d.z];
    const [s, c] = [Math.sin(d.yaw), Math.cos(d.yaw)];
    const x = c * dx - s * dz;
    const z = s * dx + c * dz;
    if (Math.abs(x) > d.hx + wide || Math.abs(z) > d.hz + wide) continue;
    const top = d.y + z * Math.tan(d.pitch) + d.top;
    if (p.y > top + 0.9 || p.y < d.y - 1) continue;
    return { deck: d, x, z, top };
  }
  return null;
}

/** On which wagon somebody stands, where on it, and how it lay just now. */
export interface Stand {
  i: number;
  x: number;
  z: number;
  yaw: number;
}

/**
 * That wagon takes them along. Returns how far it turned them, or null if it
 * is gone.
 */
export function carry(
  all: Deck[],
  on: Stand,
  p: { x: number; y: number; z: number },
): number | null {
  let d = all[on.i];
  if (!d) return null;
  let { x, z, yaw } = on;
  // At the end of the line the driver walks to the other end, and the last
  // wagon is the first. Whoever sits on it stays where they are.
  if (Math.cos(d.yaw - yaw) < 0) {
    const now = under(all, p);
    if (!now) return null;
    ({ x, z, deck: d } = now);
    yaw = d.yaw;
  }
  const [s, c] = [Math.sin(d.yaw), Math.cos(d.yaw)];
  p.x = d.x + c * x + s * z;
  p.z = d.z - s * x + c * z;
  p.y = d.y + z * Math.tan(d.pitch) + d.top;
  return wrap(d.yaw - yaw);
}
