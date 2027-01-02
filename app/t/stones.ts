/** The same stones make every figure. A figure only says where each one belongs. */

/** A colour. Every part goes from 0 to 1. */
export type Ink = readonly [red: number, green: number, blue: number];
export type Inks = Record<
  /** A stone that waits, and a line on the page. Both are different at night. */
  | ("pale" | "ink")
  | ("coral" | "wine" | "lav" | "mint" | "gold")
  /** Always black, and always white. */
  | ("black" | "white"),
  Ink
>;
export const mix = (a: Ink, b: Ink, k: number): Ink => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];

export const TAU = Math.PI * 2;
export const MANY = 2400;
/** They lie on a round ground, and this is how far it goes from the middle. */
export const WIDE = 3.5;
const SIN60 = Math.sqrt(3) / 2;
/** From one stone to the next. */
export const GAP = Math.sqrt((Math.PI * WIDE * WIDE) / (SIN60 * MANY));
/** How high the ground is. */
export const LOW = 0.1;

const FAR = Math.ceil(WIDE / GAP) * 2;
const LINE = FAR * 2 + 1;
const lying = new Int16Array(LINE * LINE).fill(-1);
/** In which line of the grid each place is, in all three directions. */
export const LINES = new Int8Array(MANY * 3);
/** A grid of hexagons, from the middle outwards: x and z of every place. */
export const GRID = (() => {
  const all: number[][] = [];
  for (let r = -FAR; r <= FAR; r++)
    for (let q = -FAR; q <= FAR; q++) {
      const x = (q + r / 2) * GAP;
      const z = r * SIN60 * GAP;
      const far = Math.round((x * x + z * z) * 1e6);
      if (far < WIDE * WIDE * 1.2e6) all.push([x, z, far, q, r]);
    }
  all.sort(
    (a, b) => a[2] - b[2] || Math.atan2(a[0], a[1]) - Math.atan2(b[0], b[1]),
  );
  const grid = new Float32Array(MANY * 2);
  all.slice(0, MANY).forEach(([x, z, , q, r], i) => {
    grid.set([x, z], i * 2);
    lying[(r + FAR) * LINE + q + FAR] = i;
    LINES.set([q, r, -q - r], i * 3);
  });
  return grid;
})();

/** Which place is here, or -1 next to the ground. */
export function under(x: number, z: number) {
  const r = z / (SIN60 * GAP);
  const q = x / GAP - r / 2;
  let a = Math.round(q);
  let b = Math.round(r);
  const c = Math.round(-q - r);
  const off = [Math.abs(a - q), Math.abs(b - r), Math.abs(c + q + r)];
  // All three together are 0. Whoever was rounded the most gives in.
  if (off[0] > off[1] && off[0] > off[2]) a = -b - c;
  else if (off[1] > off[2]) b = -a - c;
  if (Math.abs(a) > FAR || Math.abs(b) > FAR) return -1;
  return lying[(b + FAR) * LINE + a + FAR];
}

export class Stones {
  /** x, z, how high its top is, and how wide it is. */
  readonly at = new Float32Array(MANY * 4);
  /** How far it is turned, and how deep it goes down from its top. */
  readonly body = new Float32Array(MANY * 2);
  /** Its colour, and how much it shines by itself. */
  readonly skin = new Float32Array(MANY * 4);

  put(
    i: number,
    x: number,
    z: number,
    top: number,
    wide = GAP,
    deep = top,
    turn = 0,
  ) {
    this.at[i * 4] = x;
    this.at[i * 4 + 1] = z;
    this.at[i * 4 + 2] = top;
    this.at[i * 4 + 3] = wide;
    this.body[i * 2] = turn;
    this.body[i * 2 + 1] = deep;
  }
  paint(i: number, ink: Ink, shine = 0) {
    this.skin[i * 4] = ink[0];
    this.skin[i * 4 + 1] = ink[1];
    this.skin[i * 4 + 2] = ink[2];
    this.skin[i * 4 + 3] = shine;
  }
  /** Everybody from here on lies flat on the ground. */
  ground(inks: Inks, many = MANY, from = 0) {
    for (let i = from; i < many; i++) {
      this.put(i, GRID[i * 2], GRID[i * 2 + 1], LOW);
      this.paint(i, inks.pale);
    }
  }
}

/** Always the same dice, so everybody gets the same picture. */
export function dice(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
