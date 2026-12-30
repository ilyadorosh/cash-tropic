import { type Earth, NX, NY, NZ } from "./matter";

/** The colour of every matter, seen from very high up. */
const INK = [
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
];

/** The whole land from above, one dot for each column, as it is right now. */
export function drawMap(e: Earth, canvas: HTMLCanvasElement) {
  canvas.width = NX;
  canvas.height = NZ;
  const pen = canvas.getContext("2d")!;
  const all = pen.createImageData(NX, NZ);
  const before = new Uint8Array(NX);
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
      const [r, g, b] = INK[e.cells[i]] ?? INK[0];
      all.data.set([r * lit, g * lit, b * lit, 255], (x + NX * z) * 4);
      before[x] = west = y;
    }
  }
  pen.putImageData(all, 0, 0);
}
