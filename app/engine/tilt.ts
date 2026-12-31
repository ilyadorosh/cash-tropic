/**
 * The phone itself as a handle. Its gyroscope, accelerometer and compass come
 * to the browser as three angles. From one moment to the next they give a small
 * turn, and that one is the same however you hold the phone.
 */
type Quat = [number, number, number, number];
type Turn = (yaw: number, tilt: number, roll: number) => void;
type Lean = (right: number) => void;

const times = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const back = ([x, y, z, w]: Quat): Quat => [-x, -y, -z, w];
/** The angles of the browser, in degrees: first Z, then X, then Y. */
export function pose(alpha: number, beta: number, gamma: number): Quat {
  const half = Math.PI / 360;
  const [a, b, c] = [alpha * half, beta * half, gamma * half];
  return times(
    times([0, 0, Math.sin(a), Math.cos(a)], [Math.sin(b), 0, 0, Math.cos(b)]),
    [0, Math.sin(c), 0, Math.cos(c)],
  );
}
/**
 * How far the phone turned between two moments: around the vertical, nodding,
 * and like a key in a lock. `screen` is how the picture is turned on it.
 */
export function between(was: Quat, now: Quat, screen: number) {
  const step = times(back(was), now);
  const sign = step[3] < 0 ? -2 : 2;
  const [x, y, z] = [step[0] * sign, step[1] * sign, step[2] * sign];
  // Which way is up, as seen from the phone.
  const up = times(times(back(now), [0, 0, 1, 0]), now);
  const s = (screen * Math.PI) / 180;
  return {
    yaw: x * up[0] + y * up[1] + z * up[2],
    tilt: x * Math.cos(s) - y * Math.sin(s),
    roll: z,
  };
}

/** Has to be called from a tap: some phones ask you first. */
export async function askTilt() {
  const Sensor = window.DeviceOrientationEvent as unknown as
    | { requestPermission?(): Promise<string> }
    | undefined;
  if (!Sensor) return false;
  try {
    return (
      !Sensor.requestPermission ||
      (await Sensor.requestPermission()) === "granted"
    );
  } catch {
    return false;
  }
}
/** A direction on the phone, turned into the world: east, north, up. */
function along(by: Quat, [x, y, z]: number[]) {
  const v = times(times(by, [x, y, z, 0]), back(by));
  return [v[0], v[1], v[2]];
}
/**
 * How far the right edge of the picture is lower than the left one, from -1 to
 * 1. Upright that is a steering wheel, and flat on your hand it works as well.
 */
export function sink(now: Quat, screen: number) {
  const s = (screen * Math.PI) / 180;
  // On its left side, the right edge of the picture is the bottom of the phone.
  return -along(now, [Math.cos(s), -Math.sin(s), 0])[2];
}
/**
 * Where you look if the phone is a window: `yaw` as the game counts it, with
 * its north in the north, and `tilt` down from the horizon.
 */
export function gaze(now: Quat, screen: number) {
  let [east, north, up] = along(now, [0, 0, -1]);
  const tilt = -Math.asin(Math.max(-1, Math.min(1, up)));
  if (Math.abs(up) > 0.8) {
    // It lies on your hand. Then it points where its upper edge points.
    const s = (screen * Math.PI) / 180;
    [east, north] = along(now, [Math.sin(s), Math.cos(s), 0]);
  }
  return { yaw: Math.atan2(east, -north), tilt };
}

type Hear = (now: Quat, screen: number, at: number) => void;
/** Listens until you call what comes back. Says so if there is no sensor. */
function sensor(names: string[], hear: Hear, missing: () => void) {
  const on = (event: Event) => {
    const e = event as DeviceOrientationEvent & {
      webkitCompassHeading?: number;
    };
    if (e.alpha === null || e.beta === null || e.gamma === null) return;
    const north = names.length > 1;
    // Only some of them know where north is. An iPhone says it on the side.
    if (north && !e.absolute && e.webkitCompassHeading === undefined) return;
    clearTimeout(wait);
    const turn =
      north && e.webkitCompassHeading !== undefined
        ? 360 - e.webkitCompassHeading
        : e.alpha;
    hear(
      pose(turn, e.beta, e.gamma),
      window.screen.orientation?.angle ?? 0,
      e.timeStamp,
    );
  };
  const wait = setTimeout(missing, 1500);
  names.forEach((n) => window.addEventListener(n, on));
  return () => {
    clearTimeout(wait);
    names.forEach((n) => window.removeEventListener(n, on));
  };
}
/** Every small turn of the phone, and how far it leans to the right. */
export function listen(turn: Turn, lean: Lean, missing: () => void) {
  let was: Quat | null = null;
  let last = 0;
  return sensor(
    ["deviceorientation"],
    (now, screen, at) => {
      lean(sink(now, screen));
      // After a break it starts from wherever the phone is by then.
      if (was && at - last < 400) {
        const by = between(was, now, screen);
        const all = Math.abs(by.yaw) + Math.abs(by.tilt) + Math.abs(by.roll);
        // A hand is never quite still. Those moments are added up, not lost.
        if (all < 0.0025) return;
        if (all < 1.2) turn(by.yaw, by.tilt, by.roll);
      }
      was = now;
      last = at;
    },
    missing,
  );
}
/** Where the phone points, by its compass. */
export const compass = (
  look: (yaw: number, tilt: number) => void,
  missing: () => void,
) =>
  sensor(
    ["deviceorientationabsolute", "deviceorientation"],
    (now, screen) => {
      const { yaw, tilt } = gaze(now, screen);
      look(yaw, tilt);
    },
    missing,
  );
