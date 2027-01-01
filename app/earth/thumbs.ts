import { INK } from "../engine/map";
import { AIR, type Piece } from "../engine/matter";

const done = new WeakMap<Piece, string>();

/** What a piece looks like from the front, one dot for each cell. */
export function thumb(p: Piece) {
  const was = done.get(p);
  if (was) return was;
  const c = document.createElement("canvas");
  c.width = p.w;
  c.height = p.h;
  const pen = c.getContext("2d")!;
  const dots = pen.createImageData(p.w, p.h);
  for (let y = 0; y < p.h; y++)
    for (let x = 0; x < p.w; x++) {
      let z = 0;
      while (z < p.d && p.cells[x + p.w * (y + p.h * z)] === AIR) z++;
      if (z === p.d) continue;
      const ink = INK[p.cells[x + p.w * (y + p.h * z)]] ?? INK[1];
      // What is further back is darker.
      const lit = 1.06 - (z / p.d) * 0.45;
      const i = 4 * (x + p.w * (p.h - 1 - y));
      for (let k = 0; k < 3; k++) dots.data[i + k] = ink[k] * lit;
      dots.data[i + 3] = 255;
    }
  pen.putImageData(dots, 0, 0);
  const src = c.toDataURL();
  done.set(p, src);
  return src;
}

/** The three sides of a block that you see: top, left and right. */
export function sides(m: number) {
  const ink = INK[m] ?? INK[1];
  return [1.14, 0.92, 0.68].map(
    (k) => `rgb(${ink.map((v) => Math.min(255, Math.round(v * k))).join(" ")})`,
  );
}
