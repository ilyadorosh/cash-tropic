import { passes } from "./heart";
import { dice, GRID, MANY } from "./stones";

/**
 * A small network that nobody tells the formula of the heart. It only sees points
 * and hears "in" or "out", and after every mistake the error goes back through it.
 * Two numbers go in, one comes out, and there are two rings in between.
 */
export const RING = 14;
const A = RING * 2;
const B = A + RING;
const C = B + RING * RING;
const D = C + RING;
const E = D + RING;
/** All weights in a row: into ring 1, its bias, into ring 2, its bias, out. */
export const WEIGHTS = E + 1;
export const AT = { one: 0, two: B, out: D } as const;

const one = new Float32Array(RING);
const two = new Float32Array(RING);
/** How sure it is that this point is in, from 0 to 1. */
export function thinks(w: Float32Array, x: number, z: number) {
  for (let i = 0; i < RING; i++)
    one[i] = Math.tanh(w[i * 2] * x + w[i * 2 + 1] * z + w[A + i]);
  let out = w[E];
  for (let j = 0; j < RING; j++) {
    let sum = w[C + j];
    for (let i = 0; i < RING; i++) sum += w[B + j * RING + i] * one[i];
    out += w[D + j] * (two[j] = Math.tanh(sum));
  }
  return 1 / (1 + Math.exp(-out));
}

/** How many points it sees before it changes. */
const SOME = 32;
/** How often it changes in lesson n. The first ones are short: there it learns most. */
const often = (n: number) => 1 + Math.floor(n / 10);
export const LESSONS = 150;

/** All lessons, one after the other. You can go back, then it has forgotten. */
export function createSchool(seed: number) {
  const roll = dice(seed);
  const inside = passes(1);
  const w = new Float32Array(WEIGHTS);
  for (let i = 0; i < WEIGHTS; i++)
    w[i] = (roll() * 2 - 1) * (i < B ? 1.6 : 0.5);
  const [m, v, g] = [0, 0, 0].map(() => new Float32Array(WEIGHTS));
  const book = [w.slice()];
  const back = new Float32Array(RING);

  let t = 0;
  function lesson() {
    for (let n = often(book.length); n > 0; n--) {
      g.fill(0);
      for (let s = 0; s < SOME; s++) {
        const i = Math.floor(roll() * MANY);
        const x = GRID[i * 2];
        const z = GRID[i * 2 + 1];
        // What it said minus what is true. From here it goes backwards.
        const wrong = thinks(w, x, z) - (inside[i] < Infinity ? 1 : 0);
        g[E] += wrong;
        back.fill(0);
        for (let j = 0; j < RING; j++) {
          g[D + j] += wrong * two[j];
          const e = wrong * w[D + j] * (1 - two[j] * two[j]);
          g[C + j] += e;
          for (let k = 0; k < RING; k++) {
            g[B + j * RING + k] += e * one[k];
            back[k] += e * w[B + j * RING + k];
          }
        }
        for (let k = 0; k < RING; k++) {
          const e = back[k] * (1 - one[k] * one[k]);
          g[k * 2] += e * x;
          g[k * 2 + 1] += e * z;
          g[A + k] += e;
        }
      }
      t++;
      // In the end it only changes a little.
      const step = 0.024 / (1 + t / 350);
      for (let i = 0; i < WEIGHTS; i++) {
        const e = g[i] / SOME;
        m[i] = m[i] * 0.9 + e * 0.1;
        v[i] = v[i] * 0.999 + e * e * 0.001;
        w[i] -=
          (step * m[i]) /
          (1 - 0.9 ** t) /
          (Math.sqrt(v[i] / (1 - 0.999 ** t)) + 1e-8);
      }
    }
    book.push(w.slice());
  }
  /** What it knows after so many lessons. */
  return (after: number) => {
    while (book.length <= after) lesson();
    return book[after];
  };
}
/** How many points it has seen by then. */
export function seen(lessons: number) {
  let all = 0;
  for (let n = 1; n <= lessons; n++) all += often(n) * SOME;
  return all;
}
