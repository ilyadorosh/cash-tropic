/**
 * How the shade moves, without any page around it.
 *
 * One button, and the further you pull it up, the more there is. The idea is
 * Shawn Murphy's: a handle with five dots, and with every bit that you pull
 * there is one more line. The code is new.
 */

/** Something you can choose: its middle, and how large it is. */
export interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/**
 * Where it stays when you let go: at the nearest stop. A flick goes further.
 * speed is in pixels per millisecond, and up is more than 0.
 */
export function settle(high: number, speed: number, stops: number[]) {
  const to = high + clamp(speed * 150, -240, 240);
  let best = 0;
  // If two stops are equally high, both of them are there.
  stops.forEach((s, k) => {
    if (Math.abs(s - to) <= Math.abs(stops[best] - to)) best = k;
  });
  return best;
}

/** Past the last stop it gets heavy, like a real blind. */
export const heavy = (high: number, top: number) =>
  high > top ? top + (high - top) * 0.22 : Math.max(0, high);

/** How many of them stand left of the button. */
export const lefts = (many: number, at: number) => Math.round(many * at);

/**
 * Says when a finger that was going up turns aside to choose something. A thumb
 * moves in an arc, so only the last bit of its way counts.
 */
export function createTurn() {
  let aside = 0;
  let along = 0;
  return (dx: number, dy: number) => {
    const keep = Math.exp(-Math.hypot(dx, dy) / 26);
    aside = aside * keep + dx;
    along = along * keep + Math.abs(dy);
    return Math.abs(aside) > 15 && Math.abs(aside) > along * 1.7;
  };
}

/** What is under the finger, or close enough. -1 if there is nothing. */
export function under(spots: Spot[], x: number, y: number, slack = 20) {
  let best = -1;
  let least = slack;
  spots.forEach((s, i) => {
    const out = Math.hypot(
      Math.max(0, Math.abs(x - s.x) - s.w / 2),
      Math.max(0, Math.abs(y - s.y) - s.h / 2),
    );
    // Where they overlap, the one whose middle is closer.
    const far = out + Math.hypot(x - s.x, y - s.y) * 0.01;
    if (far < least) {
      least = far;
      best = i;
    }
  });
  return best;
}

/** You held the button, and now you move: sideways you carry it, up you pull. */
export const meant = (right: number, up: number) =>
  Math.hypot(right, up) < 7 ? "" : up > Math.abs(right) ? "pull" : "carry";

/** They grow under the finger, and the ones next to it a little. */
export const swell = (far: number) => 1 + 0.5 * Math.exp(-((far / 30) ** 2));

/** The next one in this direction, for the arrow keys. */
export function beside(spots: Spot[], from: number, dx: number, dy: number) {
  const a = spots[from];
  if (!a) return spots.length ? 0 : -1;
  let best = from;
  let least = Infinity;
  spots.forEach((b, i) => {
    const along = (b.x - a.x) * dx + (b.y - a.y) * dy;
    if (i === from || along < 4) return;
    const aside = Math.abs((b.x - a.x) * dy) + Math.abs((b.y - a.y) * dx);
    const far = along + aside * 2.5;
    if (far < least) {
      least = far;
      best = i;
    }
  });
  return best;
}
