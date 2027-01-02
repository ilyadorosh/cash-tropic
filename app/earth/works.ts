import type { Ride } from "./campus";
import {
  AIR,
  at,
  ASPHALT,
  BLUE,
  BRICK,
  CONCRETE,
  COPPER,
  CREAM,
  DIRT,
  type Earth,
  GLASS,
  GRASS,
  HOT,
  inside,
  LAMP,
  LANE,
  NX,
  NZ,
  OCHRE,
  PANES,
  type Piece,
  PLOUGH,
  RAIL,
  ROAD,
  ROCK,
  ROOF,
  ROSE,
  SAGE,
  SHEET,
  SOIL,
  STEEL,
  TIMBER,
  turned,
  WATER,
  WHEAT,
  WOOD,
} from "../engine/matter";
import type { Halt } from "../engine/rails";
import { house, tree } from "./town";

/**
 * The works: everything industrial about Bavaria on one plain. Ore comes by
 * ship, a train takes it round, and at the end there is a car. Around all of
 * it runs an Autobahn, and behind that there are only fields.
 */
export const VERSION = 1;
/** The first free cell above the ground. All of it is flat. */
export const G = 40;

interface Loop {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  r: number;
}
export const LOOP: Loop = { x0: 26, z0: 26, x1: 549, z1: 437, r: 72 };
export const TRACK: Loop = { x0: 168, z0: 72, x1: 534, z1: 372, r: 26 };
/** The streets cross here. */
export const CROSS = { x: 300, z: 220 };
export const CANAL = { x0: 96, x1: 118 };
export const BASIN = { x0: 118, x1: 150, z0: 268, z1: 332 };
export const FURNACE = { x: 216, z: 122 };
export const IRON = { x: 186, z: 136, w: 100, d: 66, h: 17 };
export const ENGINES = { x: 314, z: 92, w: 112, d: 108, h: 14 };
export const CARS = { x: 392, z: 240, w: 128, d: 104, h: 12 };
export const PENCILS = { x: 344, z: 318 };
export const TOYS = { x: 236, z: 268 };
export const STATION = { x: 306, z: 390 };
export const LOCAL = { z: 398, x0: 290, up: 430, high: 6 };
/** Three rails are missing here. */
export const GAP: Array<[number, number]> = [
  [268, TRACK.z1],
  [267, TRACK.z1],
  [266, TRACK.z1],
  [265, TRACK.z1],
];

/** Along a rectangle with round corners, one point after the other. */
export function round({ x0, z0, x1, z1, r }: Loop, out = 0, step = 0.5) {
  const [a, b, c, d] = [x0 - out, z0 - out, x1 + out, z1 + out];
  const q = r + out;
  const all: Array<[number, number]> = [];
  const line = (x: number, z: number, u: number, v: number) => {
    const n = Math.ceil(Math.hypot(u - x, v - z) / step);
    for (let i = 0; i < n; i++)
      all.push([x + ((u - x) * i) / n, z + ((v - z) * i) / n]);
  };
  const bow = (x: number, z: number, from: number) => {
    const n = Math.ceil((q * Math.PI) / 2 / step);
    for (let i = 0; i < n; i++) {
      const w = from + ((Math.PI / 2) * i) / n;
      all.push([x + Math.cos(w) * q, z + Math.sin(w) * q]);
    }
  };
  // Against the clock, seen from above: on the right side of the road.
  line(a + q, d, c - q, d);
  bow2(c - q, d - q, Math.PI / 2);
  line(c, d - q, c, b + q);
  bow2(c - q, b + q, 0);
  line(c - q, b, a + q, b);
  bow2(a + q, b + q, -Math.PI / 2);
  line(a, b + q, a, d - q);
  bow2(a + q, d - q, -Math.PI);
  return all;
  function bow2(x: number, z: number, from: number) {
    const start = all.length;
    bow(x, z, from - Math.PI / 2);
    // The other way round.
    all.push(...all.splice(start).reverse());
  }
}
/** How far from the middle line. Inside is negative. */
export function off({ x0, z0, x1, z1, r }: Loop, x: number, z: number) {
  const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const a = Math.abs(x - cx) - (x1 - x0) / 2 + r;
  const b = Math.abs(z - cz) - (z1 - z0) / 2 + r;
  return (
    Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r
  );
}
/** Every cell on the way, and never only corner to corner. */
function trace(
  points: Array<[number, number]>,
  put: (x: number, z: number) => void,
) {
  let [x, z] = points[0].map(Math.round);
  put(x, z);
  for (const p of [...points, points[0]]) {
    const [u, v] = p.map(Math.round);
    while (x !== u || z !== v) {
      if (x !== u) {
        x += Math.sign(u - x);
        put(x, z);
      }
      if (z !== v) {
        z += Math.sign(v - z);
        put(x, z);
      }
    }
  }
}

/** The same die as in the picture, so the fields go on beyond the edge. */
export function dice(x: number, y: number, z: number) {
  const f = (v: number) => v - Math.floor(v);
  let [a, b, c] = [x, y, z].map((v) => f(v * 0.1031));
  const d = a * (c + 31.32) + b * (b + 31.32) + c * (a + 31.32);
  a += d;
  b += d;
  c += d;
  return f((a + b) * c);
}
export function field(x: number, z: number) {
  const row = Math.floor(z / 46);
  const u = x / 74 + row * 0.37;
  const h = dice(Math.floor(u), row, 4);
  return h < 0.34
    ? GRASS
    : h < 0.58
      ? WHEAT
      : h < 0.76
        ? GRASS
        : h < 0.9
          ? PLOUGH
          : GRASS;
}

type Side = "n" | "s" | "e" | "w";
interface Hall {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  wall: number;
  panes: number;
  roof: "saw" | "flat";
  doors: Array<[side: Side, along: number, wide: number, high: number]>;
}

export function shape(e: Earth) {
  const { cells } = e;
  const set = (x: number, y: number, z: number, m: number) => {
    if (inside(x, y, z)) cells[at(x, y, z)] = m;
  };
  const box = (
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    m: number,
  ) => {
    for (let z = z0; z <= z1; z++)
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) set(x, y, z, m);
  };
  const top = (x: number, z: number, m: number) => set(x, G - 1, z, m);
  const flat = (x0: number, x1: number, z0: number, z1: number, m: number) =>
    box(x0, x1, G - 1, G - 1, z0, z1, m);
  /** A round thing: how wide it is at every height, and what it is made of. */
  const turn = (
    cx: number,
    cz: number,
    y0: number,
    high: number,
    wide: (y: number) => number,
    what: (y: number, far: number, a: number) => number,
    full = false,
  ) => {
    for (let y = 0; y < high; y++) {
      const r = wide(y);
      const n = Math.ceil(r);
      for (let b = -n; b <= n; b++)
        for (let a = -n; a <= n; a++) {
          const far = Math.hypot(a, b);
          if (far > r + 0.35 || (!full && far < r - 0.95)) continue;
          const m = what(y, far, Math.atan2(b, a));
          if (m) set(cx + a, y0 + y, cz + b, m);
        }
    }
  };
  const place = (p: Piece, x: number, z: number, y = G) => {
    for (let k = 0; k < p.d; k++)
      for (let j = 0; j < p.h; j++)
        for (let i = 0; i < p.w; i++) {
          const m = p.cells[i + p.w * (j + p.h * k)];
          if (m) set(x + i, y + j, z + k, m);
        }
  };

  // ── The ground ────────────────────────────────────────────────────────────
  for (let z = 0; z < NZ; z++)
    for (let x = 0; x < NX; x++) {
      const works = off(TRACK, x, z) < 6;
      for (let y = 0; y < G - 1; y++)
        cells[at(x, y, z)] = y < G - 9 ? ROCK : SOIL;
      top(x, z, works ? GRASS : field(x, z));
    }

  // The canal, and the harbour next to it.
  const { x0, x1 } = CANAL;
  box(x0 - 1, x1 + 1, G - 9, G - 1, 0, NZ - 1, CONCRETE);
  box(
    BASIN.x0,
    BASIN.x1 + 1,
    G - 9,
    G - 1,
    BASIN.z0 - 1,
    BASIN.z1 + 1,
    CONCRETE,
  );
  for (const [a, b, c, d] of [
    [x0, x1, 0, NZ - 1],
    [BASIN.x0, BASIN.x1, BASIN.z0, BASIN.z1],
  ]) {
    box(a, b, G - 8, G - 4, c, d, WATER);
    box(a, b, G - 3, G - 1, c, d, AIR);
  }

  // ── Roads ─────────────────────────────────────────────────────────────────
  const wet = (x: number, z: number) =>
    x >= x0 - 1 && x <= x1 + 1 && z >= 0 && z < NZ;
  const pave = (x: number, z: number, m: number) => {
    top(x, z, m);
    if (wet(x, z)) set(x, G - 2, z, CONCRETE);
  };
  for (let z = 0; z < NZ; z++)
    for (let x = 0; x < NX; x++) {
      const d = off(LOOP, x, z);
      if (Math.abs(d) < 6.8) pave(x, z, Math.abs(d) < 1.3 ? GRASS : ASPHALT);
      else if (Math.abs(d) < 7.6 && wet(x, z)) {
        pave(x, z, CONCRETE);
        set(x, G, z, CONCRETE);
      }
    }
  /** A street with a pavement on both sides, and lamps. */
  const street = (a: number, b: number, line: number, alongX: boolean) => {
    for (let q = a; q <= b; q++)
      for (let k = -7; k <= 7; k++) {
        const [x, z] = alongX ? [q, line + k] : [line + k, q];
        if (Math.abs(off(LOOP, x, z)) < 6.8 && Math.abs(k) > 4) continue;
        pave(x, z, Math.abs(k) > 4 ? ROAD : k ? ASPHALT : LANE);
      }
    for (let q = a + 14; q < b - 6; q += 22)
      for (const k of [-6, 6]) {
        const [x, z] = alongX ? [q, line + k] : [line + k, q];
        if (Math.abs(off(LOOP, x, z)) < 9 || wet(x, z)) continue;
        if (Math.abs(off(TRACK, x, z)) < 4) continue;
        const other = alongX ? CROSS.x : CROSS.z;
        if (Math.abs(q - other) < 9) continue;
        box(x, x, G, G + 3, z, z, STEEL);
        set(x, G + 4, z, LAMP);
      }
  };
  street(LOOP.x0 + 1, LOOP.x1 - 1, CROSS.z, true);
  street(86, LOOP.z1 - 1, CROSS.x, false);
  flat(CROSS.x - 4, CROSS.x + 4, CROSS.z - 7, CROSS.z + 7, ASPHALT);
  flat(CROSS.x - 7, CROSS.x + 7, CROSS.z - 4, CROSS.z + 4, ASPHALT);
  flat(CROSS.x - 4, CROSS.x + 4, LOOP.z1 - 6, LOOP.z1 + 2, ASPHALT);
  for (const x of [LOOP.x0, LOOP.x1])
    flat(
      x - 6 + (x > 99 ? 0 : 4),
      x + 6 - (x > 99 ? 4 : 0),
      CROSS.z - 4,
      CROSS.z + 4,
      ASPHALT,
    );

  // ── Yards between the halls ───────────────────────────────────────────────
  flat(178, 292, 84, 204, CONCRETE);
  flat(308, 432, 84, 206, CONCRETE);
  flat(384, 526, 230, 350, CONCRETE);
  flat(152, 176, 262, 338, CONCRETE);
  flat(316, 372, 290, 352, ROAD);
  flat(196, 284, 236, 300, ROAD);
  flat(270, 336, 380, 404, ROAD);
  // Ways from the streets to the doors.
  flat(286, 292, 164, 176, ASPHALT);
  flat(308, 314, 140, 152, ASPHALT);
  flat(364, 376, 200, 212, ASPHALT);
  flat(400, 412, 228, 240, ASPHALT);
  flat(484, 496, 228, 240, ASPHALT);

  const hall = (o: Hall) => {
    const [a, b] = [o.x + o.w - 1, o.z + o.d - 1];
    flat(o.x, a, o.z, b, CONCRETE);
    const roof = (x: number) => (o.roof === "saw" ? (x - o.x) % 10 : 0);
    for (let z = o.z; z <= b; z++)
      for (let x = o.x; x <= a; x++) {
        const edge = x === o.x || x === a || z === o.z || z === b;
        const u = x === o.x || x === a ? z - o.z : x - o.x;
        const post = u % 7 === 0;
        const rise = Math.floor(roof(x) * 0.55);
        if (edge)
          for (let y = 0; y < o.h + (z === o.z || z === b ? rise : 0); y++) {
            const light = !post && y > 2 && y < o.h - 2 && y % 7 !== 0;
            set(x, G + y, z, light ? o.panes : o.wall);
          }
        else if ((x - o.x) % 20 === 10 && (z - o.z) % 14 === 7)
          box(x, x, G, G + o.h - 1, z, z, STEEL);
        // Every tooth has glass to the north, so nobody works in the sun.
        if (o.roof === "saw") {
          set(x, G + o.h + rise, z, SHEET);
          if (roof(x) === 0 && x > o.x && !edge)
            box(x, x, G + o.h, G + o.h + 5, z, z, GLASS);
          if (roof(x) === 0 && !edge) set(x, G + o.h, z, STEEL);
        } else
          set(
            x,
            G + o.h,
            z,
            (z - o.z) % 14 > 4 &&
              (z - o.z) % 14 < 10 &&
              !edge &&
              (x - o.x) % 20 > 2
              ? GLASS
              : SHEET,
          );
        if (!edge && (x - o.x) % 20 === 0 && (z - o.z) % 14 === 0) {
          set(x, G + o.h - 1, z, STEEL);
          set(x, G + o.h - 2, z, LAMP);
        }
        if (!edge && (z - o.z) % 14 === 7 && o.roof === "flat")
          set(x, G + o.h - 1, z, STEEL);
      }
    for (const [side, along, wide, high] of o.doors)
      for (let k = 0; k < wide; k++)
        for (let y = 0; y <= high; y++) {
          const [x, z] =
            side === "n" || side === "s"
              ? [o.x + along + k, side === "n" ? o.z : b]
              : [side === "w" ? o.x : a, o.z + along + k];
          set(x, G + y, z, y === high ? STEEL : AIR);
        }
  };

  // ── The ironworks ─────────────────────────────────────────────────────────
  hall({
    ...IRON,
    wall: BRICK,
    panes: PANES,
    roof: "flat",
    doors: [
      ["e", 28, 13, 7],
      ["w", 28, 11, 7],
      ["s", 60, 13, 7],
    ],
  });
  const f = FURNACE;
  // Three pillars step aside for it.
  for (const z of [7, 21, 35].map((d) => IRON.z + d)) {
    box(f.x, f.x, G, G + IRON.h - 2, z, z, AIR);
    box(f.x + 3, f.x + 3, G, G + IRON.h - 2, z, z, STEEL);
  }
  // The iron runs out of the furnace, through the wall and into the moulds.
  for (const [x, z] of channel())
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      if (e.get(x + a, G - 1, z + b) === CONCRETE) top(x + a, z + b, BRICK);
  channel().forEach(([x, z]) => top(x, z, DIRT));
  turn(
    f.x,
    f.z,
    G,
    48,
    (y) =>
      y < 7
        ? 9
        : y < 16
          ? 9 + (y - 7) * 0.22
          : y < 42
            ? 11 - (y - 16) * 0.24
            : 4.4,
    (y) => (y < 7 ? BRICK : y % 6 === 0 ? STEEL : SHEET),
  );
  turn(
    f.x,
    f.z,
    G,
    5,
    () => 7,
    () => HOT,
    true,
  );
  // Where it comes out.
  box(f.x - 1, f.x + 1, G, G + 2, f.z + 7, IRON.z, AIR);
  box(f.x - 1, f.x + 1, G, G + 1, f.z + 7, f.z + 8, HOT);
  turn(
    f.x,
    f.z,
    G + 47,
    1,
    () => 4,
    () => HOT,
    true,
  );
  // A walk around it, held by four posts, and the gas pipe down to the washer.
  turn(
    f.x,
    f.z,
    G + 20,
    1,
    () => 14,
    (_, far) => (far > 10 ? STEEL : 0),
    true,
  );
  for (const [a, b] of [
    [13, 0],
    [-13, 0],
    [0, -13],
  ])
    box(f.x + a, f.x + a, G, G + 19, f.z + b, f.z + b, STEEL);
  for (let i = 0; i <= 30; i++) {
    const [x, y] = [f.x + 4 + i, G + 46 - Math.max(0, i - 6)];
    box(x, x + 1, y, y + 2, f.z - 2, f.z, STEEL);
  }
  turn(
    f.x + 36,
    f.z - 2,
    G,
    26,
    (y) => (y < 20 ? 5 : 5 - (y - 20) * 0.6),
    (y) => (y % 9 === 8 ? STEEL : SHEET),
  );
  for (let i = 0; i < 3; i++)
    turn(
      f.x - 26,
      96 + i * 13,
      G,
      32,
      (y) => (y < 26 ? 4.4 : Math.sqrt(Math.max(0, 20 - (y - 26) ** 2))),
      (y) => (y % 8 === 7 ? STEEL : SHEET),
    );
  // Three chimneys, with a white band where the planes fly.
  for (const [x, z] of CHIMNEYS)
    turn(
      x,
      z,
      G,
      52,
      (y) => 3.3 - y * 0.02,
      (y) => (y > 44 && y < 49 ? CREAM : BRICK),
    );

  // ── The engine works ──────────────────────────────────────────────────────
  hall({
    ...ENGINES,
    wall: BRICK,
    panes: PANES,
    roof: "saw",
    doors: [
      ["w", 48, 11, 7],
      ["s", 50, 11, 7],
      ["e", 48, 11, 7],
    ],
  });
  // One engine as large as a house, and the wheel it turns.
  const [ex, ez] = [ENGINES.x + 34, ENGINES.z + 26];
  box(ex, ex + 25, G, G + 1, ez, ez + 7, BRICK);
  box(ex + 1, ex + 24, G + 2, G + 5, ez + 1, ez + 6, SAGE);
  for (let i = 0; i < 4; i++) {
    box(
      ex + 2 + i * 6,
      ex + 5 + i * 6,
      G + 6,
      G + 9,
      ez + 2,
      ez + 5,
      i % 2 ? SHEET : SAGE,
    );
    box(ex + 3 + i * 6, ex + 4 + i * 6, G + 10, G + 10, ez + 3, ez + 4, COPPER);
  }
  // Rows of machines, with something to walk between.
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 7; i++) {
      const [x, z] = [ENGINES.x + 8 + i * 14, ENGINES.z + 66 + j * 9];
      if (Math.abs(x - ENGINES.x - 55) < 10) continue;
      box(x, x + 5, G, G + 1, z, z + 2, i % 3 ? SAGE : BLUE);
      box(x + 1, x + 2, G + 2, G + 3, z, z + 2, SHEET);
      set(x + 4, G + 2, z + 1, i % 2 ? STEEL : COPPER);
    }

  // ── The car works ─────────────────────────────────────────────────────────
  hall({
    ...CARS,
    wall: SHEET,
    panes: GLASS,
    roof: "flat",
    doors: [
      ["n", 8, 13, 6],
      ["n", 92, 13, 6],
      ["w", 60, 11, 6],
    ],
  });
  for (const [x, z] of belt()) top(x, z, STEEL);

  // ── Pencils ───────────────────────────────────────────────────────────────
  hall({
    x: 318,
    z: 240,
    w: 60,
    d: 46,
    h: 10,
    wall: OCHRE,
    panes: OCHRE + 5,
    roof: "saw",
    doors: [
      ["w", 18, 9, 5],
      ["s", 26, 9, 5],
    ],
  });
  for (const [x, z, high, m] of PENCIL) {
    // Six sides, a cone of wood, and the tip in the same colour.
    const six = (y: number) => (y < high ? 4 : 4 * (1 - (y - high) / 11));
    turn(
      x,
      z,
      G,
      high + 11,
      six,
      (y, _, a) => {
        const wave = high - 1 + Math.round(Math.abs(Math.sin(a * 3)) * 1.6);
        return y < 3 ? SHEET : y < wave ? m : y < high + 7 ? CREAM : m;
      },
      true,
    );
  }
  const [px, pz, ph] = PENCIL[1];
  // A balcony below the cone of the middle one.
  turn(
    px,
    pz,
    G + ph - 6,
    1,
    () => 8,
    (_, far) => (far > 4 ? TIMBER : 0),
    true,
  );
  turn(
    px,
    pz,
    G + ph - 5,
    1,
    () => 8,
    (_, _f, a) => (Math.round(a * 4) % 2 ? STEEL : 0),
  );

  // ── Toys ──────────────────────────────────────────────────────────────────
  const cube = (x: number, y: number, z: number, n: number, m: number) => {
    for (let k = 0; k < n; k++)
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const edge = [i, j, k].filter((v) => v === 0 || v === n - 1).length;
          if (!edge) continue;
          const mid = [i, j, k].filter(
            (v) => v > n / 2 - 3 && v < n / 2 + 2,
          ).length;
          set(x + i, y + j, z + k, edge > 1 ? CREAM : mid === 2 ? GLASS : m);
        }
  };
  const [tx, tz] = [TOYS.x, TOYS.z];
  cube(tx - 26, G, tz - 18, 16, BLUE);
  cube(tx - 8, G, tz - 20, 16, ROSE);
  cube(tx + 10, G, tz - 18, 16, SAGE);
  cube(tx - 17, G + 16, tz - 19, 16, OCHRE);
  cube(tx + 1, G + 16, tz - 19, 16, COPPER);
  cube(tx - 8, G + 32, tz - 18, 14, ROSE);
  box(tx - 2, tx + 1, G, G + 4, tz - 5, tz - 5, AIR);

  // ── The harbour ───────────────────────────────────────────────────────────
  for (const [x, z, r] of [
    [158, 272, 7],
    [159, 286, 6],
    [158, 328, 7],
  ])
    turn(
      x,
      z,
      G,
      r,
      (y) => r - y,
      () => DIRT,
      true,
    );
  // The crane: two gates, and an arm out over the water.
  for (const z of [298, 308]) {
    box(154, 154, G, G + 20, z, z, STEEL);
    box(164, 164, G, G + 20, z, z, STEEL);
    box(154, 164, G + 20, G + 21, z, z, STEEL);
  }
  box(154, 164, G + 20, G + 20, 298, 308, STEEL);
  for (let x = 122; x <= 176; x++) {
    set(x, G + 22, 302, OCHRE);
    set(x, G + 22, 304, OCHRE);
    set(x, G + 25, 303, OCHRE);
    if (x % 4 === 0) box(x, x, G + 22, G + 25, 303, 303, OCHRE);
  }
  box(157, 162, G + 21, G + 27, 300, 306, SHEET);
  box(156, 156, G + 22, G + 25, 301, 305, GLASS);
  // A ship full of ore.
  for (let z = 276; z < 326; z++) {
    const slim = Math.max(0, 3 - (z - 276), z - 323);
    for (let x = 126 + slim; x <= 137 - slim; x++) {
      const rim =
        x === 126 + slim || x === 137 - slim || z === 276 || z === 325;
      box(x, x, G - 5, G - 4, z, z, STEEL);
      if (rim) box(x, x, G - 3, G - 2, z, z, STEEL);
      else if (z > 280 && z < 312)
        box(x, x, G - 3, G - 3 + (Math.abs(x - 131.5) < 3 ? 1 : 0), z, z, DIRT);
      else set(x, G - 3, z, WOOD);
    }
  }
  box(128, 135, G - 2, G + 1, 314, 321, CREAM);
  box(128, 135, G, G, 313, 313, AIR);
  box(128, 135, G, G, 314, 314, GLASS);
  box(127, 136, G + 2, G + 2, 313, 322, SHEET);

  // ── Rails ─────────────────────────────────────────────────────────────────
  const lay = (x: number, z: number) => {
    top(x, z, RAIL);
  };
  trace(round(TRACK), lay);
  GAP.forEach(([x, z]) => top(x, z, GRASS));
  // The local line: out over the Autobahn, on stilts.
  const s = LOCAL;
  for (let x = s.x0; x < NX; x++) {
    const up = Math.max(0, Math.min(s.high, Math.floor((x - s.up) / 9)));
    const y = G - 1 + up;
    for (let k = -1; k <= 1; k++) {
      if (up) set(x, y - 1, s.z + k, CONCRETE);
      set(x, y, s.z + k, k ? CONCRETE : RAIL);
    }
    const clear = Math.abs(off(LOOP, x, s.z)) > 8;
    if (up > 1 && x % 12 === 0 && clear)
      box(x, x, G, y - 2, s.z - 1, s.z + 1, CONCRETE);
  }

  // ── The station and the village ───────────────────────────────────────────
  const [sx, sz] = [STATION.x, STATION.z];
  hall({
    x: sx - 34,
    z: sz - 10,
    w: 26,
    d: 10,
    h: 6,
    wall: BRICK,
    panes: PANES,
    roof: "flat",
    doors: [
      ["s", 10, 5, 4],
      ["n", 10, 5, 4],
    ],
  });
  box(sx - 24, sx - 20, G + 6, G + 13, sz - 7, sz - 3, BRICK);
  box(sx - 23, sx - 21, G + 9, G + 11, sz - 2, sz - 2, CREAM);
  turn(
    sx - 22,
    sz - 5,
    G + 14,
    4,
    (y) => 3.4 - y,
    () => COPPER,
    true,
  );
  // A roof over the platform.
  for (let x = sx - 30; x <= sx + 26; x += 14) {
    box(x, x, G, G + 4, sz + 4, sz + 4, STEEL);
    set(x + 7, G + 4, sz + 4, LAMP);
  }
  box(sx - 32, sx + 28, G + 5, G + 5, sz + 2, sz + 6, GLASS);
  box(sx - 32, sx + 28, G + 5, G + 5, sz + 4, sz + 4, STEEL);
  const walls = [CREAM, OCHRE, ROSE, SAGE];
  [
    [176, 384],
    [192, 384],
    [210, 384],
    [176, 408],
    [192, 410],
    [226, 384],
    [240, 386],
  ].forEach(([x, z], i) => {
    const p = house(9, 11, 2, walls[i % 4], i % 2 ? TIMBER : walls[i % 4]);
    place(i % 2 ? turned(p) : p, x, z);
  });
  flat(170, 256, 398, 404, ROAD);
  flat(250, 296, 398, 400, ROAD);
  // A white church with an onion on top.
  const [cx, cz] = [216, 414];
  box(cx - 5, cx + 5, G, G + 8, cz - 6, cz + 14, CREAM);
  box(cx - 4, cx + 4, G, G + 7, cz - 5, cz + 13, AIR);
  for (let i = 0; i < 7; i++) {
    box(cx - 6 + i, cx + 6 - i, G + 9 + i, G + 9 + i, cz + 1, cz + 15, ROOF);
    if (i < 6)
      box(cx - 5 + i, cx + 5 - i, G + 9 + i, G + 9 + i, cz + 2, cz + 13, AIR);
  }
  for (const z of [cz, cz + 5, cz + 10])
    for (const x of [cx - 5, cx + 5]) box(x, x, G + 3, G + 6, z, z + 1, GLASS);
  box(cx - 3, cx + 3, G, G + 21, cz - 7, cz - 1, CREAM);
  box(cx - 2, cx + 2, G, G + 20, cz - 6, cz - 2, AIR);
  box(cx, cx, G, G + 2, cz - 7, cz - 7, AIR);
  box(cx - 1, cx + 1, G + 15, G + 18, cz - 7, cz - 7, GLASS);
  const onion = [3.6, 3, 3.9, 4.4, 4.2, 3.4, 2.3, 1.3, 0.8, 1.1, 0.6, 0.4, 0.4];
  turn(
    cx,
    cz - 4,
    G + 22,
    onion.length,
    (y) => onion[y],
    () => COPPER,
    true,
  );

  // ── The wind, and trees ───────────────────────────────────────────────────
  for (const m of MILLS)
    turn(
      m.x,
      m.z,
      G,
      m.y - G,
      (y) => 1.7 - y * 0.02,
      () => CREAM,
      true,
    );
  const wood = [tree(7), tree(8), tree(9)];
  for (let z = 8; z < NZ - 8; z += 9)
    for (let x = 8; x < NX - 8; x += 9) {
      const h = dice(x, z, 7);
      const u = x + Math.floor(h * 5);
      const v = z + Math.floor(dice(x, z, 8) * 5);
      const near =
        Math.abs(off(LOOP, u, v)) < 11 || Math.abs(off(TRACK, u, v)) < 5;
      const line = Math.abs(off(TRACK, u, v) - 15) < 5;
      const m = e.get(u, G - 1, v);
      if (near || h > (line ? 0.5 : 0.1) || m !== GRASS) continue;
      if (e.solid(u, G, v) || Math.abs(v - LOCAL.z) < 6) continue;
      const roof = [
        [-2, 0],
        [2, 0],
        [0, -2],
        [0, 2],
      ].some(
        ([a, b]) =>
          e.solid(u + a, G + 5, v + b) || e.get(u + a, G - 1, v + b) !== GRASS,
      );
      if (!roof) place(wood[Math.floor(h * 97) % 3], u - 2, v - 2);
    }
  e.fresh();
}

export const CHIMNEYS: Array<[number, number]> = [
  [262, 98],
  [274, 98],
  [262, 112],
];
/** Where they stand, how high, and in which colour. */
export const PENCIL: Array<[number, number, number, number]> = [
  [PENCILS.x - 15, PENCILS.z, 26, COPPER],
  [PENCILS.x, PENCILS.z, 38, BLUE],
  [PENCILS.x + 15, PENCILS.z, 30, ROSE],
];
export const MILLS = [
  { x: 62, y: 84, z: 96 },
  { x: 58, y: 88, z: 160 },
  { x: 66, y: 84, z: 300 },
];
/** The way of the iron, in the order it runs. */
export function channel(): Array<[number, number]> {
  const all: Array<[number, number]> = [];
  const { x } = FURNACE;
  for (let z = FURNACE.z + 9; z <= IRON.z + 46; z++) all.push([x, z]);
  for (const z of [IRON.z + 16, IRON.z + 32, IRON.z + 46])
    for (let i = 1; i < 26; i++) {
      if (x - i > IRON.x + 3) all.push([x - i, z]);
      all.push([x + i, z]);
    }
  // From the furnace outwards, whichever way it takes.
  return all.sort(
    (a, b) => Math.abs(a[0] - x) + a[1] - (Math.abs(b[0] - x) + b[1]),
  );
}
/** The belt goes up and down the hall, and ends in front of the door. */
export function belt(): Array<[number, number]> {
  const { x, z, w, d } = CARS;
  const all: Array<[number, number]> = [];
  const [a, b] = [x + 14, x + w - 14];
  const rows = [z + d - 16, z + d - 40, z + d - 64];
  rows.forEach((v, i) => {
    for (let k = 0; k <= b - a; k++) all.push([i % 2 ? b - k : a + k, v]);
    const next = rows[i + 1];
    if (next) for (let q = v - 1; q > next; q--) all.push([i % 2 ? a : b, q]);
  });
  return all;
}

export const HALTS: Halt[] = [
  { x: TRACK.x0, z: 300, name: "Harbour", takes: "", gives: "ore" },
  { x: 236, z: TRACK.z0, name: "Ironworks", takes: "ore", gives: "steel" },
  {
    x: 400,
    z: TRACK.z0,
    name: "Engine works",
    takes: "steel",
    gives: "engine",
  },
  { x: TRACK.x1, z: 290, name: "Car works", takes: "engine", gives: "car" },
  { x: 330, z: TRACK.z1, name: "Station", takes: "car", gives: "" },
];
const [mx, mz, mh] = PENCIL[1];
export const CLIMB: Array<Ride & { done?: string }> = [
  {
    label: "Climb the pencil",
    from: [mx + 0.5, G, mz + 6.5],
    to: [mx + 0.5, G + mh - 5, mz + 6.5],
    done: "up the pencil",
  },
  {
    label: "Climb down",
    from: [mx + 0.5, G + mh - 5, mz + 6.5],
    to: [mx + 0.5, G, mz + 8.5],
  },
];
