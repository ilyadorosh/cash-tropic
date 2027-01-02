import { TAU } from "./stones";

/** A full turn without its golden part: 137.5 degrees. */
export const GOLDEN = 360 - 360 / ((1 + Math.sqrt(5)) / 2);

/** Where seed i comes to lie: always the same angle further than the one before. */
export const seed = (i: number, angle: number): [turn: number, far: number] => [
  ((i * angle) / 360) * TAU,
  Math.sqrt(i + 0.5),
];
/** In a perfect grid of hexagons, this is how far the next seed would be. */
const GRID = Math.sqrt(TAU / Math.sqrt(3));
/** How much room seed i has next to those before it. 1 is a perfect grid. */
export function room(i: number, angle: number) {
  const a = i + 0.5;
  let least = Infinity;
  for (let d = Math.min(i, 400); d > 0; d--) {
    const b = a - d;
    const c = Math.cos(((d * angle) / 360) * TAU);
    least = Math.min(least, a + b - 2 * Math.sqrt(a * b) * c);
  }
  return Math.sqrt(least) / GRID;
}
/** The least room that anybody had while there came more and more. */
export function least(angle: number, many: number) {
  let all = 1;
  for (let i = 50; i < many; i = Math.ceil(i * 1.04))
    all = Math.min(all, room(i, angle));
  return all;
}
