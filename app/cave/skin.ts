import { H, W } from "./sim";

/** How far the cave reaches back from the glass, in cells. */
export const DEEP = 13;
/** Which way a face looks. */
export const FRONT = 0;
export const LEFT = 1;
export const RIGHT = 2;
export const UP = 3;

/** Flat rectangles, four corners each: x, y, depth and the way they look. */
export class Sheets {
  readonly at: Int16Array;
  count = 0;
  constructor(readonly most: number) {
    this.at = new Int16Array(most * 16);
  }
  add(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    look: number,
  ) {
    if (this.count >= this.most) return -1;
    const { at } = this;
    let i = this.count * 16;
    const side = look === LEFT || look === RIGHT;
    for (let k = 0; k < 4; k++) {
      const a = k === 1 || k === 2;
      const b = k > 1;
      at[i++] = a ? x1 : x0;
      at[i++] = b ? y1 : y0;
      // A side face runs back along its x corners, a floor along its y ones.
      at[i++] = (side ? a : b) ? z1 : z0;
      at[i++] = look;
    }
    return this.count++;
  }
  /** Lets a rectangle grow down to y. */
  grow(n: number, y: number) {
    const i = n * 16;
    this.at[i + 9] = this.at[i + 13] = y;
  }
}

const ROCKY = new Uint8Array(16);
for (const t of [1, 2, 6, 8, 11, 12, 13, 14, 15]) ROCKY[t] = 1;
const WET = new Uint8Array(16);
for (const t of [3, 4, 7]) WET[t] = 1;
const AIRY = new Uint8Array(16);
for (const t of [5, 9, 10]) AIRY[t] = 1;

export interface Frame {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Turns the cells you can see into as few rectangles as it easily can.
 * The graphics chip then draws plain shapes instead of searching for the
 * nearest grain in every pixel.
 */
export function skin(
  type: Uint8Array,
  { x0, y0, x1, y1 }: Frame,
  eye: { x: number; y: number },
  solid: Sheets,
  wet: Sheets,
  airy: Sheets,
  /** Above this row the world has no walls, only sky. */
  sky = -Infinity,
) {
  solid.count = wet.count = airy.count = 0;
  const wide = x1 - x0;
  const rocky = (x: number, y: number) =>
    y < sky && (x <= 0 || y <= 0 || x >= W - 1)
      ? 0
      : x < 0 || y < 0 || x >= W || y >= H
        ? 1
        : ROCKY[type[y * W + x]];

  // Last row's front faces, by where they start: which one, and its end.
  let above = new Int32Array(wide + 1).fill(-1);
  let aboveEnd = new Int32Array(wide + 1);
  let here = new Int32Array(wide + 1).fill(-1);
  let hereEnd = new Int32Array(wide + 1);
  // Side faces that are still growing downwards, by column.
  const sides = new Int32Array(wide + 1).fill(-1);

  for (let y = y0; y < y1; y++) {
    here.fill(-1);
    let run = -1;
    let top = -1;
    let left = 0;
    for (let x = x0; x <= x1; x++) {
      const i = x - x0;
      const s = x < x1 ? rocky(x, y) : 0;
      if (s && run < 0) run = x;
      if (!s && run >= 0) {
        const r = run - x0;
        if (above[r] >= 0 && aboveEnd[r] === x) {
          here[r] = above[r];
          solid.grow(above[r], y + 1);
        } else here[r] = solid.add(run, y, 0, x, y + 1, 0, FRONT);
        hereEnd[r] = x;
        run = -1;
      }
      // The top of a step, seen from above.
      const lid = s && y > eye.y && !rocky(x, y - 1);
      if (lid && top < 0) top = x;
      if (!lid && top >= 0) {
        solid.add(top, y, 0, x, y, DEEP, UP);
        top = -1;
      }
      // The side of a step, seen from the middle of the screen.
      if (i > 0 && x < x1) {
        const face = s && !left && x > eye.x ? LEFT : 0;
        const back = !s && left && x < eye.x ? RIGHT : 0;
        const look = face || back;
        const old = sides[i];
        if (look && old >= 0 && solid.at[old * 16 + 3] === look)
          solid.grow(old, y + 1);
        else sides[i] = look ? solid.add(x, y, 0, x, y + 1, DEEP, look) : -1;
      }
      left = s;
    }
    [above, here] = [here, above];
    [aboveEnd, hereEnd] = [hereEnd, aboveEnd];

    if (y < 0 || y >= H) continue;
    const from = Math.max(0, x0);
    const to = Math.min(W, x1);
    let w = -1;
    let a = -1;
    let lip = -1;
    for (let x = from; x <= to; x++) {
      const t = x < to ? type[y * W + x] : 0;
      if (WET[t]) {
        if (w < 0) w = x;
      } else if (w >= 0) {
        wet.add(w, y, 0, x, y + 1, 0, FRONT);
        w = -1;
      }
      const open = WET[t] && y > eye.y && y > 0 && !type[(y - 1) * W + x];
      if (open && lip < 0) lip = x;
      if (!open && lip >= 0) {
        wet.add(lip, y, 0, x, y, DEEP, UP);
        lip = -1;
      }
      if (AIRY[t]) {
        if (a < 0) a = x;
      } else if (a >= 0) {
        // Smoke and fire hang in two veils, so they have some depth.
        airy.add(a, y, 9, x, y + 1, 9, FRONT);
        airy.add(a, y, 3, x, y + 1, 3, FRONT);
        a = -1;
      }
    }
  }
}
