/**
 * How the car answers. All in real seconds, so it feels the same on every
 * screen: units per second for speed, radians per second for turning.
 */
export interface Motion {
  /** Along the nose of the car. */
  speed: number;
  /** Sideways, towards its left. */
  slip: number;
  turn: number;
}
export interface Hands {
  /** -1 to 1. Against the way you roll, it brakes. */
  gas: number;
  /** -1 right to 1 left. */
  steer: number;
  /** Lets the tail go. */
  drift: boolean;
}

export const TOP = 92;
const BACK = 34;
const BRAKES = 170;

const ease = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds);

export function drive(m: Motion, { gas, steer, drift }: Hands, dt: number) {
  // A last trace of rolling is not worth braking for.
  if (gas * m.speed < 0 && Math.abs(m.speed) > 0.5) {
    const less = BRAKES * Math.abs(gas) * dt;
    m.speed =
      Math.abs(m.speed) <= less ? 0 : m.speed - Math.sign(m.speed) * less;
  } else if (gas) {
    const want = gas > 0 ? gas * TOP : gas * BACK;
    // Half pressed never slows you down harder than letting go would.
    const slower = Math.abs(want) < Math.abs(m.speed);
    m.speed += (want - m.speed) * ease(dt, slower ? 1.3 : 0.62);
  } else m.speed -= m.speed * ease(dt, 1.3);
  if (drift) m.speed -= m.speed * ease(dt, 2.4);

  // It turns best at town speed, and calms down on the motorway.
  const pace = Math.abs(m.speed);
  const grip = Math.min(1, pace / 16);
  const most = 2.7 - 1.1 * Math.min(1, pace / TOP);
  const want = steer * most * grip * Math.sign(m.speed) * (drift ? 1.45 : 1);
  m.turn += (want - m.turn) * ease(dt, steer ? 0.07 : 0.05);

  // The nose turns first, the weight follows: that is a drift.
  const by = m.turn * dt;
  const cos = Math.cos(by);
  const sin = Math.sin(by);
  const { speed, slip } = m;
  m.speed = speed * cos + slip * sin;
  m.slip = (slip * cos - speed * sin) * (1 - ease(dt, drift ? 0.42 : 0.07));
  return by;
}

/**
 * Meets a wall. (nx, nz) points away from it, heading is the car's own.
 * Takes the part of the way that goes into the wall and keeps the rest.
 * Returns how hard it was, in units per second.
 */
export function glance(m: Motion, heading: number, nx: number, nz: number) {
  const fx = Math.sin(heading);
  const fz = Math.cos(heading);
  // Left of the nose is (cos, -sin).
  let x = fx * m.speed + fz * m.slip;
  let z = fz * m.speed - fx * m.slip;
  const into = x * nx + z * nz;
  if (into >= 0) return 0;
  x -= into * nx * 1.15;
  z -= into * nz * 1.15;
  m.speed = x * fx + z * fz;
  m.slip = x * fz - z * fx;
  return -into;
}
