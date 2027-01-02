import {
  bend,
  bentArea,
  coin,
  inCoin,
  passes,
  pen,
  spot,
  swept,
} from "./heart";
import { AT, createSchool, LESSONS, RING, seen, thinks } from "./learn";
import { places, plant } from "./redblack";
import { GOLDEN, least, seed } from "./seeds";
import { hashTree, hex } from "./sha";
import {
  dice,
  GAP,
  GRID,
  type Ink,
  type Inks,
  LINES,
  LOW,
  MANY,
  mix,
  Stones,
  TAU,
  under,
  WIDE,
} from "./stones";
import type { Knob } from "./wheel";

export type Spot = readonly [x: number, high: number, z: number];
/** Draws what is not made of stone. */
export interface Pen {
  line(a: Spot, b: Spot, wide: number, ink: Ink, clear?: number): void;
  dot(a: Spot, wide: number, ink: Ink): void;
  /** Writes it there. side: only if you look from the side. */
  word(a: Spot, text: string, size: number, ink: Ink, side?: boolean): void;
}
/**
 * One picture, and the numbers it hangs on. What you see is x and y. The first
 * number is the one you don't see, unless you look from the side: there it is the
 * height.
 */
export interface Figure {
  id: string;
  icon: string;
  name(v: number[]): string;
  knobs: Knob[];
  /** From where it looks best, in degrees. 90 is from above. */
  tilt: number;
  /** When it runs by itself: where it stops for a moment, and where it ends. */
  stops: number[];
  /** And from where you look at it then. */
  then: number;
  /** How fast the stones follow. */
  quick: number;
  /** The wheel turned number k. Other numbers can depend on it. */
  turned?(v: number[], k: number): number[];
  lay(v: number[], to: Stones, inks: Inks): void;
  draw(v: number[], now: Stones, pen: Pen, inks: Inks): void;
  /** A number in it means: here is what this knob shows. */
  formula(v: number[]): Array<string | number>;
  /** What comes out. */
  comes(v: number[]): string;
  /** One sentence about it. */
  says(v: number[]): string;
  /** And one for when you look from the side: what the height is. */
  high: string;
}

const deg = (v: number) => `${Math.round(v)}°`;
const knobOf = (f: Figure, k: number, v: number) => f.knobs[k].show(v);
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** The place of this stone right now: the middle of its top. */
const top = (now: Stones, i: number): Spot => [
  now.at[i * 4],
  now.at[i * 4 + 2],
  now.at[i * 4 + 1],
];
/** Around the middle, clockwise from the top of the picture. */
const around = (turn: number, far: number): [x: number, z: number] => [
  far * Math.sin(turn),
  -far * Math.cos(turn),
];

// ── a coin rolls around a coin ───────────────────────────────────────────
/** It lifts off a little, and then it goes up with t. */
const FLIGHT = 1.35;
const climb = (t: number) => FLIGHT + (t / 360) * 2.5;
/** What is right behind the arm jumps up and comes to rest. */
const rise = (behind: number) =>
  behind <= 0 ? 0 : 1 - Math.exp(-3.4 * behind) * Math.cos(5 * behind);

const rolling: Figure = {
  id: "coin",
  icon: "💗",
  name: ([, k]) =>
    k === 1 ? "A coin rolls around a coin" : "A coin around a disc",
  knobs: [
    {
      ...{ name: "t", from: 0, to: 360, start: 0, round: 360, step: 6 },
      ...{ nice: [90, 180, 270], runs: 56, show: deg },
    },
    {
      ...{ name: "k", from: 1, to: 6, start: 1, round: 8, step: 1 },
      ...{ whole: true, runs: 0.7, show: String },
    },
  ],
  tilt: 52,
  stops: [360],
  then: 14,
  quick: 26,
  lay([t, k], to, inks) {
    const u = (t / 360) * TAU;
    const when = passes(k);
    const own = inCoin(k);
    const disc = k * coin(k);
    for (let i = 0; i < MANY - own; i++) {
      const [x, z] = [GRID[i * 2], GRID[i * 2 + 1]];
      const up = when[i] < u ? rise(u - when[i]) : 0;
      const hill = Math.max(0, 1 - (x * x + (z - 0.7) ** 2) / 8);
      to.put(i, x, z, LOW + up * (0.26 + 0.42 * hill));
      // Every coin's worth of area has its own shade, so you can count them.
      const slice = Math.floor(swept(when[i], k)) % 2;
      const own = Math.hypot(x, z) < disc ? inks.lav : inks.coral;
      const skin = slice ? mix(own, inks.wine, 0.3) : own;
      to.paint(i, up ? mix(inks.pale, skin, clamp(up * 1.5)) : inks.pale);
    }
    // The coin is as many stones as fit in it.
    const turn = u * (k + 1);
    const [cx, cz] = around(u, (k + 1) * coin(k));
    for (let j = 0; j < own; j++) {
      const [x, z] = [GRID[j * 2], GRID[j * 2 + 1]];
      to.put(
        MANY - 1 - j,
        cx + x * Math.cos(turn) - z * Math.sin(turn),
        cz + x * Math.sin(turn) + z * Math.cos(turn),
        climb(t),
        GAP,
        0.16,
        -turn,
      );
      const mark = Math.abs(x) < GAP * 0.6 && z > -GAP / 2;
      to.paint(MANY - 1 - j, mark ? inks.ink : inks.lav);
    }
  },
  draw([t, k], _, pen_, inks) {
    const at = (s: number): Spot => {
      const [x, z] = pen((s / 360) * TAU, k);
      return [x, climb(s), z];
    };
    const STEP = 3 / k;
    for (let s = 0; s < t; s += STEP)
      pen_.line(at(s), at(Math.min(t, s + STEP)), 0.034, inks.coral);
    const here = at(t);
    pen_.line([0, here[1], 0], here, 0.014, inks.ink);
    pen_.line([here[0], LOW, here[2]], here, 0.01, inks.ink, 0.5);
    // The number that you can't see from above is as high as this.
    pen_.line([0, 0.4, 0], [0, climb(360), 0], 0.01, inks.ink, 0.45);
    for (const s of [90, 180, 270, 360])
      pen_.word([0.3, climb(s), 0], deg(s), 0.24, inks.ink, true);
    pen_.dot(here, 0.1, inks.coral);
  },
  formula: ([, k]) => {
    const n = k + 1;
    return [
      `x = ${n} sin t − sin ${n}t\ny = ${n} cos t − cos ${n}t\nt = `,
      0,
      "   k = ",
      1,
    ];
  },
  comes: ([t, k]) =>
    `${swept((t / 360) * TAU, k).toFixed(1)} of ${(k + 1) * (k + 2)} coins`,
  says: ([t, k]) =>
    t < 8
      ? "Turn the wheel. One number, t, moves both x and y."
      : t < 352
        ? "The arm adds up the area. That is the integral."
        : k === 1
          ? "Once around. The coin itself turned twice, and the heart is 6 coins big."
          : `Once around: ${(k + 1) * (k + 2)} coins big, and the coin turned ${k + 1} times.`,
  high: "The height is t. From above you never see it.",
};

// ── times tables ─────────────────────────────────────────────────────────
const many = new Float32Array(MANY);
const LAYERS = (i: number, n: number) => 1 + (i / n) * 2.6;
const ORD = ["", "", "two", "three", "four", "five", "six", "seven", "eight"];
const times: Figure = {
  id: "times",
  icon: "✖️",
  name: ([k]) =>
    Number.isInteger(k) && ORD[k]
      ? `The ${ORD[k]} times table`
      : `The ${knobOf(times, 0, k)} times table`,
  knobs: [
    {
      ...{ name: "k", from: 1, to: 8, start: 2, round: 1, step: 0.05 },
      ...{ nice: [2, 3, 4, 5, 6, 7], fast: 4, runs: 0.16 },
      show: (v) => v.toFixed(2).replace(/\.?0+$/, ""),
    },
    {
      ...{ name: "n", from: 6, to: 240, start: 180, round: 60, step: 6 },
      ...{ whole: true, fast: 4, runs: 30, show: String },
    },
  ],
  tilt: 90,
  stops: [2, 3, 4],
  then: 20,
  quick: 20,
  lay([k, n], to, inks) {
    // Where many threads cross, the stones go up: like light in a cup.
    many.fill(0);
    for (let i = 1; i < n; i++) {
      const [a, b] = [spot(i, n), spot(i * k, n)];
      const steps = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / GAP);
      for (let s = 0; s <= steps; s++) {
        const at = s / Math.max(1, steps);
        const j = under(a[0] + (b[0] - a[0]) * at, a[1] + (b[1] - a[1]) * at);
        if (j >= 0) many[j] += 180 / n;
      }
    }
    for (let i = 0; i < MANY; i++) {
      const [x, z] = [GRID[i * 2], GRID[i * 2 + 1]];
      const up = 1 - Math.exp(-((many[i] / 7) ** 1.5));
      to.put(i, x, z, LOW + up * 0.8);
      to.paint(i, mix(inks.pale, inks.coral, clamp(up * 1.3)));
    }
  },
  draw([k, n], _, pen, inks) {
    for (let i = 1; i < n; i++) {
      const [a, b] = [spot(i, n), spot(i * k, n)];
      const high = LAYERS(i, n);
      pen.line(
        [a[0], high, a[1]],
        [b[0], high, b[1]],
        0.011,
        mix(inks.wine, inks.lav, i / n),
        0.75,
      );
    }
    for (let i = 0; i < n; i++) {
      const a = spot(i, n);
      pen.dot([a[0], LAYERS(i, n), a[1]], n > 90 ? 0.03 : 0.055, inks.ink);
    }
    for (const part of [0.25, 0.5, 0.75])
      pen.word(
        [3.3, LAYERS(part, 1), 0],
        `i = ${Math.round(n * part)}`,
        0.24,
        inks.ink,
        true,
      );
  },
  formula: () => ["a thread from i to k · i\nk = ", 0, "   n = ", 1],
  comes: () => "",
  says: ([k]) => {
    const near = Math.round(k);
    if (Math.abs(k - near) > 0.001) return "Stop at a whole number.";
    if (near === 1) return "Once is where it was. Now turn.";
    if (near === 2) return "The same heart, out of straight lines.";
    if (near === 3) return "So the sun shines into your cup.";
    return `${near - 1} notches.`;
  },
  high: "The height is i: thread after thread, one higher than the other.",
};

// ── a grid, to the power of p ────────────────────────────────────────────
const POWER_OF: Record<string, string> = {
  "1": "A coin",
  "2": "A coin, squared",
  "3": "A coin, cubed",
};
const POWERS: Record<string, string> = {
  "0.5": "The square root: half of a lying eight.",
  "1": "One coin, made of hexagons. Now turn.",
  "2": "Squared, it is the same heart. And every hexagon still is one.",
  "3": "It covers itself, but it never touches. Look from the side.",
};
const power: Figure = {
  id: "power",
  icon: "🔷",
  name: ([p]) =>
    POWER_OF[String(p)] ?? `A coin, to the power of ${knobOf(power, 0, p)}`,
  knobs: [
    {
      ...{ name: "p", from: 0.5, to: 4, start: 1, round: 1, step: 0.05 },
      ...{ nice: [0.5, 1, 1.5, 2, 3, 4], runs: 0.28 },
      show: (v) => v.toFixed(2).replace(/\.?0+$/, ""),
    },
    {
      ...{ name: "q", from: -1, to: 1, start: 0, round: 1, step: 0.05 },
      ...{ nice: [0], runs: 0.3 },
      show: (v) =>
        v
          .toFixed(2)
          .replace(/^-?0\.00$/, "0")
          .replace("-", "−"),
    },
  ],
  tilt: 62,
  stops: [1, 2, 3],
  then: 16,
  quick: 24,
  lay([p, q], to, inks) {
    const low = 0.45 + (0.55 * Math.abs(p - 1) * Math.PI) / 2;
    for (let i = 0; i < MANY; i++) {
      const [x, z] = [GRID[i * 2] / WIDE, GRID[i * 2 + 1] / WIDE];
      const b = bend(x, z, p, q);
      const wide = (GAP / WIDE) * b.wide;
      to.put(
        i,
        b.x,
        b.z,
        // What you can't see from above: how far it has turned.
        low + 0.55 * b.turn,
        wide,
        Math.min(0.24, wide),
        b.turn,
      );
      const line = [0, 1, 2].some((k) => LINES[i * 3 + k] % 7 === 0);
      const edge = Math.hypot(x, z);
      to.paint(i, line ? inks.pale : mix(inks.wine, inks.coral, edge ** 1.5));
    }
  },
  draw() {},
  formula: ([, q]) => [`z → z^${q ? "(p + iq)" : "p"}\np = `, 0, "   q = ", 1],
  comes: ([p, q]) => (q ? "" : `${bentArea(p).toFixed(1)} coins`),
  says: ([p, q]) =>
    q
      ? "A power can turn, too. The hexagons don't mind."
      : (POWERS[String(p)] ??
        "Everything turns and grows, and no angle changes."),
  high: "The height is how far each stone has turned. So nothing touches.",
};

// ── a network learns it ──────────────────────────────────────────────────
const schools = new Map<number, ReturnType<typeof createSchool>>();
function after(lessons: number, start: number) {
  if (!schools.has(start)) schools.set(start, createSchool(start * 7));
  return schools.get(start)!(Math.round(lessons));
}
let right = 0;
const learning: Figure = {
  id: "learn",
  icon: "🧠",
  name: () => "It learns the heart",
  knobs: [
    {
      ...{ name: "lesson", from: 0, to: LESSONS, start: 0, round: 50, step: 1 },
      ...{ whole: true, runs: 17, show: String },
    },
    {
      ...{ name: "start", from: 1, to: 12, start: 1, round: 12, step: 1 },
      ...{ whole: true, runs: 1, show: String },
    },
  ],
  tilt: 46,
  stops: [LESSONS],
  then: 88,
  quick: 14,
  lay([lesson, start], to, inks) {
    const w = after(lesson, start);
    const inside = passes(1);
    right = 0;
    for (let i = 0; i < MANY; i++) {
      const [x, z] = [GRID[i * 2], GRID[i * 2 + 1]];
      const sure = thinks(w, x, z);
      const good = sure > 0.5 === inside[i] < Infinity;
      if (good) right++;
      to.put(i, x, z, LOW + sure * 0.62);
      to.paint(
        i,
        good
          ? mix(inks.pale, inks.coral, sure)
          : mix(inks.pale, inks.lav, 0.35 + Math.abs(sure - 0.5) * 1.3),
      );
    }
  },
  draw([lesson, start], _, pen, inks) {
    // The network floats above what it thinks: two numbers in, two rings, one out.
    const w = after(lesson, start);
    const node = (i: number, far: number, high: number): Spot => {
      const [x, z] = around(((i + 0.5) / RING) * TAU, far);
      return [x, high, z];
    };
    const ins: Spot[] = [
      [-0.5, 1.5, 0],
      [0.5, 1.5, 0],
    ];
    const ring1 = Array.from({ length: RING }, (_, i) => node(i, 2, 2.2));
    const ring2 = Array.from({ length: RING }, (_, i) => node(i, 1.3, 3.1));
    const out: Spot = [0, 3.9, 0];
    const wire = (a: Spot, b: Spot, v: number) => {
      const strong = Math.min(1, Math.abs(v) / 2);
      if (strong > 0.04)
        pen.line(
          a,
          b,
          0.006 + strong * 0.022,
          v > 0 ? inks.coral : inks.lav,
          0.12 + strong * 0.8,
        );
    };
    ring1.forEach((b, i) => {
      ins.forEach((a, k) => wire(a, b, w[AT.one + i * 2 + k]));
      ring2.forEach((c, j) => wire(b, c, w[AT.two + j * RING + i]));
    });
    ring2.forEach((a, i) => wire(a, out, w[AT.out + i]));
    [...ins, ...ring1, ...ring2].forEach((a) => pen.dot(a, 0.07, inks.ink));
    pen.dot(out, 0.13, inks.coral);
  },
  formula: () => ["w ← w − η · ∂E/∂w\nlesson ", 0, "   start ", 1],
  comes: () => `${Math.round((right / MANY) * 100)} % right`,
  says: ([lesson]) =>
    lesson < 1
      ? "It knows nothing yet. Turn, and it learns."
      : lesson < LESSONS * 0.9
        ? `${seen(lesson).toLocaleString("en").replace(/,/g, " ")} points, each with one word: in or out.`
        : "Nobody told it the formula. Turn back, and it forgets.",
  high: "Two numbers go in at the bottom. On top comes out: in, or not.",
};

// ── one angle ────────────────────────────────────────────────────────────
const PETALS = 34;
/** How wide a petal is, from the head of the flower to its tip: 32 stones. */
const PETAL = [1, 2, 3, 4, 4, 4, 4, 3, 3, 2, 1, 1];
const LEAF = PETAL.flatMap((n, u) =>
  Array.from({ length: n }, (_, v) => [u, v - (n - 1) / 2]),
);
const SEEDS = MANY - PETALS * LEAF.length;
const HEAD = 2.05 / Math.sqrt(SEEDS);
const LINED = [360, 180, 120, 90, 72, 60, 45, 40, 36, 144, 135, 108, 150, 160];
const flower: Figure = {
  id: "seed",
  icon: "🌻",
  name: () => "One angle makes a flower",
  knobs: [
    {
      ...{ name: "α", from: 0, to: 180, start: 120, round: 4, step: 0.1 },
      ...{ nice: [GOLDEN], fast: 24, runs: 2.2 },
      show: (v) => `${v.toFixed(1)}°`,
    },
    {
      ...{ name: "n", from: 1, to: SEEDS, start: SEEDS, round: 120, step: 5 },
      ...{ whole: true, fast: 6, runs: 200, show: String },
    },
  ],
  tilt: 60,
  stops: [120, GOLDEN],
  then: 88,
  quick: 16,
  lay([angle, n], to, inks) {
    for (let i = 0; i < SEEDS; i++) {
      const [turn, r] = seed(i, angle);
      const [x, z] = around(turn, r * HEAD);
      const part = i / SEEDS;
      to.put(i, x, z, 0.5 + 0.55 * (1 - part), i < n ? GAP * 0.84 : 0);
      const arm = (i % 34) / 34;
      const skin = mix(inks.black, inks.wine, 0.25 + 0.75 * part);
      to.paint(i, mix(skin, inks.gold, part > 0.9 ? 0.55 : arm * 0.32));
    }
    const open = HEAD * Math.sqrt(n) + 0.08;
    for (let p = 0; p < PETALS; p++) {
      const turn = (((n + p) * angle) / 360) * TAU;
      LEAF.forEach(([u, v], j) => {
        const far = open + u * 0.115;
        const i = SEEDS + p * LEAF.length + j;
        const [x, z] = around(turn, far);
        const side = v * GAP * 0.9;
        const high = 0.36 + 0.34 * Math.sin((u / 11) * 2.6) + (p % 3) * 0.05;
        to.put(
          i,
          x + side * Math.cos(turn),
          z + side * Math.sin(turn),
          high,
          GAP * 0.98,
          0.1,
          -turn,
        );
        to.paint(i, mix(inks.coral, inks.gold, clamp(0.25 + u / 9)));
      });
    }
  },
  draw() {},
  formula: () => ["seed i:  turn i · α,  √i away\nα = ", 0, "   n = ", 1],
  comes: ([angle, n]) =>
    n > 60 ? `${Math.round(least(angle, n) * 100)} % room` : "",
  says: ([angle]) => {
    if (Math.abs(angle - GOLDEN) < 0.02)
      return "137.5°: here everyone has room, however many come.";
    const n = [1, 2, 3, 4, 5, 6, 7, 8].find(
      (k) => Math.abs(((angle * k) / 360) % 1) < 1e-4 && angle > 0,
    );
    if (n) return `${n} lines, and a lot of empty space.`;
    return LINED.some((a) => Math.abs(a - angle) < 1)
      ? "A little more, and the lines start to turn."
      : "One angle has room for everyone. Find it.";
  },
  high: "The height is i. The first seed is on top, in the middle.",
};

// ── a tree of hashes ─────────────────────────────────────────────────────
const LEAVES = 64;
export const THINGS = Array.from(
  "🍎🍋🥕🌽🍇🍓🥦🍄🌶️🥥🍒🥝🍑🍉🫐🧅🧄🥔🍆🥑🌰🍞🧀🥚🍯🫖☕🍵🧂🫒🥬🍐🍊🍌🍍🥭🐝🐞🦋🐌🐢🐙🐟🦀🐬🐋🦊🐻🐨🦉🦆🐧🌲🌵🌷🌻⭐🌙⚡🔥💧🎈🎲🔑".matchAll(
    /\p{Extended_Pictographic}\uFE0F?/gu,
  ),
  (m) => m[0],
);
/** What lies in each leaf. It stays there until you change it. */
const lying = Array.from({ length: LEAVES }, (_, i) => i);
const text = new TextEncoder();
const grownFrom = () => hashTree(lying.map((t) => text.encode(THINGS[t])));
let tree = grownFrom();
/** You just put something else in the leaf in your hand. */
let fresh = false;
const LEVELS = Math.log2(LEAVES);
/** The stones on the outside leave the ground, and are the tree. */
const knot = (level: number, j: number) => MANY - 2 ** level - j;
const hashes: Figure = {
  id: "hash",
  icon: "🌳",
  name: () => "A tree of hashes",
  knobs: [
    {
      ...{ name: "leaf", from: 0, to: LEAVES - 1, start: 9, round: LEAVES },
      ...{ step: 1, whole: true, runs: 7, show: (v) => String(v + 1) },
    },
    {
      ...{ name: "is", from: 0, to: THINGS.length - 1, start: 9, round: 24 },
      ...{ step: 1, whole: true, runs: 6, show: (v) => THINGS[v] },
    },
  ],
  tilt: 48,
  stops: [LEAVES - 1],
  then: 90,
  quick: 9,
  turned([leaf, thing], k) {
    fresh = k === 1;
    if (fresh) {
      lying[leaf] = thing;
      tree = grownFrom();
    }
    return [leaf, lying[leaf]];
  },
  lay([leaf], to, inks) {
    to.ground(inks, MANY - LEAVES * 2 + 1);
    tree.forEach((row, level) =>
      row.forEach((hash, j) => {
        const i = knot(level, j);
        const far = 3.1 * (level / LEVELS) ** 0.85;
        const turn = ((j + 0.5) / row.length) * TAU;
        const [x, z] = around(turn, far);
        const wide = 0.24 + 0.34 * (1 - level / LEVELS);
        to.put(i, x, z, 3.5 - level * 0.42, wide, 0.16, -turn);
        const held = leaf >> (LEVELS - level);
        // Your way up, and what somebody else has to show you.
        const mine = held === j;
        const proof = level > 0 && (held ^ 1) === j;
        // Everybody else looks like their hash.
        const own = mix(inks.pale, inks.lav, hash[0] / 300);
        to.paint(
          i,
          mine
            ? mix(inks.coral, inks.wine, hash[0] / 400)
            : proof
              ? inks.mint
              : own,
          mine || proof ? 0.12 : 0,
        );
      }),
    );
  },
  draw([leaf], now, pen, inks) {
    for (let level = 1; level <= LEVELS; level++)
      for (let j = 0; j < 2 ** level; j++) {
        const held = leaf >> (LEVELS - level);
        const [mine, proof] = [held === j, (held ^ 1) === j];
        const [a, b] = [knot(level, j), knot(level - 1, j >> 1)];
        pen.line(
          top(now, a),
          top(now, b),
          mine ? 0.045 : proof ? 0.03 : 0.012,
          mine ? inks.coral : proof ? inks.mint : inks.ink,
          mine || proof ? 1 : 0.4,
        );
      }
    for (let j = 0; j < LEAVES; j++) {
      const [x, high, z] = top(now, knot(LEVELS, j));
      const held = j === leaf;
      pen.word(
        [x * 1.03, high + (held ? 0.34 : 0.14), z * 1.03],
        THINGS[lying[j]],
        held ? 0.56 : 0.27,
        inks.ink,
      );
    }
  },
  formula: () => ["parent = hash(left, right)\nleaf ", 0, "   is ", 1],
  comes: () => `root ${hex(tree[0][0]).slice(0, 8)}`,
  says: ([, thing]) =>
    fresh
      ? "One leaf is new: 7 stones change, up to the root. 120 stay."
      : `${LEVELS} green stones prove that ${THINGS[thing]} is in it. Nobody has to see the rest.`,
  high: "The height is how much it stands for. The root knows all 64.",
};

// ── a sorted set ─────────────────────────────────────────────────────────
const NUMBERS = 99;
const ROW = Array.from({ length: NUMBERS }, (_, i) => i + 1);
const MIXED = (() => {
  const roll = dice(11);
  return ROW.map((n) => [roll(), n])
    .sort((a, b) => a[0] - b[0])
    .map((p) => p[1]);
})();
const ORDERS = ["mixed", "1, 2, 3", "no rule"];
const planted = new Map<string, ReturnType<typeof grown>>();
function grown(n: number, order: number) {
  const tree = plant((order ? ROW : MIXED).slice(0, n), order < 2);
  return { ...tree, ...places(tree) };
}
function grow(n: number, order: number) {
  const key = `${n}:${order}`;
  if (!planted.has(key)) planted.set(key, grown(n, order));
  return planted.get(key)!;
}
const sorted: Figure = {
  id: "set",
  icon: "🌲",
  name: () => "A set that sorts itself",
  knobs: [
    {
      ...{ name: "n", from: 1, to: NUMBERS, start: 1, round: 33, step: 1 },
      ...{ whole: true, runs: 9, show: String },
    },
    {
      ...{ name: "in order", from: 0, to: 2, start: 0, round: 6, step: 1 },
      ...{ whole: true, runs: 0.5, show: (v) => ORDERS[v] },
    },
  ],
  tilt: 44,
  stops: [NUMBERS],
  then: 90,
  quick: 9,
  lay([n, order], to, inks) {
    to.ground(inks);
    const { knots, deep, rank } = grow(n, order);
    const most = Math.max(...deep);
    knots.forEach((k, i) => {
      const part = deep[i] / Math.max(6, most);
      const turn = ((rank[i] + 0.5) / n) * TAU;
      const far = 3.15 * part ** 0.9;
      const [x, z] = around(turn, far);
      const wide = clamp(0.5 - n * 0.0022 - part * 0.12, 0.17, 0.5);
      to.put(MANY - 1 - i, x, z, 3.5 - part * 2.7, wide, 0.16, -turn);
      const last = i === n - 1;
      to.paint(
        MANY - 1 - i,
        order < 2 ? (k.red ? inks.coral : inks.black) : inks.lav,
        last ? 0.25 : 0,
      );
    });
  },
  draw([n, order], now, pen, inks) {
    const { knots } = grow(n, order);
    knots.forEach((k, i) => {
      if (k.up < 0) return;
      pen.line(
        top(now, MANY - 1 - i),
        top(now, MANY - 1 - k.up),
        0.016,
        k.red && order < 2 ? inks.coral : inks.ink,
        0.7,
      );
    });
    knots.forEach((k, i) => {
      const [x, high, z] = top(now, MANY - 1 - i);
      pen.word(
        [x, high + 0.1, z],
        String(k.key),
        now.at[(MANY - 1 - i) * 4 + 3] * 0.62,
        inks.white,
      );
    });
  },
  formula: () => ["left < number < right\nn = ", 0, "   in order: ", 1],
  comes: ([n, order]) => {
    const steps = Math.max(...grow(n, order).deep) + 1;
    return `${steps} ${steps === 1 ? "step" : "steps"} to any`;
  },
  says: ([n, order]) => {
    const { turns } = grow(n, order);
    if (order === 2)
      return "Without red and black, a sorted row is one long way.";
    if (!turns) return "Small ones go left, large ones go right.";
    return `It turned a part of itself ${turns} ${turns === 1 ? "time" : "times"}, and so it stays flat.`;
  },
  high: "The height is how many steps it still takes from the root.",
};

export const FIGURES: Figure[] = [
  rolling,
  times,
  power,
  learning,
  flower,
  hashes,
  sorted,
];
