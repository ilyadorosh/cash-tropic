/**
 * A wheel for one number, like on the first iPod. The thumb goes around it, and
 * it doesn't matter where it starts.
 */
export interface Knob {
  name: string;
  from: number;
  to: number;
  start: number;
  /** So much is once around. */
  round: number;
  /** It clicks every so much, and rests only there if it is whole. */
  step: number;
  whole?: boolean;
  /** Here it holds on a little. */
  nice?: number[];
  /** Turn faster, and it goes further. */
  fast?: number;
  /** So much in a second, when it runs by itself. */
  runs: number;
  show(v: number): string;
}

/** Where the thumb is, in turns, clockwise from the top. */
export const turnAt = (x: number, y: number) =>
  Math.atan2(x, -y) / (Math.PI * 2);
/** The short way from one place on the wheel to another: from -0.5 to 0.5. */
export const way = (from: number, to: number) =>
  to - from - Math.round(to - from);

export function createWheel(k: Knob, at = k.start) {
  /** Where the thumb would have it, and how fast that changes, in turns. */
  let raw = at;
  let speed = 0;
  let held = false;
  const clamp = (v: number) => Math.max(k.from, Math.min(k.to, v));
  const grip = k.round * 0.018;
  function rest(v: number) {
    const near = k.nice?.find((n) => Math.abs(n - v) < grip);
    if (near !== undefined) return near;
    return k.whole ? clamp(Math.round(v / k.step) * k.step) : v;
  }
  const go = (turns: number) => {
    const push = k.fast ? 1 + Math.min(k.fast, (speed / 0.9) ** 2) : 1;
    raw = clamp(raw + turns * k.round * push);
  };
  return {
    /** Where it holds on. That is what the thumb feels. */
    get value() {
      return rest(raw);
    },
    /** Where it really is. */
    get raw() {
      return raw;
    },
    get still() {
      return !held && speed === 0;
    },
    set(v: number) {
      raw = clamp(v);
      speed = 0;
    },
    hold(on: boolean) {
      held = on;
      if (on) speed = 0;
      else if (Math.abs(speed) < 0.12) speed = 0;
    },
    /** The thumb moved so many turns in so many seconds. */
    move(turns: number, dt: number) {
      const now = turns / Math.max(dt, 0.004);
      speed += (now - speed) * (1 - Math.exp(-dt / 0.05));
      go(turns);
    },
    /** It rolls on for a moment. */
    roll(dt: number) {
      if (held || speed === 0) return;
      go(speed * dt);
      speed *= Math.exp(-dt / 0.32);
      if (Math.abs(speed) < 0.02 || raw === k.from || raw === k.to) speed = 0;
    },
    /** One click further, or back. */
    click(n: number) {
      speed = 0;
      raw = clamp((Math.round(rest(raw) / k.step) + n) * k.step);
    },
  };
}
export type Wheel = ReturnType<typeof createWheel>;
