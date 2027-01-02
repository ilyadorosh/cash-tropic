import { GRID, MANY, TAU, WIDE } from "./stones";

/**
 * Three ways to the same heart. It is called a cardioid, and here it always has
 * the same size and lies in the same place: round at the bottom, and the notch is
 * at the top. In the picture x goes to the right and z goes down.
 */

/** A coin rolls around a disc that is k coins wide. So large is the coin. */
export const coin = (k: number) => 3 / (k + 2);
/** So many stones lie in one coin. */
export const inCoin = (k: number) => Math.round(MANY * (coin(k) / WIDE) ** 2);

/** Where the pen in its edge is, after the coin has gone so far around. */
export function pen(t: number, k: number): [x: number, z: number] {
  const a = coin(k);
  const n = k + 1;
  return [
    a * (n * Math.sin(t) - Math.sin(n * t)),
    -a * (n * Math.cos(t) - Math.cos(n * t)),
  ];
}
/** What the arm has swept until then, in coins. This is the integral. */
export const swept = (t: number, k: number) =>
  ((k + 1) * (k + 2) * (t - Math.sin(k * t) / k)) / TAU;
/** How long the line is until then, if the coin is 1 from its middle to its edge. */
export function drawn(t: number, k: number) {
  const arcs = Math.floor((k * t) / TAU + 1e-9);
  const rest = t - (arcs * TAU) / k;
  return (4 * (k + 1) * (arcs * 2 + 1 - Math.cos((k * rest) / 2))) / k;
}

/** For every place in this list (x, z, x, z …): when the arm passes it, or never. */
export function passedBy(places: ArrayLike<number>, k: number) {
  const STEPS = 2048;
  const turn = (x: number, z: number) => (Math.atan2(x, -z) + TAU) % TAU;
  const ways: Array<[turn: number, far: number]> = [];
  for (let i = 0; i <= STEPS; i++) {
    const [x, z] = pen((i / STEPS) * TAU, k);
    ways.push([i === STEPS ? TAU : i ? turn(x, z) : 0, Math.hypot(x, z)]);
  }
  const when = new Float32Array(places.length / 2).fill(Infinity);
  for (let i = 0; i < when.length; i++) {
    const [x, z] = [places[i * 2], places[i * 2 + 1]];
    const at = turn(x, z);
    let lo = 0;
    let hi = STEPS;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (ways[mid][0] <= at) lo = mid;
      else hi = mid;
    }
    const part = (at - ways[lo][0]) / Math.max(1e-9, ways[hi][0] - ways[lo][0]);
    const far = ways[lo][1] + (ways[hi][1] - ways[lo][1]) * part;
    if (Math.hypot(x, z) < far) when[i] = ((lo + part) / STEPS) * TAU;
  }
  return when;
}
const known = new Map<number, Float32Array>();
/** The same for all the stones. */
export function passes(k: number) {
  if (!known.has(k)) known.set(k, passedBy(GRID, k));
  return known.get(k)!;
}

/** The second way: points on a circle, and a thread from each i to k times i. */
export const spot = (i: number, many: number): [x: number, z: number] => [
  3 * Math.sin((i / many) * TAU),
  3 * Math.cos((i / many) * TAU),
];

/**
 * The third way: all points of one coin, as complex numbers, to the power of p.
 * At 1 it is still the coin, and squared it is the heart. The power can be a
 * complex number, too: q twists it. Gives back where a point goes, how much
 * larger everything gets there, and how far it turns. Nothing else happens to it,
 * so a small hexagon is still one.
 */
export function bend(x: number, z: number, p: number, q = 0) {
  // The coin touches 0 at its top. So nothing in it can go around 0.
  const re = 1 + z;
  const far = Math.max(1e-4, Math.hypot(re, x));
  const turn = Math.atan2(x, re);
  const fit = p <= 2 ? 1 : 3 / (2 ** p - 1);
  const to = far ** p * Math.exp(-q * turn) * fit;
  const way = p * turn + q * Math.log(far);
  return {
    x: to * Math.sin(way),
    z: to * Math.cos(way) - fit,
    wide: (Math.hypot(p, q) * to) / far,
    turn: way - turn + Math.atan2(q, p),
    /** The angle around 0 that you don't see from above. */
    way,
  };
}
/** How many coins that is, without the fit. */
export function bentArea(p: number) {
  let sum = 0;
  let c = 1;
  for (let n = 1; n < 4000; n++) {
    c *= (p - n + 1) / n;
    sum += n * c * c;
    if (c === 0) break;
  }
  return sum;
}
