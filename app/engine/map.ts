import { type Earth, NX, NY, NZ } from "./matter";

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
  let next = 0;
  function some(rows: number) {
    for (; rows > 0; rows--) {
      const z = next;
      if (!z) before.fill(0);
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
      next = (z + 1) % NZ;
    }
  }
  return {
    canvas,
    some,
    /** All of it, now. */
    whole() {
      next = 0;
      some(NZ);
    },
  };
}
export type Chart = ReturnType<typeof createChart>;
