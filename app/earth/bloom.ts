import type { WeightsJson } from "../nca/player/engine";

/**
 * A garden with a learned rule. Sand falls because somebody wrote down how.
 * Nobody wrote down how this grows: each cell sees its eight neighbours, asks
 * a small neural network what to do, and together they become a creature. Dig
 * a hole in it, and the cells around the hole close it again.
 *
 * It is the network from /nca, here on the processor: a few cells at a time,
 * so it never makes the digging slower.
 */
export function createBloom(w: WeightsJson, size = w.meta.SIZE) {
  const { C, IN, HID, COND, fire_rate } = w.meta;
  const [w1, w2, b1, b2, embed] = [w.w1, w.w2, w.b1, w.b2, w.embed].map((a) =>
    Float32Array.from(a),
  );
  let now = new Float32Array(size * size * C);
  let next = new Float32Array(size * size * C);
  let row = 0;
  let steps = 0;
  let kind = 0;
  const see = new Float32Array(IN);
  const act = new Float32Array(HID);

  function alive(s: Float32Array, x: number, y: number) {
    for (let b = Math.max(0, y - 1); b <= Math.min(size - 1, y + 1); b++)
      for (let a = Math.max(0, x - 1); a <= Math.min(size - 1, x + 1); a++)
        if (s[(a + size * b) * C + 3] > 0.1) return true;
    return false;
  }
  /** One cell looks around and thinks. */
  function think(x: number, y: number) {
    const i = (x + size * y) * C;
    const at = (a: number, b: number) =>
      x + a < 0 || y + b < 0 || x + a >= size || y + b >= size
        ? -1
        : (x + a + size * (y + b)) * C;
    const n = [
      [at(-1, -1), at(0, -1), at(1, -1)],
      [at(-1, 0), i, at(1, 0)],
      [at(-1, 1), at(0, 1), at(1, 1)],
    ];
    for (let c = 0; c < C; c++) {
      const v = (j: number) => (j < 0 ? 0 : now[j + c]);
      see[c * 3] = now[i + c];
      see[c * 3 + 1] =
        (v(n[0][2]) +
          2 * v(n[1][2]) +
          v(n[2][2]) -
          v(n[0][0]) -
          2 * v(n[1][0]) -
          v(n[2][0])) /
        8;
      see[c * 3 + 2] =
        (v(n[2][0]) +
          2 * v(n[2][1]) +
          v(n[2][2]) -
          v(n[0][0]) -
          2 * v(n[0][1]) -
          v(n[0][2])) /
        8;
    }
    for (let k = 0; k < COND; k++) see[3 * C + k] = embed[kind * COND + k];
    for (let o = 0; o < HID; o++) {
      let h = b1[o];
      for (let k = 0, j = o * IN; k < IN; k++, j++) h += w1[j] * see[k];
      act[o] = h > 0 ? h : 0;
    }
    for (let c = 0; c < C; c++) {
      let d = b2[c];
      for (let o = 0, j = c * HID; o < HID; o++, j++) d += w2[j] * act[o];
      next[i + c] = now[i + c] + d;
    }
  }

  const self = {
    size,
    steps: () => steps,
    /** One living cell in the middle. Everything else comes from it. */
    seed(which = kind) {
      kind = which % w.meta.N;
      now.fill(0);
      const i = ((size >> 1) + size * (size >> 1)) * C;
      for (let c = 3; c < C; c++) now[i + c] = 1;
      row = steps = 0;
    },
    /** Somebody dug here: this cell forgets everything. */
    hurt(x: number, y: number) {
      const i = (x + size * y) * C;
      now.fill(0, i, i + C);
      next.fill(0, i, i + C);
    },
    /** Lets about so many cells think. True when a whole step is done. */
    grow(cells: number) {
      for (let left = cells; row < size && left > 0; row++)
        for (let x = 0; x < size; x++) {
          const i = (x + size * row) * C;
          if (!alive(now, x, row)) next.fill(0, i, i + C);
          else if (Math.random() >= fire_rate)
            for (let c = 0; c < C; c++) next[i + c] = now[i + c];
          else {
            think(x, row);
            left--;
          }
        }
      if (row < size) return false;
      row = 0;
      steps++;
      [now, next] = [next, now];
      return true;
    },
    /** Red, green, blue and how alive, each about 0 to 1. */
    look(x: number, y: number): [number, number, number, number] {
      const i = (x + size * y) * C;
      return [now[i], now[i + 1], now[i + 2], now[i + 3]];
    },
  };
  self.seed(0);
  return self;
}
export type Bloom = ReturnType<typeof createBloom>;
