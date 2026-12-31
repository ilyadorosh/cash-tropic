import { type Ball, ball, rollOn, round } from "../engine/balls";
import { bell } from "../engine/bell";
import type { View } from "../engine/light";
import type { Box, Kind, Machine } from "../engine/machines";
import { type Earth, OCHRE, RED, WHITE } from "../engine/matter";
import { decks, put, ride, under, wagons } from "../engine/rails";
import type { Hooks, Life } from "./life";
import {
  baubles,
  bagged,
  CHIP,
  CUP,
  DESK,
  DINO,
  F,
  GEM,
  GOLF,
  LINE,
  MOTORS,
  OUTS,
  pinZ,
  PLATFORM,
  PONG,
  SCREENS,
  signals,
  SLEEVE,
  TIN,
  WIRES,
} from "./room";

const away = (eye: number[], x: number, y: number, z: number) =>
  Math.hypot(x - eye[0], y - eye[1], z - eye[2]);

/** How far the train keeps away from whatever you sit in. */
const ROOMY: Partial<Record<Kind, number>> = {
  foot: 1.1,
  car: 1.9,
  drone: 1.2,
  rover: 10,
};
const SHINE: Record<number, readonly [number, number, number]> = {
  [RED]: [0.72, 0.05, 0.04],
  [OCHRE]: [0.86, 0.52, 0.12],
  [WHITE]: [0.72, 0.74, 0.78],
};
const CODE = [
  [0.35, 0.62, 1],
  [0.95, 0.96, 0.98],
  [0.98, 0.62, 0.3],
  [0.45, 0.85, 0.5],
  [0.75, 0.55, 1],
];

/** Everything in the room that moves by itself, or because of you. */
export function alive(e: Earth, hooks: Hooks): Life {
  // It waits in the slipper, and looks out.
  const train = put(e, "local", [LINE.x, F - 1, LINE.end + 33], [0, 1]);
  train.wait = 12;
  let floors = decks(train);
  let horn = -9;

  const golf = GOLF.map((b) => ball(b.x + 0.5, b.z + 0.5, 2.13, e));
  const pong = PONG.map((b) =>
    ball(b.x + 0.5, b.z + 0.5, 2, e, {
      ...{ mass: 0.06, spring: 0.82, skin: 0 },
      colour: [0.95, 0.4, 0.05],
    }),
  );
  const loose = [...golf, ...pong];
  const glass = baubles();
  const bead: Ball = ball(GEM.x + 0.5, GEM.z + 0.5, 0.8, e, {
    skin: -1,
    colour: [0.05, 0.62, 0.22],
  });

  let inside = 0;
  let rover: Machine | null = null;
  let air = 0;
  let floor = 0;
  /** What has just happened, so it happens only once. */
  const told = new Map<string, number>();
  const once = (what: string, now: number, pause: number) => {
    if (now - (told.get(what) ?? -99) < pause) return;
    told.set(what, now);
    hooks.happened(what);
  };

  return {
    tick(dt, time, you) {
      const wide = ROOMY[you.kind] ?? 7;
      ride(train, e, [], dt, (x, y, z) => {
        const near =
          Math.abs(you.x - x - 0.5) < wide &&
          Math.abs(you.z - z - 0.5) < wide &&
          you.y < y + 1.6 &&
          you.y > y - 2;
        if (near && time - horn > 2.5) {
          horn = time;
          bell(622, 0.05);
          bell(740, 0.05);
        }
        return near;
      });
      floors = decks(train);
      rollOn(loose, e, dt, you);

      const n = golf.filter(bagged).length;
      if (n > inside) {
        bell(523 * [1, 1.125, 1.25, 1.5, 2][n - 1], 0.06);
        hooks.say(
          n < golf.length
            ? `In the bag: ${n} of ${golf.length}.`
            : "All five are in the bag.",
        );
        hooks.happened("putt");
      }
      inside = n;

      const { x, y, z, kind } = you;
      if (Math.abs(z - SLEEVE.z) < 5 && x > SLEEVE.x0 + 12 && x < SLEEVE.x1)
        if (under(floors, you, 0.3)) once("sleeve", time, 20);
      if (Math.hypot(x - DINO.x, y - DINO.y, z - DINO.z) < 11)
        if (kind === "drone") once("dino", time, 20);
      if (kind === "foot" && Math.hypot(x - bead.x, z - bead.z) < 2.6)
        if (Math.abs(y - bead.y) < 3) once("bead", time, 20);
      rover = kind === "rover" ? you : null;
      floor = rover ? e.top(x, z, y + 1) : y;
      air = rover && y > floor + 1.6 ? air + dt : 0;
      if (air > 0.3) once("leap", time, 3);
    },
    decks: () => floors,

    seen(eye, time, night) {
      const list: Array<[number, () => Box[]]> = [];
      const add = (
        [x, y, z]: number[],
        most: number,
        make: () => Box[],
        more = 1,
      ) => {
        const d = away(eye, x, y, z);
        if (d < most) list.push([d * more, make]);
      };
      for (const { far: d, b } of wagons(train, night))
        add([d.x, d.y, d.z], 260, () => b, 0.7);
      for (const [x, z] of [
        [PLATFORM.x + 3, PLATFORM.z + 4],
        [LINE.out - 12, LINE.z + 5],
      ])
        add([x, F, z], 140, () => halt(x, z));

      // All the balls are one thing, so none of them is left out.
      const [near] = loose
        .map((b) => away(eye, b.x, b.y, b.z))
        .sort((a, b) => a - b);
      if (near < 260) list.push([near * 0.5, () => round(loose)]);
      add([bead.x, bead.y, bead.z], 70, () => round([bead]), 0.6);
      add([TIN.x, F + TIN.h, TIN.z], 330, () =>
        glass.flatMap(({ x, y, z, m }) =>
          e.get(x, y, z) === m
            ? round([
                {
                  ...{ ...bead, x: x + 0.5, y: y + 0.5, z: z + 0.5, r: 3.9 },
                  colour: SHINE[m],
                },
              ])
            : [],
        ),
      );
      const [left, right] = rover?.motors ?? [0, 0];
      if (left || right)
        add(
          [(CHIP.x0 + CHIP.x1) / 2, F, CHIP.z0],
          300,
          () => current([left, right], rover!),
          0.4,
        );
      SCREENS.forEach((s, i) => {
        if (eye[2] > s.z) return;
        add([s.x + s.w / 2, DESK.y + 16, s.z], 260, () => code(s, time, i));
      });
      return list;
    },
    smoke(eye, time) {
      if (away(eye, CUP.x, DESK.y, CUP.z) > 130) return [];
      // Somebody has just made tea.
      return [0, 1, 2].map((k): View["dust"][number] => {
        const age = (time * 0.16 + k / 3) % 1;
        return {
          x: CUP.x + 0.5 + Math.sin(time * 0.7 + k * 2) * age * 1.6,
          y: DESK.y + 9 + age * 13,
          z: CUP.z + 0.5 + Math.cos(time * 0.5 + k) * age,
          r: 1.6 + age * 2.6,
          thick: 1.1 * Math.min(1, age * 6) * (1 - age) ** 1.5,
          steam: 1,
        };
      });
    },
    near(you) {
      const list = [];
      const { x, z } = PLATFORM;
      const far = Math.hypot(you.x - x, you.z - z);
      if (far < 9 && you.y < F + 4)
        list.push({ far: 3.2, label: "Take the S-Bahn", go: hooks.leave });
      if (train.speed < 1 && !under(floors, you, 0.3))
        for (const d of floors) {
          const far = Math.hypot(you.x - d.x, you.z - d.z);
          if (far > 6 || Math.abs(you.y - d.y) > 4) continue;
          // Under the straps of the slipper there is no room for your head.
          if (e.solid(d.x, d.y + d.top + 1, d.z)) continue;
          list.push({
            far: 2.6,
            label: "Get on the toy train",
            go: () => {
              Object.assign(you, { x: d.x, y: d.y + d.top, z: d.z });
              Object.assign(you, { speed: 0, fall: 0 });
              // Then it doesn't take long either.
              train.wait = Math.min(train.wait, 1.5);
            },
          });
        }
      return list;
    },
    did: () => false,
    act: () => true,
    lit: () => 1,
  };
}

/** A match with a green head, so you know where it stops. */
const halt = (x: number, z: number): Box[] => [
  [x, F + 2.4, z, 0.16, 2.4, 0.16, 0, 0, 0.72, 0.55, 0.34, 0],
  [x, F + 5.2, z, 0.62, 0, 0, 0, 0, 0.05, 0.5, 0.24, 0.5],
];

/**
 * The plan on the floor shows what the rover does: which of the four wires is
 * on, where the current leaves the chip, and which motor turns.
 */
function current(power: [number, number], rover: Machine): Box[] {
  const out: Box[] = [];
  const y = F + 0.12;
  const glow = (
    [x0, z0]: number[],
    [x1, z1]: number[],
    v: number,
    [r, g, b]: number[],
  ) =>
    out.push([
      ...[(x0 + x1) / 2 + 1, y, (z0 + z1) / 2 + 1],
      ...[Math.abs(x1 - x0) / 2 + 0.7, 0.12, Math.abs(z1 - z0) / 2 + 0.7],
      ...[0, 0, r, g, b, 0.4 + v * 2],
    ] as Box);
  signals(power).forEach((v, i) => {
    if (v < 0.03) return;
    const { from, pin } = WIRES[i];
    const z = pinZ(pin);
    glow([from, 62], [from, z], v, [0.25, 0.6, 1]);
    glow([from, z], [CHIP.x0 - 4, z], v, [0.25, 0.6, 1]);
    const o = pinZ(OUTS[i].pin);
    glow([CHIP.x1 + 4, o], [399, o], v, [1, 0.55, 0.15]);
    glow([411, o], [MOTORS[0].x - 12, o], v, [1, 0.55, 0.15]);
  });
  // A wheel on the shaft of each motor, and it turns like the real ones.
  MOTORS.forEach((m, i) => {
    const turn = i ? rover.busy : rover.spin;
    const at = [m.x + 11.6, F + 5, m.z + 0.5];
    out.push([...at, ...[1.6, 4, -18, 0, turn, 0.7, 0.05, 0.04, 0]] as Box);
  });
  return out;
}

/** Somebody is writing a program up there. It is never finished. */
function code(s: (typeof SCREENS)[number], time: number, which: number): Box[] {
  const rows = Math.floor((s.h - 6) / 2.6);
  const typed = time * 0.55 + which * 3.3;
  const first = Math.floor(typed) - rows + 1;
  return Array.from({ length: rows }, (_, i) => {
    const row = Math.max(0, first) + i;
    const wild = (k: number) =>
      Math.abs(Math.sin(row * 12.9 + k + which) * 97) % 1;
    const deep = Math.floor(wild(1) * 3) * 3;
    const long = 5 + wild(2) * (s.w - 18 - deep);
    const done = Math.min(1, (typed - row) * 1.4);
    const [r, g, b] = CODE[Math.floor(wild(3) * CODE.length)];
    // You look at it from the north, so it starts in the east.
    const x = s.x + s.w - 4 - deep;
    const y = DESK.y + s.h - 1.4 - i * 2.6;
    return [
      ...[x - (long * done) / 2, y, s.z - 0.05],
      ...[(long * done) / 2, 0.62, 0.06, 0, 0],
      ...[r * 0.8, g * 0.8, b * 0.8, 0.7],
    ] as Box;
  }).filter((line) => line[3] > 0);
}
