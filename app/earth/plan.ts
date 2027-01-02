import {
  AIR,
  at,
  type Earth,
  GLASS,
  isBuilt,
  keyOf,
  LAMP,
  LEAF,
  NY,
  placeOf,
  ROAD,
  TIMBER,
  WATER,
  WOOD,
} from "../engine/matter";
import type { Line } from "./people";

/**
 * Nobody here can stop you from tearing something down. But you can ask first,
 * and then it goes better: the neighbours come, everybody says what they need,
 * and once you have built it, all of them are glad. It goes into the town's
 * book. Hearing people is the work, not the paper.
 */
export type Wish =
  | "light"
  | "tree"
  | "path"
  | "window"
  | "home"
  | "keep"
  | "low";
export const WISHES: Record<
  Wish,
  { icon: string; word: string; en: string; line: Line; need: number }
> = {
  light: {
    icon: "💡",
    word: "Licht",
    en: "three lamps",
    line: [
      "Am Abend ist es dunkel. Wir brauchen Licht.",
      "In the evening it is dark. We need light.",
    ],
    need: 3,
  },
  tree: {
    icon: "🌳",
    word: "Baum",
    en: "a tree or a hedge",
    line: ["Ich möchte einen Baum.", "I would like a tree."],
    need: 10,
  },
  path: {
    icon: "🪨",
    word: "Weg",
    en: "a paved way",
    line: [
      "Ich gehe schlecht. Ich brauche einen Weg.",
      "I don't walk well. I need a paved way.",
    ],
    need: 12,
  },
  window: {
    icon: "🪟",
    word: "Fenster",
    en: "more glass",
    line: ["Große Fenster sind schön!", "Large windows are beautiful!"],
    need: 12,
  },
  home: {
    icon: "🏠",
    word: "Wohnung",
    en: "more room under a roof",
    line: [
      "Meine Schwester sucht eine Wohnung.",
      "My sister is looking for a flat.",
    ],
    need: 24,
  },
  keep: {
    icon: "🧱",
    word: "Altes",
    en: "a fifth of the old house stays",
    line: [
      "Ich bin hier geboren. Bitte lass ein Stück stehen.",
      "I was born here. Please leave a piece standing.",
    ],
    need: 1,
  },
  low: {
    icon: "☀️",
    word: "Sonne",
    en: "not much higher than before",
    line: [
      "Bitte nicht zu hoch. Ich mag die Sonne.",
      "Not too high, please. I like the sun.",
    ],
    need: 1,
  },
};
export const YES: Line[] = [
  ["Einverstanden!", "Agreed!"],
  ["Danke, dass du fragst.", "Thank you for asking."],
  [
    "Gut, dass der Plan nicht im Keller hängt!",
    "Good that the plan isn't hanging in a cellar!",
  ],
  ["Das finde ich gut.", "I like that."],
];
export const FEAST: Line[] = [
  ["Kommt alle! Es gibt Brezeln.", "Come, everybody! There are pretzels."],
  ["Das haben wir zusammen gemacht!", "We did that together!"],
  ["Es ist schön geworden.", "It turned out beautiful."],
  ["Endlich!", "At last!"],
  ["Wer hat Musik?", "Who has music?"],
];

type Counts = Record<
  "light" | "tree" | "path" | "window" | "home" | "top" | "built",
  number
>;
export interface Plan {
  /** From here to there, both included. */
  box: [number, number, number, number, number, number];
  what: "house" | "land";
  wishes: Wish[];
  heard: boolean[];
  /** The numbers of those who live here. */
  who: number[];
  /** Where they meet. */
  at: [number, number, number];
  base: Counts;
  /** What stood here: place, matter, place, matter. */
  old: number[];
  /** How much of every wish is there already. */
  have: number[];
}
/** One line in the town's book. */
export interface Page {
  when: string;
  what: Plan["what"];
  wishes: Wish[];
  /** Cells of building, before and after. */
  from: number;
  to: number;
}

const FAR = 16;
const ROUND = 4;
const MOST = 4000;

/** The building that hangs together with this cell, as far as an arm reaches. */
function whole(e: Earth, x: number, y: number, z: number) {
  const seen = new Set<number>();
  const list: number[] = [];
  const look = (a: number, b: number, c: number) => {
    if (Math.abs(a - x) > FAR || Math.abs(c - z) > FAR) return;
    if (!e.holds(a, b, c) || list.length > 20_000) return;
    const i = at(a, b, c);
    if (seen.has(i) || !isBuilt(e.cells[i])) return;
    seen.add(i);
    list.push(i);
  };
  look(x, y, z);
  for (let k = 0; k < list.length; k++) {
    const [a, b, c] = e.spot(list[k]);
    look(a + 1, b, c);
    look(a - 1, b, c);
    look(a, b + 1, c);
    look(a, b - 1, c);
    look(a, b, c + 1);
    look(a, b, c - 1);
  }
  return list;
}

/** Counts what people care about, in and right around the box. */
export function count(e: Earth, box: Plan["box"]): Counts {
  const [x0, y0, z0, x1, , z1] = box;
  const n = {
    light: 0,
    tree: 0,
    path: 0,
    window: 0,
    home: 0,
    top: 0,
    built: 0,
  };
  const [west, east] = [x0 - ROUND, x1 + ROUND];
  const [north, south] = [z0 - ROUND, z1 + ROUND];
  for (let z = Math.max(e.z0, north); z <= Math.min(e.z1 - 1, south); z++)
    for (let x = Math.max(e.x0, west); x <= Math.min(e.x1 - 1, east); x++) {
      const within = x >= x0 && x <= x1 && z >= z0 && z <= z1;
      /** How many free cells since the last floor. */
      let free = -1;
      for (let y = Math.max(1, y0 - 3); y < NY; y++) {
        const m = e.cells[at(x, y, z)];
        if (m === AIR || m === WATER) {
          if (free >= 0 && m === AIR) free++;
          continue;
        }
        const wall = isBuilt(m);
        if (m === LAMP) n.light++;
        else if (m === LEAF || m === WOOD) n.tree++;
        else if (m === ROAD) n.path++;
        else if (m === GLASS || (m > TIMBER && m <= TIMBER + 5)) n.window++;
        // A floor, some air, and something above it: there you can live.
        if (wall && free > 0 && free < 9) n.home++;
        if (wall && within) {
          n.built++;
          n.top = Math.max(n.top, y);
        }
        free = 0;
      }
    }
  return n;
}

const mix = (n: number) => {
  let h = Math.imul(n ^ (n >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return (h ^ (h >>> 16)) >>> 0;
};
/** A plan for the building you look at, or for free ground. */
export function ask(
  e: Earth,
  x: number,
  y: number,
  z: number,
  who: number[],
  meet: Plan["at"],
): Plan {
  const list = isBuilt(e.get(x, y, z)) ? whole(e, x, y, z) : [];
  const house = list.length > 40;
  const [far, low] = [Infinity, -Infinity];
  const box: Plan["box"] = [far, far, far, low, low, low];
  if (house)
    list.forEach((i) =>
      e.spot(i).forEach((v, k) => {
        box[k] = Math.min(box[k], v);
        box[k + 3] = Math.max(box[k + 3], v);
      }),
    );
  else {
    const g = e.top(x, z, y + 2);
    box.splice(0, 6, x - 7, g, z - 7, x + 7, Math.min(NY - 1, g + 12), z + 7);
    box[0] = Math.max(e.x0, box[0]);
    box[2] = Math.max(e.z0, box[2]);
    box[3] = Math.min(e.x1 - 1, box[3]);
    box[5] = Math.min(e.z1 - 1, box[5]);
  }
  const luck = mix(box[0] * 7919 + box[2] * 104729 + e.changes);
  const some: Wish[] = ["light", "tree", "path", "window", "home"];
  for (let i = some.length - 1; i > 0; i--) {
    const k = mix(luck + i) % (i + 1);
    [some[i], some[k]] = [some[k], some[i]];
  }
  const wishes: Wish[] = house
    ? [...some.slice(0, 3), "keep", "low"]
    : [...some.slice(0, 4), "low"];
  const every = Math.max(1, Math.ceil(list.length / MOST));
  const plan: Plan = {
    box,
    what: house ? "house" : "land",
    wishes: wishes.slice(0, Math.max(1, who.length)),
    heard: who.map(() => false),
    who,
    at: meet,
    base: count(e, box),
    old: house
      ? list
          .filter((_, k) => k % every === 0)
          .flatMap((i) => [keyOf(...e.spot(i)), e.cells[i]])
      : [],
    have: [],
  };
  plan.have = measure(e, plan);
  return plan;
}

/** How far every wish has come. */
export function measure(e: Earth, p: Plan): number[] {
  const now = count(e, p.box);
  return p.wishes.map((w) => {
    const { need } = WISHES[w];
    if (w === "low") return now.top <= p.box[4] + 3 ? 1 : 0;
    if (w === "keep") {
      let left = 0;
      for (let k = 0; k < p.old.length; k += 2)
        if (e.get(...placeOf(p.old[k])) === p.old[k + 1]) left++;
      return left * 10 >= p.old.length ? 1 : 0;
    }
    return Math.max(0, Math.min(need, now[w] - p.base[w]));
  });
}
export const happy = (p: Plan, k: number) =>
  p.heard[k] && p.have[k] >= WISHES[p.wishes[k]].need;
export const agreed = (p: Plan) => p.wishes.every((_, k) => happy(p, k));

// ── The way to you ──────────────────────────────────────────────────────────

/**
 * One flood from where you stand, and everybody within reach knows the way: at
 * every place, the direction that is one step nearer to you.
 */
export interface Ways {
  far(x: number, z: number): number;
  next(x: number, z: number): [number, number];
  /** Some place this many steps away. */
  spot(steps: number, luck: number): [number, number, number] | null;
}
const WAYS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;
export function waysTo(
  e: Earth,
  x0: number,
  y0: number,
  z0: number,
  r = 70,
): Ways {
  const n = r * 2 + 1;
  const far = new Int16Array(n * n).fill(-1);
  const from = new Int8Array(n * n);
  const key = (x: number, z: number) =>
    Math.abs(x - x0) > r || Math.abs(z - z0) > r
      ? -1
      : x - x0 + r + n * (z - z0 + r);
  const list: number[][] = [[x0, e.top(x0, z0, y0 + 1), z0]];
  far[key(x0, z0)] = 0;
  for (let i = 0; i < list.length; i++) {
    const [x, y, z] = list[i];
    const steps = far[key(x, z)];
    WAYS.forEach(([a, b], way) => {
      const k = key(x + a, z + b);
      if (k < 0 || far[k] >= 0 || !e.holds(x + a, 0, z + b)) return;
      const t = e.top(x + a, z + b, y + 2);
      // One step up or down, dry feet, and room for the head.
      if (Math.abs(t - y) > 1 || e.solid(x + a, t + 1, z + b)) return;
      if (e.get(x + a, t, z + b) === WATER) return;
      far[k] = steps + 1;
      from[k] = (way + 2) % 4;
      list.push([x + a, t, z + b]);
    });
  }
  return {
    far(x, z) {
      const k = key(Math.floor(x), Math.floor(z));
      return k < 0 ? -1 : far[k];
    },
    next(x, z) {
      const k = key(Math.floor(x), Math.floor(z));
      if (k < 0 || far[k] < 1) return [0, 0];
      const [a, b] = WAYS[from[k]];
      // Towards the middle of the next cell, so nobody scrapes along a wall.
      const dx = Math.floor(x) + a + 0.5 - x;
      const dz = Math.floor(z) + b + 0.5 - z;
      const d = Math.hypot(dx, dz) || 1;
      return [dx / d, dz / d];
    },
    spot(steps, luck) {
      const some = list.filter(([x, , z]) => far[key(x, z)] === steps);
      return some.length
        ? (some[mix(luck) % some.length] as [number, number, number])
        : null;
    },
  };
}
