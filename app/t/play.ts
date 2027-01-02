import { type Figure, FIGURES } from "./figures";
import type { Stage } from "./stage";
import { createWheel } from "./wheel";

/** Where it can be seen. */
export type Screen = Pick<Stage, "show" | "tilt" | "wake" | "tilted">;
/** How long it waits where it stops by itself, in seconds. */
const LOOK = 1.5;
const END = 3.2;

/**
 * One number in your hand. Which figure there is, which of its numbers the wheel
 * turns, and what happens while nobody turns it: then it runs by itself, from one
 * figure to the next, until you take over.
 */
export function createPlay(
  tell: {
    /** Something is different. */
    change(): void;
    /** The wheel went one step further. high: how far up it is, from 0 to 1. */
    click(high: number): void;
    /** It is at a nice number, or it can't go on. */
    stop(): void;
  },
  figures: Figure[] = FIGURES,
  /** As you left it. Then it waits for you, and doesn't run by itself. */
  from?: { at: number; values: number[] },
) {
  const values = figures.map((f) => f.knobs.map((k) => k.start));
  let stage: Screen | null = null;
  let at = from?.at ?? 0;
  if (from) values[at] = from.values;
  let held = 0;
  let runs = !from;
  /** So long it still waits, and if it looks at the end already. */
  let rest = END;
  let last = false;
  const figure = () => figures[at];
  const knob = () => figure().knobs[held];
  let wheel = createWheel(knob(), values[at][0]);
  let clicked = wheel.value;

  /** Only a thumb wants to hold on somewhere. */
  const now = () => (runs ? wheel.raw : wheel.value);
  function put() {
    const v = now();
    if (values[at][held] === v) return;
    values[at] = values[at].map((was, k) => (k === held ? v : was));
    values[at] = figure().turned?.(values[at], held) ?? values[at];
    const { step, from, to, nice } = knob();
    if (!runs && Math.floor(v / step + 1e-6) !== clicked)
      tell.click((v - from) / (to - from));
    clicked = Math.floor(v / step + 1e-6);
    if (!runs && (nice?.includes(v) || v === from || v === to)) tell.stop();
    show();
  }
  function show() {
    stage?.show(figure(), values[at]);
    tell.change();
  }
  function grab(k: number) {
    held = k;
    wheel = createWheel(knob(), values[at][k]);
    clicked = Math.floor(wheel.value / knob().step + 1e-6);
  }
  function open(n: number, fresh: boolean) {
    at = (n + figures.length) % figures.length;
    if (fresh) values[at] = figure().knobs.map((k) => k.start);
    values[at] = figure().turned?.(values[at], 0) ?? values[at];
    grab(0);
    rest = LOOK;
    last = false;
    stage?.tilt(figure().tilt);
    show();
  }

  /** It runs by itself, stops where it is nice, and goes on. */
  function run(dt: number) {
    if (rest > 0) {
      rest -= dt;
      if (rest > 0) return;
      if (last) return open(at + 1, true);
    }
    const { stops, then } = figure();
    const v = wheel.raw;
    const end = stops[stops.length - 1];
    const to = held ? knob().to : end;
    if (v >= to) {
      last = true;
      rest = held ? LOOK : END;
      if (!held) stage?.tilt(then);
      return;
    }
    const next = held ? to : (stops.find((s) => s > v + 1e-6) ?? to);
    go += knob().runs * dt;
    const way = knob().whole ? Math.floor(go / knob().step) * knob().step : go;
    go -= way;
    if (!way) return;
    wheel.set(Math.min(next, v + way));
    if (wheel.raw >= next && next < to) rest = LOOK;
  }
  let go = 0;

  return {
    figures,
    get figure() {
      return figure();
    },
    get at() {
      return at;
    },
    get values() {
      return values[at];
    },
    get held() {
      return held;
    },
    get knob() {
      return knob();
    },
    get runs() {
      return runs;
    },
    /** How far around the mark on the wheel is. */
    get mark() {
      return (now() - knob().from) / knob().round;
    },
    on(s: Screen) {
      stage = s;
      s.tilt(figure().tilt);
      show();
    },
    /** Before every picture. Says if something still moves. */
    step(dt: number) {
      if (runs) run(dt);
      else wheel.roll(dt);
      put();
      return runs || !wheel.still;
    },
    /** A thumb stops a wheel that still rolls. It may only want to tap. */
    touch() {
      if (!runs) wheel.hold(true);
    },
    /** Your thumb turns the wheel, or it left. */
    hold(on: boolean) {
      if (on && runs) {
        runs = false;
        tell.change();
      }
      wheel.hold(on);
      stage?.wake();
    },
    turn(turns: number, dt: number) {
      wheel.move(turns, dt);
      stage?.wake();
    },
    click(n: number) {
      runs = false;
      wheel.click(n);
      tell.change();
      stage?.wake();
    },
    /** Takes this number in your hand. */
    take(k: number) {
      grab((k + figure().knobs.length) % figure().knobs.length);
      runs = false;
      tell.change();
    },
    open(n: number) {
      open(n, false);
    },
    play() {
      runs = !runs;
      rest = 0;
      if (runs && !held) {
        const { stops } = figure();
        // At the end there is nothing left to see, so it starts again.
        if (wheel.raw >= stops[stops.length - 1]) open(at, true);
        else stage?.tilt(figure().tilt);
      }
      last = false;
      tell.change();
      stage?.wake();
    },
    /** Only for tests: a figure with these numbers. */
    jump(id: string, v: number[], deg?: number) {
      open(
        figures.findIndex((f) => f.id === id),
        true,
      );
      runs = false;
      v.forEach((to, k) => {
        values[at] = values[at].map((was, i) => (i === k ? to : was));
        values[at] = figure().turned?.(values[at], k) ?? values[at];
      });
      grab(0);
      if (deg) stage?.tilt(deg);
      show();
    },
    /** From above, or from the side. */
    side() {
      if (!stage) return;
      stage.tilt(stage.tilted > 50 ? 13 : 90);
      tell.change();
    },
    get above() {
      return (stage?.tilted ?? 90) > 50;
    },
    /** One sentence: about the figure, or about its height. */
    get says() {
      return (stage?.tilted ?? 90) < 32
        ? figure().high
        : figure().says(values[at]);
    },
  };
}
export type Play = ReturnType<typeof createPlay>;
