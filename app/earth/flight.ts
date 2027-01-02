import { type Earth, NY } from "../engine/matter";

/** Over the old town and the country around it, and back: x, height, z. */
const ROUND = [
  [548, 24, 300],
  [508, 18, 352],
  [448, 16, 268],
  [418, 14, 218],
  [358, 18, 190],
  [300, 22, 198],
  [250, 26, 300],
  [232, 20, 388],
  [316, 18, 404],
  [398, 24, 330],
  [448, 14, 200],
  [436, 20, 130],
  [468, 26, 52],
  [528, 24, 98],
  [540, 22, 180],
  [528, 24, 244],
];
const MANY = 320;
/** Cells in a second. */
const PACE = 13;

type Spot = [number, number, number];

/** A smooth line through all of them, that closes. */
function curve(t: number): Spot {
  const n = ROUND.length;
  const i = Math.floor(t * n);
  const f = t * n - i;
  const [a, b, c, d] = [-1, 0, 1, 2].map((k) => ROUND[(i + k + n) % n]);
  return [0, 1, 2].map(
    (k) =>
      0.5 *
      (2 * b[k] +
        (c[k] - a[k]) * f +
        (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f +
        (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f),
  ) as Spot;
}

/** Around here. From the middle you can see all of the way. */
export const MIDDLE = { x: 390, z: 228 };
/**
 * The camera of the end credits. It flies over whatever stands there now. The
 * old town may lie somewhere else than in the corner you count from.
 */
export function createFlight(e: Earth, from = { x: 0, z: 0 }) {
  const spots = Array.from({ length: MANY }, (_, i) => {
    const [x, y, z] = curve(i / MANY);
    return [x + from.x, y, z + from.z] as Spot;
  });
  const round = (list: number[], i: number) => list[(i + MANY) % MANY];
  const top = spots.map(([x, , z]) => {
    let most = 0;
    for (let b = -4; b <= 4; b += 2)
      for (let a = -4; a <= 4; a += 2)
        most = Math.max(most, e.top(Math.round(x + a), Math.round(z + b)));
    return most;
  });
  // It knows early what is coming, and rises in time.
  let high = top.map((_, i) => {
    let most = 0;
    for (let k = -6; k <= 6; k++) most = Math.max(most, round(top, i + k));
    return most + spots[i][1];
  });
  for (let n = 0; n < 24; n++)
    high = high.map(
      (h, i) => (round(high, i - 1) + h * 2 + round(high, i + 1)) / 4,
    );
  spots.forEach((s, i) => (s[1] = Math.min(NY + 20, high[i])));
  // Equal steps in time are equal steps on the way.
  const far = [0];
  spots.forEach((s, i) => {
    const next = spots[(i + 1) % MANY];
    far.push(far[i] + Math.hypot(...s.map((v, k) => next[k] - v)));
  });
  const long = far[MANY];
  const at = (way: number): Spot => {
    const d = ((way % long) + long) % long;
    let i = 0;
    for (let w = MANY >> 1; w; w >>= 1)
      while (i + w < MANY && far[i + w] <= d) i += w;
    const f = (d - far[i]) / (far[i + 1] - far[i]);
    const next = spots[(i + 1) % MANY];
    return spots[i].map((v, k) => v + (next[k] - v) * f) as Spot;
  };
  return {
    lap: long / PACE,
    /** Where the eye is after so many seconds, and what it looks at. */
    pose(seconds: number): { eye: Spot; to: Spot } {
      const way = seconds * PACE;
      const to: Spot = [0, 0, 0];
      // The mean of a stretch of the way ahead, so it never jerks.
      for (let k = 0; k < 8; k++)
        at(way + 26 + k * 5).forEach((v, i) => (to[i] += v / 8));
      to[1] -= 20;
      return { eye: at(way), to };
    },
  };
}
