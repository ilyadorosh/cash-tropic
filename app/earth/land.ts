import {
  at,
  type Earth,
  GRASS,
  LEAF,
  NX,
  NY,
  NZ,
  ROCK,
  SOIL,
  turned,
  WATER,
  WOOD,
} from "../engine/matter";
import { campus, level, reserved } from "./campus";
import { cliff, field, sown } from "./field";
import { PIECES } from "./pieces";
import { quarter } from "./quarter";
import { beside, fuerth, plain, SIGHTS } from "./sights";
import { hills as eastern, LAKE, OLD, OLD_Z, out, town, yard } from "./town";

/** The collider: a circle deep below the meadow. */
export const RING = { x: 176, z: 172, y: 20, r: 88, parts: 120 };
export const ringAt = (i: number) => {
  const a = (i / RING.parts) * Math.PI * 2;
  return {
    x: RING.x + Math.cos(a) * RING.r,
    y: RING.y,
    z: RING.z + Math.sin(a) * RING.r,
  };
};

const hash = (x: number, z: number, seed: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) + seed * 69069;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const smooth = (t: number) => t * t * (3 - 2 * t);
export function noise(x: number, z: number, seed: number) {
  const a = Math.floor(x);
  const b = Math.floor(z);
  const u = smooth(x - a);
  const v = smooth(z - b);
  const mix = (p: number, q: number, t: number) => p + (q - p) * t;
  return mix(
    mix(hash(a, b, seed), hash(a + 1, b, seed), u),
    mix(hash(a, b + 1, seed), hash(a + 1, b + 1, seed), u),
    v,
  );
}
const step = (from: number, to: number, v: number) =>
  smooth(Math.max(0, Math.min(1, (v - from) / (to - from))));

/**
 * A meadow, a river from the mountains, a village, behind them the old town on
 * its hills, a campus in the south, and next to it Fürth. All from one number.
 * And by the station is a quarter that hangs on a number of its own.
 * The older versions are still here, to tell what somebody changed in them.
 */
export const VERSION = 4;
/** The river winds from the mountains to the front edge, and on from there. */
export const bed = (z: number) =>
  62 + 26 * Math.sin(z / 47 + 1) + 9 * Math.sin(z / 19);
/**
 * How high the ground lies, before anybody has built on it. It knows that for
 * the country around as well, so the hills don't end where the land does.
 */
export function valley(x: number, z: number, seed = 7, version = VERSION) {
  const rough =
    noise(x / 64, z / 64, seed) * 10 +
    noise(x / 23, z / 23, seed + 1) * 5 +
    noise(x / 9, z / 9, seed + 2) * 1.6;
  // Flat enough in the middle to build on.
  const calm = step(70, 150, Math.hypot(x - 185, z - 165));
  const hills = 43 + (rough - 4) * (0.12 + 0.88 * calm);
  const far = step(70, 0, z - noise(x / 40, 3, seed) * 26);
  const ridge = 1 - Math.abs(noise(x / 38, z / 38, seed + 4) * 2 - 1);
  let h = hills + far * (16 + ridge * 27);
  const bank = Math.abs(x - bed(z));
  h += (LAKE - 5 - h) * step(26, 7, bank) * (1 - far * 0.35);
  // The first half stays as it always was, for lands that are saved.
  if (x > OLD) h = eastern(x, z, h, noise);
  if (x > OLD || z >= OLD_Z) h = level(x, z, h);
  if (version > 1 && x > OLD) h = plain(x, z, h);
  if (version > 2) h = cliff(x, z, h);
  return h;
}
export function shape(e: Earth, seed = 7, version = VERSION) {
  const now = version > 1;
  const fields = version > 2;
  const { cells } = e;
  const high = new Uint8Array(NX * NZ);
  for (let z = 0; z < NZ; z++) {
    for (let x = 0; x < NX; x++) {
      const h = Math.max(
        30,
        Math.min(NY - 6, Math.round(valley(x, z, seed, version))),
      );
      high[x + NX * z] = h;
      const deep = h - 7 - Math.round(noise(x / 13, z / 13, seed + 5) * 6);
      const bare = h > 66 && h > 66 + noise(x / 8, z / 8, seed) * 8;
      for (let y = 0; y < h; y++)
        cells[at(x, y, z)] =
          y < deep || bare ? ROCK : y === h - 1 && h > LAKE ? GRASS : SOIL;
      for (let y = h; y < LAKE; y++) cells[at(x, y, z)] = WATER;
    }
  }
  const ground = (x: number, z: number) => high[x + NX * z];

  // Houses along a lane, on the far side of the meadow.
  const house = PIECES.find((p) => p.name === "House")!.piece;
  for (let i = 0; i < 9; i++) {
    const p = i % 2 ? turned(house) : house;
    const x = 208 + (i % 5) * 19 + Math.floor(hash(i, 1, seed) * 4);
    const z = 226 + Math.floor(i / 5) * 24 + Math.floor(hash(i, 2, seed) * 5);
    const y = ground(x + 5, z + 5);
    for (let k = 0; k < p.d; k++)
      for (let q = 0; q < p.w; q++) {
        for (let j = ground(x + q, z + k); j < y; j++)
          cells[at(x + q, j, z + k)] = SOIL;
        for (let j = y; j < ground(x + q, z + k); j++)
          cells[at(x + q, j, z + k)] = 0;
        for (let j = 0; j < p.h; j++)
          cells[at(x + q, y + j, z + k)] = p.cells[q + p.w * (j + p.h * k)];
      }
  }

  town(cells, high, hash, seed, now ? SIGHTS : null);
  campus(cells, high);
  if (now) fuerth(cells, high);
  if (fields) field(cells, high);
  if (version > 3) quarter(e, high, NX);

  // Trees where the hills begin.
  for (let z = 6; z < NZ - 6; z += 5)
    for (let x = 6; x < NX - 6; x += 5) {
      const tx = x + Math.floor(hash(x, z, seed + 8) * 4);
      const tz = z + Math.floor(hash(x, z, seed + 9) * 4);
      const y = ground(tx, tz);
      const wild = step(80, 140, Math.hypot(tx - 185, tz - 165));
      const lives =
        noise(tx / 26, tz / 26, seed + 3) * wild > 0.36 &&
        y > LAKE + 1 &&
        y < 68 &&
        out(tx, tz) > 1.08 &&
        !yard(tx, tz) &&
        !reserved(tx, tz) &&
        !(now && beside(tx, tz)) &&
        !(fields && sown(tx, tz)) &&
        cells[at(tx, y - 1, tz)] === GRASS &&
        cells[at(tx, y, tz)] === 0;
      if (!lives) continue;
      const tall = 6 + Math.floor(hash(x, z, seed + 10) * 5);
      for (let j = 0; j < tall; j++) {
        // A fir: wide below, a point on top.
        const wide = j < 2 ? 0 : (tall - j) * 0.42 + (j % 2) * 0.5;
        for (let b = -3; b <= 3; b++)
          for (let a = -3; a <= 3; a++)
            if (
              j >= 2 &&
              a * a + b * b <= wide * wide &&
              cells[at(tx + a, y + j, tz + b)] === 0
            )
              cells[at(tx + a, y + j, tz + b)] = LEAF;
        if (j < tall - 1) cells[at(tx, y + j, tz)] = WOOD;
      }
    }
  e.fresh();
}
