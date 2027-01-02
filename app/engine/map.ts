import { BX, BY, type Earth, NX, NY, NZ, P, PX } from "./matter";

/** The colour of every matter, seen from very high up. */
export const INK = [
  [0, 0, 0],
  [132, 126, 122],
  [150, 112, 78],
  [142, 176, 96],
  [186, 148, 104],
  [96, 158, 186],
  [214, 211, 205],
  [206, 108, 72],
  [150, 192, 206],
  [204, 98, 70],
  [122, 92, 66],
  [84, 134, 78],
  [236, 228, 212],
  [168, 154, 142],
  [196, 160, 138],
  [240, 230, 204],
  [226, 186, 116],
  [222, 164, 148],
  [176, 192, 156],
  [232, 224, 206],
  [240, 230, 204],
  [226, 186, 116],
  [222, 164, 148],
  [176, 192, 156],
  [232, 224, 206],
  [112, 172, 152],
  [255, 214, 140],
  [62, 104, 190],
  [122, 122, 126],
  [150, 150, 154],
  [150, 150, 154],
  [94, 82, 78],
  [226, 194, 108],
  [160, 122, 88],
  [172, 84, 66],
  [172, 84, 66],
  [200, 208, 214],
  [255, 150, 60],
  [206, 160, 108],
  [246, 245, 241],
  [58, 58, 64],
  [206, 52, 44],
  // What grows in the garlic land, and the ground it grows in.
  [92, 64, 48],
  [232, 124, 40],
  [150, 32, 74],
  [212, 160, 104],
  [238, 228, 204],
  [132, 182, 78],
  [240, 196, 52],
  [214, 58, 44],
  [118, 58, 122],
  [70, 48, 38],
];

/** A photo from the air: one dot for two cells, in one byte for each. */
export const PHOTO = { w: NX / 2, h: NZ / 2 };
/** How bright a slope is: away from the sun, flat, and towards it. */
const LIGHT = [0.8, 1, 1.1, 1.22];
type Column = (x: number, y: number, z: number) => number;
/** What lies on top there, and how the light falls on it. */
function dots(
  to: Uint8Array,
  at: Column,
  x0: number,
  z0: number,
  wide: number,
  deep: number,
) {
  const before = new Uint8Array(wide / 2);
  for (let c = 0; c < deep / 2; c++) {
    let west = 0;
    for (let a = 0; a < wide / 2; a++) {
      let y = NY - 1;
      let m = 0;
      while (y > 0 && !(m = at(a * 2, y, c * 2))) y--;
      const slope = y * 2 - (a ? west : y) - (c ? before[a] : y);
      const light = slope < -1 ? 0 : slope < 2 ? 1 : slope < 5 ? 2 : 3;
      to[x0 / 2 + a + PHOTO.w * (z0 / 2 + c)] = m | (light << 6);
      before[a] = west = y;
    }
  }
}
export function photograph(e: Earth) {
  const to = new Uint8Array(PHOTO.w * PHOTO.h);
  dots(to, (x, y, z) => e.cells[x + NX * (y + NY * z)], 0, 0, NX, NZ);
  return to;
}
/** Somebody has dug in one piece since then. */
export function retouch(to: Uint8Array, i: number, cells: Uint8Array) {
  const [x, z] = [(i % PX) * P, Math.floor(i / PX) * P];
  dots(to, (a, y, c) => cells[a + P * (c + P * y)], x, z, P, P);
}
/** Out of the bytes comes a picture. */
export function develop(photo: Uint8Array) {
  const canvas = document.createElement("canvas");
  canvas.width = PHOTO.w;
  canvas.height = PHOTO.h;
  const pen = canvas.getContext("2d")!;
  const all = pen.createImageData(PHOTO.w, PHOTO.h);
  photo.forEach((v, i) => {
    const ink = INK[v & 63] ?? INK[0];
    for (let k = 0; k < 3; k++) all.data[i * 4 + k] = ink[k] * LIGHT[v >> 6];
    all.data[i * 4 + 3] = 255;
  });
  pen.putImageData(all, 0, 0);
  return canvas;
}

/**
 * The land from above, one dot for each column, as it is right now. It is drawn
 * once as a whole, and after that two rows at a time: always up to date, and
 * never noticed.
 */
export function createChart(e: Earth) {
  const canvas = document.createElement("canvas");
  canvas.width = NX;
  canvas.height = NZ;
  const pen = canvas.getContext("2d")!;
  const row = pen.createImageData(NX, 1);
  const before = new Uint8Array(NX);
  /** Pieces that look different by now. */
  const late = new Set<number>();
  /** One piece that just came in, at once. */
  const block = pen.createImageData(P, P);
  const edge = new Uint8Array(P);
  function piece(id: number) {
    const [x0, z0] = [(id % PX) * P, Math.floor(id / PX) * P];
    for (let c = 0; c < P; c++) {
      let west = 0;
      for (let a = 0; a < P; a++) {
        let y = NY - 1;
        let i = x0 + a + NX * (y + NY * (z0 + c));
        while (y > 0 && !e.cells[i]) {
          y--;
          i -= NX;
        }
        const slope = y * 2 - (a ? west : y) - (c ? edge[a] : y);
        const lit = 1 + Math.max(-4, Math.min(4, slope)) * 0.06;
        const ink = INK[e.cells[i]] ?? INK[0];
        const o = (a + P * c) * 4;
        for (let k = 0; k < 3; k++) block.data[o + k] = ink[k] * lit;
        block.data[o + 3] = 255;
        edge[a] = west = y;
      }
    }
    pen.putImageData(block, x0, z0);
  }
  function rows() {
    before.fill(0);
    for (let z = 0; z < NZ; z++) {
      let west = 0;
      for (let x = 0; x < NX; x++) {
        let y = NY - 1;
        let i = x + NX * (y + NY * z);
        while (y > 0 && !e.cells[i]) {
          y--;
          i -= NX;
        }
        // Light from the north west, as on every hiking map.
        const lit =
          1 + Math.max(-4, Math.min(4, y * 2 - west - before[x])) * 0.06;
        const ink = INK[e.cells[i]] ?? INK[0];
        for (let k = 0; k < 3; k++) row.data[x * 4 + k] = ink[k] * lit;
        row.data[x * 4 + 3] = 255;
        before[x] = west = y;
      }
      pen.putImageData(row, 0, z);
    }
  }
  return {
    canvas,
    piece,
    /** Somebody has changed these blocks. Nobody waits for the picture of it. */
    stale(blocks: Set<number>) {
      if (blocks.size < 2500)
        blocks.forEach((id) => {
          const z = Math.floor(id / (BX * BY)) >> 1;
          late.add(((id % BX) >> 1) + PX * z);
        });
      let n = 0;
      for (const id of late) {
        late.delete(id);
        piece(id);
        if (++n > 1) return;
      }
    },
    /** All of it, now. */
    whole() {
      late.clear();
      rows();
    },
  };
}
export type Chart = ReturnType<typeof createChart>;
