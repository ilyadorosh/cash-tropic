import { type Figure, FIGURES } from "../t/figures";
import { bend, spot } from "../t/heart";
import { LESSONS, createSchool, thinks } from "../t/learn";
import { GOLDEN, seed } from "../t/seeds";
import { WIDE } from "../t/stones";
import {
  CELLS,
  EVERY,
  INK,
  LOTS,
  passes,
  type Places,
  QUARTER,
  rolled,
  type Wish,
} from "./quarter";

/**
 * The same figures as in /t, only that here they move a part of the town: each
 * says where the houses stand and how high they are, or where the hills are.
 */
export interface Turn extends Figure {
  grow(v: number[], to: Places, wish: Wish): void;
}
const of = (id: string) => FIGURES.find((f) => f.id === id)!;

const coin: Turn = {
  ...of("coin"),
  grow: ([t, k], to, wish) => rolled(t, k, to, wish),
  says: ([t, k]) =>
    t < 8
      ? "Turn the wheel. A round square rolls off, and leaves a town behind."
      : t < 352
        ? "Where the arm has been, houses grow. That is an integral."
        : k === 1
          ? "One number makes the whole quarter. It is as big as six of the squares."
          : `${(k + 1) * (k + 2)} squares big, and the coin turned ${k + 1} times.`,
  high: "The further in, the higher. So it is a hill of roofs.",
};

const crowd = new Float32Array(QUARTER.r * 2 * QUARTER.r * 2);
const times: Turn = {
  ...of("times"),
  grow([k, n], to, wish) {
    // Where many threads cross, people build higher.
    const wide = QUARTER.r * 2;
    crowd.fill(0);
    for (let i = 1; i < n; i++) {
      const [a, b] = [spot(i, n), spot(i * k, n)];
      const steps = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) * CELLS);
      for (let s = 0; s <= steps; s++) {
        const at = s / Math.max(1, steps);
        const x = (a[0] + (b[0] - a[0]) * at) * CELLS + QUARTER.r;
        const z = (a[1] + (b[1] - a[1]) * at) * CELLS + QUARTER.r;
        crowd[Math.floor(x) + wide * Math.floor(z)] += 180 / n;
      }
    }
    wish.clear();
    const near = to.wide > 1 ? 1 : 0;
    for (let i = 0; i < to.many; i++) {
      const [x, z] = [to.at[i * 2], to.at[i * 2 + 1]];
      const [a, b] = [x, z].map((v) => Math.floor(v * CELLS + QUARTER.r));
      let sum = 0;
      for (let q = -near; q <= near; q++)
        for (let p = -near; p <= near; p++)
          sum += crowd[a + p + wide * (b + q)] ?? 0;
      const many = sum / (near * 2 + 1) ** 2;
      const up = 1 - Math.exp(-((many / 3.4) ** 1.5));
      wish.put(
        x,
        z,
        to.wide,
        up * 12,
        up > 0.55 ? INK.coral : up > 0.3 ? INK.gold : INK.wine,
      );
    }
  },
  high: "Where many threads cross, the town is high.",
};

const power: Turn = {
  ...of("power"),
  grow([p, q], to, wish) {
    wish.clear();
    const half = (Math.abs(p - 1) * Math.PI) / 2;
    // Hills have to be closed, so every piece is a little wider than its place.
    const step = to.wide > 1 ? 4 : 1.25;
    for (let i = 0; i < to.many; i++) {
      const [x, z] = [to.at[i * 2] / WIDE, to.at[i * 2 + 1] / WIDE];
      const b = bend(x, z, p, q);
      const edge = Math.hypot(x, z);
      wish.put(
        b.x,
        b.z,
        Math.min(9, (step / WIDE) * b.wide),
        3 + 2.2 * (b.turn + half),
        edge > 0.8 ? INK.lav : edge > 0.45 ? INK.coral : INK.wine,
      );
    }
  },
  says: (v) =>
    v[1] === 0 && v[0] === 1
      ? "One round block of houses. Now turn."
      : v[1] === 0 && v[0] === 2
        ? "Squared, it is the same heart. Every house is still a square."
        : of("power").says(v),
  high: "The height is how far each house has turned. So it winds like stairs.",
};

let right = 0;
const schools = new Map<number, ReturnType<typeof createSchool>>();
const learn: Turn = {
  ...of("learn"),
  grow([lesson, start], to, wish) {
    if (!schools.has(start)) schools.set(start, createSchool(start * 7));
    const w = schools.get(start)!(Math.min(LESSONS, Math.round(lesson)));
    const inside = passes(to, 1);
    wish.clear();
    right = 0;
    for (let i = 0; i < to.many; i++) {
      const [x, z] = [to.at[i * 2], to.at[i * 2 + 1]];
      const sure = thinks(w, x, z);
      const good = sure > 0.5 === inside[i] < Infinity;
      if (good) right += 100 / to.many;
      wish.put(x, z, to.wide, sure * 7.4, good ? INK.coral : INK.lav);
    }
  },
  comes: () => `${Math.round(right)} % right`,
  high: "The height is how sure it is that a house belongs there.",
};

/** So many houses have room here. */
const SEEDS = 240;
const flower: Turn = {
  ...of("seed"),
  knobs: [
    of("seed").knobs[0],
    { ...of("seed").knobs[1], to: SEEDS, start: SEEDS, round: 80, step: 2 },
  ],
  stops: [120, GOLDEN],
  grow([angle, n], _, wish) {
    wish.clear();
    const far = (QUARTER.r - 2.5) / Math.sqrt(SEEDS) / CELLS;
    const many = Math.round(n);
    for (let i = 0; i < many; i++) {
      const [turn, r] = seed(i, angle);
      const arm = i % 13;
      wish.put(
        Math.sin(turn) * r * far,
        -Math.cos(turn) * r * far,
        3,
        2.5 + 7 * (1 - i / SEEDS) ** 1.6,
        arm < 3 ? INK.gold : arm < 8 ? INK.coral : INK.wine,
      );
    }
  },
  high: "The first house stands in the middle, and it is the highest.",
};

/** What the wheel in the town can turn. */
export const TURNS: Turn[] = [coin, flower, power, times, learn];
export const placesFor = (houses: boolean) => (houses ? LOTS : EVERY);
