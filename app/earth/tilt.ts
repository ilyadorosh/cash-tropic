/**
 * The phone itself as a handle. Its gyroscope, accelerometer and compass come
 * to the browser as three angles. From one moment to the next they give a small
 * turn, and that one is the same however you hold the phone.
 */
type Quat = [number, number, number, number];
type Turn = (yaw: number, tilt: number, roll: number) => void;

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
    tilt: x * Math.cos(s) + y * Math.sin(s),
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
/** Listens until you call what comes back. Says so if there is no sensor. */
export function listen(turn: Turn, missing: () => void) {
  let was: Quat | null = null;
  let at = 0;
  const hear = (e: DeviceOrientationEvent) => {
    if (e.alpha === null || e.beta === null || e.gamma === null) return;
    clearTimeout(wait);
    const now = pose(e.alpha, e.beta, e.gamma);
    const screen = window.screen.orientation?.angle ?? 0;
    // After a break it starts from wherever the phone is by then.
    if (was && e.timeStamp - at < 400) {
      const by = between(was, now, screen);
      const all = Math.abs(by.yaw) + Math.abs(by.tilt) + Math.abs(by.roll);
      // A hand is never quite still. Those moments are added up, not lost.
      if (all < 0.0025) return;
      if (all < 1.2) turn(by.yaw, by.tilt, by.roll);
    }
    was = now;
    at = e.timeStamp;
  };
  const wait = setTimeout(missing, 1500);
  window.addEventListener("deviceorientation", hear);
  return () => {
    clearTimeout(wait);
    window.removeEventListener("deviceorientation", hear);
  };
}
