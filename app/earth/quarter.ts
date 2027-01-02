import {
  AIR,
  at,
  BEET,
  BLUE,
  BRICK,
  COPPER,
  CREAM,
  type Earth,
  GRASS,
  OCHRE,
  PETAL,
  PURPLE,
  ROAD,
  ROOF,
  ROSE,
  SAGE,
  SOIL,
  SPROUT,
  STONE,
  TOMATO,
  WHEAT,
  WHITE,
  WINDOW,
} from "../engine/matter";
import { coin, passedBy, pen } from "../t/heart";
import { TAU } from "../t/stones";

/**
 * A quarter of the town that hangs on one number. On the meadow west of the
 * station a function says where a house stands and how high it is, or where the
 * ground goes up. You turn the wheel at its edge, and all of it moves.
 */
export const QUARTER = { x: 218, z: 160, r: 42, y: 44 };
/** Where the wheel stands. */
export const WHEEL = { x: 256.5, z: 187.5 };
const ACROSS = QUARTER.r * 2;
/** So many cells are 1 in the pictures of /t, where the heart is 4.5 high. */
export const CELLS = QUARTER.r / 3.5;
/** Nothing in it gets higher than this. */
const MOST = 24;

/** What a house or a hill is made of. */
export const INK = { coral: 0, wine: 1, lav: 2, mint: 3, gold: 4 } as const;
const WALLS = [ROSE, CREAM, SAGE, CREAM, OCHRE];
const ROOFS = [ROOF, BRICK, COPPER, BLUE, WHEAT];
const BLOOM = [TOMATO, BEET, PURPLE, SPROUT, PETAL];
/** And what you walk on. */
const [GREEN, LANE, SQUARE, MARK, HAND] = [GRASS, ROAD, STONE, WHITE, BLUE];

/** The places a function is asked about: x and z of each, as in /t. */
export interface Places {
  many: number;
  at: Float32Array;
  /** How wide a house is that stands there, in cells. */
  wide: number;
}
function places(step: number, wide: number): Places {
  const all: number[] = [];
  const end = Math.floor((QUARTER.r - wide / 2) / step);
  for (let j = -end; j <= end; j++)
    for (let i = -end - 1; i <= end; i++) {
      // Every other row is half a house further, so the lanes wind a little.
      const x = (i + (step > 1 ? (j & 1) / 2 : 0.5)) * step;
      const z = (j + (step > 1 ? 0 : 0.5)) * step;
      if (Math.hypot(x, z) + wide * 0.6 < QUARTER.r)
        all.push(x / CELLS, z / CELLS);
    }
  return { many: all.length / 2, at: new Float32Array(all), wide };
}
/** Three by three cells for a house, and a lane around it. */
export const LOTS = places(4, 3);
/** Every cell for itself: that makes hills. */
export const EVERY = places(1, 1);

/** What a function wants: how high it is where, and out of what. */
export class Wish {
  many = 0;
  readonly x = new Float32Array(EVERY.many);
  readonly z = new Float32Array(EVERY.many);
  readonly wide = new Float32Array(EVERY.many);
  readonly high = new Float32Array(EVERY.many);
  readonly ink = new Uint8Array(EVERY.many);
  /** A round square that rolls through the town, and the hand on it. */
  coin: { x: number; z: number; r: number; hand: number[] } | null = null;

  clear() {
    this.many = 0;
    this.coin = null;
    return this;
  }
  /** x and z as in /t, the rest in cells. */
  put(x: number, z: number, wide: number, high: number, ink: number) {
    const i = this.many++;
    this.x[i] = x * CELLS;
    this.z[i] = z * CELLS;
    this.wide[i] = wide;
    this.high[i] = Math.min(MOST - 3, high);
    this.ink[i] = ink;
  }
}

const known = new Map<string, Float32Array>();
/** When the arm has passed all of it: a house only stands where it fits in. */
export function passes(to: Places, k: number) {
  const key = `${to.wide} ${k}`;
  const before = known.get(key);
  if (before) return before;
  const all = new Float32Array(to.many);
  const half = (to.wide - 1) / 2 / CELLS;
  for (const [a, b] of half
    ? [
        [-half, -half],
        [half, -half],
        [-half, half],
        [half, half],
      ]
    : [[0, 0]])
    passedBy(
      to.at.map((v, i) => v + (i % 2 ? b : a)),
      k,
    ).forEach((t, i) => (all[i] = Math.max(all[i], t)));
  known.set(key, all);
  return all;
}
/** What is right behind the arm jumps up and comes to rest. */
const rise = (behind: number) =>
  behind <= 0 ? 0 : 1 - Math.exp(-3.4 * behind) * Math.cos(5 * behind);

/** A coin rolls around a disc that is k coins wide, and leaves a town behind. */
export function rolled(t: number, k: number, to: Places, wish: Wish) {
  const u = (t / 360) * TAU;
  const when = passes(to, k);
  const a = coin(k);
  const [cx, cz] = [
    (k + 1) * a * Math.sin(u),
    -(k + 1) * a * Math.cos(u),
  ] as const;
  const [px, pz] = pen(u, k);
  wish.clear();
  for (let i = 0; i < to.many; i++) {
    const [x, z] = [to.at[i * 2], to.at[i * 2 + 1]];
    const under = t < 360 && Math.hypot(x - cx, z - cz) < a;
    const up = when[i] < u && !under ? rise(u - when[i]) : 0;
    const hill = Math.max(0, 1 - (x * x + (z - 0.7) ** 2) / 8);
    // Every coin's worth of area has its own roofs, so you can count them.
    const swept =
      ((k + 1) * (k + 2) * (when[i] - Math.sin(k * when[i]) / k)) / TAU;
    const own = Math.hypot(x, z) < k * a ? INK.lav : INK.coral;
    wish.put(
      x,
      z,
      to.wide,
      up * (2.2 + 5.6 * hill),
      Math.floor(swept) % 2 ? INK.wine : own,
    );
  }
  // All the way around, and the heart is all there is.
  if (t < 360)
    wish.coin = {
      x: cx * CELLS,
      z: cz * CELLS,
      r: a * CELLS,
      hand: [px * CELLS, pz * CELLS],
    };
}

/** The ground of one column, and what stands on it, in one number. */
const code = (
  high: number,
  wall: number,
  top: number,
  cap: number,
  window: number,
  floor: number,
) =>
  high |
  (wall << 5) |
  (top << 11) |
  (cap << 17) |
  (window << 20) |
  (floor << 21);
const PLAIN = code(0, 0, 0, 0, 0, GREEN);

/** Turns wishes into ground. It remembers what it built, so little changes. */
export function createMason(put: (i: number, m: number) => void) {
  const stands = new Int32Array(ACROSS * ACROSS).fill(-1);
  const next = new Int32Array(ACROSS * ACROSS);
  const over = new Uint8Array(ACROSS * ACROSS);
  const { x: mx, z: mz, r, y } = QUARTER;

  function column(a: number, b: number, c: number) {
    const [high, wall, top] = [c & 31, (c >> 5) & 63, (c >> 11) & 63];
    const [cap, window, floor] = [(c >> 17) & 7, (c >> 20) & 1, c >> 21];
    const [x, z] = [mx - r + a, mz - r + b];
    put(at(x, y - 2, z), SOIL);
    put(at(x, y - 1, z), high && floor !== GREEN ? SOIL : floor);
    for (let j = 0; j < MOST; j++) {
      const m =
        j < high
          ? wall + (window && j & 1 ? WINDOW : 0)
          : j < high + cap
            ? top
            : AIR;
      put(at(x, y + j, z), m);
    }
  }

  return {
    /** Somebody may have dug here, so it looks at everything again. */
    forget: () => void stands.fill(-1),
    /** houses: with walls and roofs. Or else it is a hill, and it blooms. */
    build(wish: Wish, houses: boolean) {
      next.fill(PLAIN);
      over.fill(0);
      for (let i = 0; i < wish.many; i++) {
        const high = Math.round(wish.high[i]);
        if (high < 1) continue;
        const wide = Math.max(1, Math.round(wish.wide[i]));
        const a0 = Math.round(wish.x[i] + r - wide / 2);
        const b0 = Math.round(wish.z[i] + r - wide / 2);
        const ink = wish.ink[i];
        const lane = houses && wide > 2 ? 1 : 0;
        for (let b = b0 - lane; b < b0 + wide + lane; b++)
          for (let a = a0 - lane; a < a0 + wide + lane; a++) {
            if (a < 0 || b < 0 || a >= ACROSS || b >= ACROSS) continue;
            const c = a + ACROSS * b;
            const [p, q] = [a - a0, b - b0];
            const edge = Math.min(p, q, wide - 1 - p, wide - 1 - q);
            if (edge < 0) {
              if (!over[c]) next[c] = code(0, 0, 0, 0, 0, LANE);
              continue;
            }
            if (over[c] >= high) continue;
            over[c] = high;
            next[c] = houses
              ? code(
                  high,
                  WALLS[ink],
                  ROOFS[ink],
                  Math.min(3, edge + 1),
                  edge === 0 && (p + q) & 1 ? 1 : 0,
                  SQUARE,
                )
              : code(high, SOIL, BLOOM[ink], 1, 0, SQUARE);
          }
      }
      if (wish.coin) square(wish.coin);
      let many = 0;
      for (let c = 0; c < next.length; c++) {
        if (next[c] === stands[c]) continue;
        const [a, b] = [c % ACROSS, Math.floor(c / ACROSS)];
        if (Math.hypot(a + 0.5 - r, b + 0.5 - r) > r) continue;
        stands[c] = next[c];
        column(a, b, next[c]);
        many++;
      }
      return many;
    },
  };

  /** The coin lies on the ground: a round square with a line on it. */
  function square({ x, z, r: wide, hand }: NonNullable<Wish["coin"]>) {
    for (let b = 0; b < ACROSS; b++)
      for (let a = 0; a < ACROSS; a++) {
        const [dx, dz] = [a + 0.5 - r - x, b + 0.5 - r - z];
        const far = Math.hypot(dx, dz);
        if (far > wide) continue;
        const [hx, hz] = [hand[0] - x, hand[1] - z];
        const along = (dx * hx + dz * hz) / (wide * wide);
        const beside = Math.abs(dx * hz - dz * hx) / wide;
        const floor =
          along > 0 && beside < 0.9 ? HAND : far > wide - 1.3 ? MARK : SQUARE;
        next[a + ACROSS * b] = code(0, 0, 0, 0, 0, floor);
      }
  }
}

/** What stands there grows towards what the wheel wants, and never jumps. */
export function createGrowth(put: (i: number, m: number) => void) {
  const mason = createMason(put);
  const want = new Wish();
  const now = new Float32Array(EVERY.many);
  let busy = false;
  let houses = true;
  return {
    /** From here on it may be different from what it remembers. */
    forget() {
      mason.forget();
      busy = true;
    },
    ask(fill: (to: Places, wish: Wish) => void, built: boolean) {
      houses = built;
      fill(built ? LOTS : EVERY, want);
      busy = true;
    },
    /** Returns how many columns are different now. */
    step(dt: number) {
      if (!busy) return 0;
      busy = false;
      const near = 1 - Math.exp(-dt / 0.085);
      for (let i = 0; i < want.many; i++) {
        const to = want.high[i];
        const off = to - now[i];
        if (Math.abs(off) < 0.3) now[i] = to;
        else {
          now[i] += off * near;
          busy = true;
        }
      }
      now.fill(0, want.many);
      const high = want.high.slice(0, want.many);
      want.high.set(now.subarray(0, want.many));
      const many = mason.build(want, houses);
      want.high.set(high);
      return many;
    },
  };
}

/** How it stands there before anybody turned anything: a heart, out of houses. */
export function quarter(e: Earth, high: Uint8Array, wide: number) {
  const { x, z, r, y } = QUARTER;
  const { cells } = e;
  const level = (a: number, b: number, m: number) => {
    for (let j = high[a + wide * b]; j < y; j++) cells[at(a, j, b)] = SOIL;
    for (let j = y; j < high[a + wide * b]; j++) cells[at(a, j, b)] = AIR;
    cells[at(a, y - 2, b)] = SOIL;
    cells[at(a, y - 1, b)] = m;
    high[a + wide * b] = y;
  };
  // A lane all around it, and one to the platform.
  for (let b = z - r - 4; b < z + r + 5; b++)
    for (let a = x - r - 4; a < x + r + 5; a++) {
      const far = Math.hypot(a + 0.5 - x, b + 0.5 - z);
      const near = Math.hypot(a + 0.5 - WHEEL.x, b + 0.5 - WHEEL.z);
      if (far < r + 4 || near < 6)
        level(a, b, far > r && (far < r + 2.4 || near < 3.4) ? ROAD : GRASS);
    }
  for (let a = Math.round(WHEEL.x + 2); a < 292; a++) {
    const b = Math.round(
      186 - Math.sin(((a - 258) / 34) * Math.PI) * 2 - (a - 258) / 11,
    );
    for (let k = 0; k < 2; k++) {
      const top = high[a + wide * (b + k)];
      cells[at(a, top - 1, b + k)] = ROAD;
    }
  }
  const wish = new Wish();
  rolled(360, 1, LOTS, wish);
  createMason((i, m) => (cells[i] = m)).build(wish, true);
}
