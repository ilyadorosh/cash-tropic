import { bell } from "../engine/bell";
import type { Land } from "./lands";
import { POT } from "./field";
import { NIGHTS } from "./levels";
import type { View } from "../engine/light";
import { type Box, boxes, type Machine, start } from "../engine/machines";
import { at, DIRT, type Earth, GRASS, HOT, RAIL } from "../engine/matter";
import {
  type Deck,
  decks,
  put,
  ride,
  type Train,
  under,
  wagons,
} from "../engine/rails";
import { alive } from "./roomlife";
import {
  belt,
  CARS,
  channel,
  CHIMNEYS,
  FURNACE,
  G,
  GAP,
  HALTS,
  LOCAL,
  LOOP,
  MILLS,
  round,
  TRACK,
} from "./works";

/**
 * Whatever moves by itself in a land: trains, a belt, cars on the Autobahn,
 * windmills, smoke, lanterns. None of it is made of cells, so none of it costs
 * anything where you can't see it.
 */
type Spot = { x: number; y: number; z: number };
type Seen = Array<[far: number, make: () => Box[]]>;
type Cloud = View["dust"][number];
export interface Life {
  /** One moment. You may stand in the way. */
  tick(dt: number, time: number, you: Machine, driving: boolean): void;
  seen(eye: number[], time: number, night: number): Seen;
  decks(): Deck[];
  smoke(eye: number[], time: number): Cloud[];
  near(you: Spot): Array<{ far: number; label: string; go(): void }>;
  /** Has this part of a level been done already? */
  did(level: string, step: number): boolean;
  /** Does it. Says whether that worked. */
  act(level: string, step: number): boolean;
  /** How many of the lamps are on, from 0 to 1. */
  lit(night: boolean): number;
}
export interface Hooks {
  happened(what: string): void;
  say(text: string): void;
  /** You want to go somewhere else. */
  leave(): void;
  /** You want to cook. */
  cook(): void;
  /** A light that is not made of cells. */
  lamp(x: number, y: number, z: number, n: number): void;
  /** On somebody else's land only they change the ground. */
  guest(): boolean;
}

const away = (eye: number[], x: number, y: number, z: number) =>
  Math.hypot(x - eye[0], y - eye[1], z - eye[2]);

/** The S-Bahn, and the lanterns that wait for the night. */
function town(land: Land, e: Earth, hooks: Hooks, done: Set<string>): Life {
  const { x, z } = land.station;
  const y = e.top(x, z);
  const train: Train = {
    kind: "local",
    path: Array.from({ length: 40 }, (_, i) => [x - 20 + i, y - 1, z - 3]),
    at: 35,
    speed: 0,
    wait: 0,
    stuck: true,
    goods: [],
    made: 0,
    last: "",
  };
  const all = decks(train);
  // The lanterns only stand in the old town.
  const lamps = (land.id === "town" ? NIGHTS[0].points! : []).map(([x, z]) => ({
    x,
    y: e.top(x, z),
    z,
  }));
  const on = new Set<number>(
    done.has(NIGHTS[0].id) ? lamps.map((_, i) => i) : [],
  );
  const shine = (i: number) =>
    hooks.lamp(lamps[i].x, lamps[i].y + 3, lamps[i].z, 150);
  on.forEach(shine);
  let dark = false;
  // And the fire under the pot, out in the field.
  const pot = { x: POT.x + 0.5, y: e.top(POT.x, POT.z), z: POT.z + 0.5 };
  if (land.id === "town")
    for (const s of [-4, 4]) hooks.lamp(POT.x + s, pot.y - 3, POT.z, 130);
  return {
    tick() {},
    decks: () => all,
    seen(eye, _time, night) {
      dark = night > 0.3;
      const list: Seen = [];
      wagons(train, night).forEach(({ far, b }) => {
        const d = away(eye, far.x, far.y, far.z);
        if (d < 160) list.push([d, () => b]);
      });
      const d = away(eye, x, y, z);
      if (d < 120) list.push([d, () => stop(x + 8, y, z)]);
      if (dark)
        lamps.forEach((l, i) => {
          const d = away(eye, l.x, l.y, l.z);
          if (d < 110)
            list.push([d * 0.5, () => lantern(l.x + 0.5, l.y, l.z, on.has(i))]);
        });
      return list;
    },
    smoke(eye, time) {
      if (land.id !== "town" || away(eye, pot.x, pot.y, pot.z) > 130) return [];
      return [0, 1, 2].map((k) => {
        const age = (time * 0.13 + k / 3) % 1;
        return {
          x: pot.x + Math.sin(age * 5 + k) * 0.8 + age * age * 4,
          y: pot.y + 0.5 + age * 9,
          z: pot.z + age * 1.5,
          r: 1.2 + age * 2.6,
          thick: 1.3 * Math.min(1, age * 6) * (1 - age) ** 1.5,
          steam: 1,
        };
      });
    },
    near(you) {
      const far = Math.hypot(you.x - x, you.z - z);
      if (far < 9 && Math.abs(you.y - y) < 3)
        return [{ far: 2.5, label: "Take the S-Bahn", go: hooks.leave }];
      return land.id === "town" && Math.hypot(you.x - pot.x, you.z - pot.z) < 7
        ? [{ far: 1, label: "Cook a soup", go: hooks.cook }]
        : [];
    },
    did: (level, step) => level === NIGHTS[0].id && on.has(step),
    act(level, step) {
      if (level !== NIGHTS[0].id) return true;
      on.add(step);
      shine(step);
      bell(392 * [1, 1.125, 1.25, 1.5, 2][step], 0.06);
      return true;
    },
    lit: (night) =>
      night && lamps.length ? 0.3 + (0.7 * on.size) / lamps.length : 1,
  };
}
const IRON = [0.05, 0.055, 0.065];
const lantern = (x: number, y: number, z: number, on: boolean): Box[] => [
  [x, y + 1, z, 0.06, 1, 0.06, 0, 0, IRON[0], IRON[1], IRON[2], 0],
  [x, y + 2.22, z, 0.19, 0.24, 0.19, 0, 0, 1, 0.68, 0.3, on ? 2.2 : 0.06],
  [x, y + 2.52, z, 0.25, 0.05, 0.25, 0, 0, IRON[0], IRON[1], IRON[2], 0],
];
/** A mast with a green light, and a roof to wait under. */
const stop = (x: number, y: number, z: number): Box[] => [
  [x + 3, y + 1.6, z + 1, 0.07, 1.6, 0.07, 0, 0, 0.6, 0.62, 0.64, 0],
  [x + 3, y + 3.3, z + 1, 0.42, 0.42, 0.08, 0, 0, 0.04, 0.42, 0.22, 0.55],
  [x - 8, y + 2.6, z + 1.2, 6, 0.06, 1.1, 0, 0, 0.75, 0.78, 0.8, 0],
  [x - 13, y + 1.3, z + 1.2, 0.08, 1.3, 0.08, 0, 0, 0.3, 0.32, 0.34, 0],
  [x - 3, y + 1.3, z + 1.2, 0.08, 1.3, 0.08, 0, 0, 0.3, 0.32, 0.34, 0],
  [x - 8, y + 0.3, z + 1.8, 2.4, 0.05, 0.25, 0, 0, 0.3, 0.17, 0.09, 0],
];

const COLOURS = [
  [0.7, 0.09, 0.06],
  [0.08, 0.25, 0.52],
  [0.8, 0.79, 0.74],
  [0.12, 0.36, 0.26],
  [0.82, 0.48, 0.09],
  [0.16, 0.17, 0.2],
] as const;

function works(land: Land, e: Earth, hooks: Hooks): Life {
  const iron = channel();
  // Whatever ran out when you were here last is cold by now.
  let hot = true;
  const cool = () => {
    const ends = [iron[0], iron[iron.length - 1]];
    if (!ends.every(([x, z]) => e.holds(x, G - 1, z))) return;
    hot = false;
    iron.forEach(([x, z]) => {
      if (e.get(x, G - 1, z) === HOT) e.paint(at(x, G - 1, z), DIRT);
    });
  };
  cool();
  const closed = () =>
    GAP.every(([x, z]) => e.get(x, e.top(x, z) - 1, z) === RAIL);
  let runs = closed();
  let light = runs ? 1 : 0;
  const cell = (x: number, z: number): [number, number, number] => [
    x,
    G - 1,
    z,
  ];
  const freight = [
    put(e, "freight", cell(GAP[0][0] + 1, TRACK.z1), [-1, 0]),
    put(e, "freight", cell(430, TRACK.z0), [1, 0]),
  ];
  const local = put(e, "local", cell(LOCAL.x0 + 31, LOCAL.z), [1, 0]);
  local.wait = 14;
  const all = [...freight, local];
  let floors = all.map(decks);
  const track = belt();
  // Two lanes in each direction, and everybody keeps right.
  const lanes = [4.8, 2.8, -2.8, -4.8].map((out) => {
    const p = round(LOOP, out);
    return out > 0 ? p : p.reverse();
  });
  const cars = Array.from({ length: 18 }, (_, i) => ({
    lane: [0, 1, 3, 2, 0, 3][i % 6],
    at: (i * 971) % 3300,
    pace: 0,
    want: [17, 27, 18, 29, 19, 16][i % 6] + ((i * 7) % 4),
    big: i % 6 === 0 || i % 6 === 5,
    coat: COLOURS[(i * 5) % COLOURS.length],
  }));
  const spot = (lane: number, at: number) => {
    const p = lanes[lane];
    const i = Math.floor(at) % p.length;
    const f = at % 1;
    const [a, b] = [p[i], p[(i + 1) % p.length]];
    const far = p[(i + 5) % p.length];
    return {
      x: a[0] + (b[0] - a[0]) * f + 0.5,
      z: a[1] + (b[1] - a[1]) * f + 0.5,
      yaw: Math.atan2(far[0] - a[0], far[1] - a[1]),
    };
  };
  let tapped = -99;
  let poured = 0;
  let cooled = iron.length;
  let now = 0;
  let horn = -9;

  return {
    tick(dt, time, you, driving) {
      now = time;
      if (!runs && closed()) {
        runs = true;
        [262, 330, 392].forEach((f, i) => bell(f, 0.09, i * 0.18));
        hooks.happened("rails");
      } else if (runs && !closed()) runs = false;
      light += (Number(runs) - light) * (1 - Math.exp(-dt / 1.1));
      all.forEach((t, i) => {
        if (!runs && t.kind === "freight") {
          t.speed = 0;
          return;
        }
        ride(t, e, t.kind === "freight" ? HALTS : [], dt, (x, y, z) => {
          // Nobody gets run over here. It waits, and says so.
          const wide = driving ? 1.9 : 1.1;
          if (
            Math.abs(you.x - x - 0.5) < wide &&
            Math.abs(you.z - z - 0.5) < wide &&
            you.y < y + 1.6 &&
            you.y > y - 2
          ) {
            if (time - horn > 2.5) {
              horn = time;
              bell(311, 0.12);
              bell(370, 0.12);
            }
            return true;
          }
          return all.some(
            (o, k) =>
              k !== i &&
              floors[k].some((d) => Math.hypot(d.x - x, d.z - z) < d.hz + 2),
          );
        });
        floors[i] = decks(t);
      });
      for (const c of cars) {
        const long = lanes[c.lane].length;
        let free = 60;
        for (const o of cars)
          if (o !== c && o.lane === c.lane) {
            const gap = (o.at - c.at + long) % long;
            free = Math.min(free, gap / 2 - (o.big ? 6 : 3));
          }
        const p = spot(c.lane, c.at + 8);
        const q = spot(c.lane, c.at + 18);
        if (you.y < G + 3)
          for (const [s, room] of [
            [p, 0],
            [q, 5],
          ] as const)
            if (Math.hypot(s.x - you.x, s.z - you.z) < 2.6)
              free = Math.min(free, room);
        const want = Math.min(c.want, Math.max(0, free - 1) * 2.4);
        c.pace += (want - c.pace) * (1 - Math.exp(-dt / 0.5));
        c.at = (c.at + c.pace * dt * 2) % long;
      }
      if (hooks.guest()) return;
      // It was too far away to be seen.
      if (hot) cool();
      // The iron runs, and an hour later it is cold. Here that takes a minute.
      if (time - tapped < 90) {
        const to = Math.min(iron.length, Math.floor((time - tapped) * 34));
        for (; poured < to; poured++) {
          const [x, z] = iron[poured];
          e.turn(x, G - 1, z, HOT);
        }
        const cold = Math.min(poured, Math.floor((time - tapped - 34) * 14));
        for (; cooled < cold; cooled++) {
          const [x, z] = iron[cooled];
          e.turn(x, G - 1, z, DIRT);
        }
      }
    },
    decks: () => floors.flat(),
    seen(eye, time, night) {
      const list: Seen = [];
      const add = (
        x: number,
        y: number,
        z: number,
        most: number,
        make: () => Box[],
        more = 1,
      ) => {
        const d = away(eye, x, y, z);
        if (d < most) list.push([d * more, make]);
      };
      for (const t of all)
        for (const { far: d, b } of wagons(t, night))
          add(d.x, d.y, d.z, 210, () => b, 0.7);
      for (const c of cars) {
        const { x, z, yaw } = spot(c.lane, c.at);
        add(x, G, z, 230, () => vehicle(x, z, yaw, c.big, c.coat, c.at / 2));
      }
      MILLS.forEach((m, i) =>
        add(m.x, m.y, m.z, 420, () => mill(m, time * 0.8 + i), 0.45),
      );
      // The belt goes past you, and every car is a little further than the last.
      const step = track.length / 11;
      const inside = away(eye, CARS.x + CARS.w / 2, G, CARS.z + CARS.d / 2);
      if (inside < 110)
        for (let i = 0; i < 11; i++) {
          const u = ((runs ? time * 2.2 : 0) + i * step) % track.length;
          const k = Math.floor(u);
          const [x, z] = track[k];
          const [a, b] = track[Math.min(track.length - 1, k + 1)];
          const f = u - k;
          const yaw = Math.atan2(a - x || 0, b - z || 0.001);
          const [px, pz] = [x + (a - x) * f + 0.5, z + (b - z) * f + 0.5];
          add(px, G, pz, 90, () => half(px, pz, yaw, u / track.length, i));
        }
      if (inside < 90)
        for (let i = 0; i < 8; i++) {
          const [x, z] = track[Math.floor(((i + 0.5) / 8) * track.length)];
          const side = i % 2 ? 2.4 : -2.4;
          add(
            x,
            G,
            z,
            70,
            () => robot(x + 0.5, z + side, side, runs ? time + i : i),
            1.3,
          );
        }
      if (time - tapped < 34) {
        const { x, z } = FURNACE;
        add(x, G, z + 9, 90, () => sparks(x + 0.5, z + 9.5, time), 0.3);
      }
      return list;
    },
    smoke(eye, time) {
      if (!runs) return [];
      return [...CHIMNEYS]
        .sort((a, b) => away(eye, a[0], G, a[1]) - away(eye, b[0], G, b[1]))
        .slice(0, 2)
        .flatMap(([x, z], i) =>
          [0, 1, 2].map((k) => {
            const age = (time * 0.085 + k / 3 + i * 0.17) % 1;
            return {
              x: x + 0.5 + age * age * 13,
              y: G + 53 + age * 17,
              z: z + 0.5 + age * 4,
              r: 2.2 + age * 7,
              thick: 2.6 * Math.min(1, age * 7) * (1 - age) ** 1.4,
              steam: 1,
            };
          }),
        );
    },
    near(you) {
      const list: Array<{ far: number; label: string; go(): void }> = [];
      const { x, z } = land.station;
      if (Math.abs(you.x - x) < 24 && Math.abs(you.z - z) < 8)
        list.push({ far: 2.8, label: "Take the S-Bahn", go: hooks.leave });
      const f = { x: FURNACE.x, z: FURNACE.z + 14 };
      if (Math.hypot(you.x - f.x, you.z - f.z) < 8 && now - tapped > 60)
        list.push({
          far: 0,
          label: "Tap the furnace",
          go() {
            if (hooks.guest()) return hooks.say("Only the owner can do that.");
            if (!runs)
              return hooks.say("No ore, no iron. The train has to run.");
            tapped = now;
            poured = cooled = 0;
            bell(130, 0.2);
            bell(65, 0.25, 0.1);
            hooks.happened("tap");
          },
        });
      return list;
    },
    did(level, step) {
      if (level !== "rails") return false;
      const [x, z] = GAP[step];
      return e.get(x, e.top(x, z) - 1, z) === RAIL;
    },
    act(level, step) {
      if (level !== "rails") return true;
      if (hooks.guest()) {
        hooks.say("Only the owner can do that.");
        return false;
      }
      const [x, z] = GAP[step];
      const y = e.top(x, z) - 1;
      if (e.get(x, y, z) !== GRASS && y !== G - 1) {
        hooks.say("Something is in the way. Dig it out first.");
        return false;
      }
      e.turn(x, y, z, RAIL);
      bell(880 + step * 110, 0.05);
      return true;
    },
    lit: () => light,
  };
}

type Paint = readonly [number, number, number];
/** Small helper: boxes around a point, turned with it. */
function kit(x: number, y: number, z: number, yaw: number) {
  const out: Box[] = [];
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  return {
    out,
    add(
      a: number,
      b: number,
      d: number,
      hx: number,
      hy: number,
      hz: number,
      k: Paint | number[],
      glow = 0,
      tilt = 0,
    ) {
      out.push([
        x + c * a + s * d,
        y + b,
        z - s * a + c * d,
        ...[hx, hy, hz, yaw, tilt, k[0], k[1], k[2], glow],
      ] as Box);
    },
  };
}
const DARK = [0.05, 0.055, 0.07];
const PANE = [0.08, 0.13, 0.17];
function vehicle(
  x: number,
  z: number,
  yaw: number,
  big: boolean,
  coat: Paint,
  way: number,
) {
  if (!big) {
    const m = { ...CAR, x, z, y: G, yaw };
    return boxes(m, coat);
  }
  const { out, add } = kit(x, G, z, yaw);
  add(0, 0.95, 2.6, 0.62, 0.72, 0.75, coat);
  add(0, 1.2, 3.34, 0.55, 0.3, 0.03, PANE, 0.1);
  add(0, 1.12, -1.1, 0.64, 0.82, 2.75, [0.78, 0.79, 0.78]);
  add(0, 1.12, -1.1, 0.65, 0.16, 2.76, coat);
  for (const d of [2.5, -2.4, -3.2])
    add(0, 0.24, d, 0.62, 0.24, -10, DARK, 0, way / -0.24);
  for (const a of [-0.45, 0.45]) {
    add(a, 0.5, 3.36, 0.1, 0.07, 0.03, [1, 0.9, 0.7], 1.6);
    add(a, 0.45, -3.86, 0.1, 0.06, 0.03, [0.9, 0.05, 0.03], 0.8);
  }
  return out;
}
const CAR = {
  ...start("car", 0, 0, { top: () => G } as unknown as Earth),
  speed: 1,
};
/** Three wings, and the hub they turn around. */
function mill(m: Spot, turn: number): Box[] {
  const out: Box[] = [
    [m.x + 0.6, m.y + 0.5, m.z + 0.5, 1.9, 0.8, 0.8, 0, 0, 0.85, 0.86, 0.86, 0],
  ];
  for (let i = 0; i < 3; i++) {
    const a = turn + (i * Math.PI * 2) / 3;
    out.push([
      m.x + 2.7,
      m.y + 0.5 + Math.sin(a) * 9,
      m.z + 0.5 + Math.cos(a) * 9,
      0.14,
      0.55,
      9,
      0,
      a,
      ...[0.88, 0.89, 0.88, 0],
    ] as Box);
  }
  return out;
}
/** A car on the belt: first only its bones, then its skin, then its colour. */
function half(x: number, z: number, yaw: number, part: number, i: number) {
  const { out, add } = kit(x, G + 0.12, z, yaw);
  const bare = [0.42, 0.44, 0.47];
  const coat = part > 0.68 ? COLOURS[i % COLOURS.length] : bare;
  add(0, 0.16, 0, 0.42, 0.07, 1.1, bare);
  if (part > 0.12)
    for (const d of [-0.72, 0.72]) add(0, 0.18, d, 0.5, 0.18, 0.18, DARK);
  if (part > 0.3) add(0, 0.38, 0, 0.47, 0.16, 1.15, coat);
  if (part > 0.45) add(0, 0.82, -0.12, 0.41, 0.03, 0.5, coat);
  if (part > 0.8) add(0, 0.64, -0.12, 0.4, 0.17, 0.58, PANE, 0.1);
  else if (part > 0.45)
    for (const d of [-0.62, 0.4]) add(0, 0.62, d, 0.4, 0.2, 0.05, coat);
  return out;
}
/** An arm that bends down to the belt, does something, and looks up again. */
function robot(x: number, z: number, side: number, time: number) {
  const { out, add } = kit(x, G, z, side > 0 ? Math.PI : 0);
  const orange = [0.85, 0.32, 0.04];
  const dip = Math.max(0, Math.sin(time * 1.9)) ** 2;
  add(0, 0.35, 0, 0.35, 0.35, 0.35, DARK);
  add(0, 1.3, 0.15, 0.16, 0.75, 0.18, orange, 0, 0.15);
  const a = -0.25 - dip * 0.5;
  add(
    0,
    2 + Math.sin(a) * 0.8,
    0.3 + Math.cos(a) * 0.8,
    0.13,
    0.13,
    0.85,
    orange,
    0,
    a,
  );
  const [ty, tz] = [2 + Math.sin(a) * 1.6, 0.3 + Math.cos(a) * 1.6];
  add(0, ty - 0.2, tz, 0.07, 0.25, 0.07, DARK);
  if (dip > 0.75) add(0, ty - 0.5, tz, 0.09, 0.09, 0.09, [0.7, 0.85, 1], 5);
  return out;
}
const sparks = (x: number, z: number, time: number): Box[] =>
  Array.from({ length: 16 }, (_, i) => {
    const age = (time * 1.6 + i * 0.37) % 1;
    const a = i * 2.4;
    const v = 2 + (i % 5) * 0.8;
    return [
      x + Math.sin(a) * v * age,
      G + 1 + 5 * age * (1.3 - age * 1.6) + (i % 3) * 0.3,
      z + Math.abs(Math.cos(a)) * v * age * 1.6,
      ...[0.06, 0.06, 0.06, a, age * 9, 1, 0.55, 0.15, 6 * (1 - age)],
    ] as Box;
  });

export { under };
export const createLife = (
  land: Land,
  e: Earth,
  hooks: Hooks,
  done: Set<string>,
): Life =>
  land.id === "works"
    ? works(land, e, hooks)
    : land.id === "room"
      ? alive(e, hooks)
      : town(land, e, hooks, done);
