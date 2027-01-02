import type { Kind } from "../engine/machines";
import {
  AIR,
  at,
  BLACK,
  BLUE,
  CONCRETE,
  COPPER,
  CREAM,
  type Earth,
  GRASS,
  inside,
  LAMP,
  LEAF,
  NX,
  NZ,
  OCHRE,
  PLANK,
  RAIL,
  RED,
  ROCK,
  ROOF,
  ROSE,
  SAGE,
  SHEET,
  SOIL,
  STONE,
  TIMBER,
  WHEAT,
  WHITE,
  WINDOW,
} from "../engine/matter";
import type { Tag } from "./lands";
import type { Level } from "./levels";
import type { Voices } from "./people";
import type { Sign, Stop } from "./signs";

/**
 * A room in Nuremberg. Here a block is one centimetre, so the carpet is a
 * meadow, a jacket is a mountain, and the S-Bahn ends in a slipper. On the
 * floor lies the plan of a small rover, and the rover stands next to it.
 */
/** The first free cell above the floorboards. */
export const F = 12;
/** The inside of the walls. */
export const ROOM = { x0: 6, x1: 539, z0: 6, z1: 457 };
export const CARPET = { x0: 100, x1: 470, z0: 160, z1: 430, up: 2 };
/** From the slipper through the sleeve and the wall, to a stop in the open. */
export const LINE = { x: 232, z: 200, r: 26, end: 64, out: 570 };
export const SLEEVE = { x0: 330, x1: 452, z: LINE.z, r: 8 };
export const JACKET = { x: 398, z: 252, rx: 62, rz: 44, up: 19 };
export const BAG = { x: 300, z: 348, w: 36, d: 34, h: 23 };
export const DESK = { x0: 300, x1: 476, z0: 392, z1: 457, y: F + 53 };
export const SHELF = { x0: 508, x1: 539, z0: 44, z1: 104 };
/** What stands on its boards: the floor of each. */
export const BOARDS = [F + 2, F + 29, F + 55, F + 82];
export const RUG = { x0: 96, x1: 194, z0: 40, z1: 152 };
/** Two bats lean on the rug, one next to the other. This is where they end. */
export const BATS = { x: 145, z0: 112, z1: 129, up: 6 };
export const TIN = { x: 506, z: 420, r: 18, h: 14 };
export const BED = { x1: 92, z0: 214, y: F + 41 };
export const CUP = { x: 446, z: 408 };
export const DINO = { x: 514, y: BOARDS[1] + 9, z: 62 };
export const GEM = { x: 356, z: 372 };
export const ROVER = { x: 275, z: 128 };
/** Five golf balls in a row, as they lay there. */
export const GOLF = Array.from({ length: 5 }, (_, i) => ({
  x: 176 + i * 4.4,
  z: 300 + i * 3.6,
}));
export const PONG = [
  { x: 119, z: 66 },
  { x: 171, z: 74 },
];

// ── The plan of the wires ───────────────────────────────────────────────────

export const PLAN = { x0: 300, x1: 466, z0: 34, z1: 140 };
/** The driver chip, seen from above, and where its pins are. */
export const CHIP = { x0: 370, x1: 390, z0: 67, z1: 101 };
/** As in its data sheet: 1 to 8 down the left side, 9 to 16 up the right one. */
export const PINS = {
  left: ["VCC1", "INA1", "INB1", "VDD1", "VCC2", "INA2", "INB2", "VDD2"],
  right: ["OUTA1", "GND", "GND", "OUTB1", "OUTA2", "GND", "GND", "OUTB2"],
};
export const pinZ = (i: number) => 70 + i * 4;
/** What the little computer has to say, for these two motors. */
export const signals = (
  [left, right]: readonly [number, number] = [0, 0],
): [inA1: number, inB1: number, inA2: number, inB2: number] =>
  [left, -left, right, -right].map((v) => Math.max(0, v)) as never;
/** Where these four wires come down from the board, and where they end. */
export const WIRES = [
  { from: 332, pin: 1 },
  { from: 328, pin: 2 },
  { from: 324, pin: 5 },
  { from: 320, pin: 6 },
];
/** And the four that go on to the motors. */
export const OUTS = [
  { pin: 0, wire: 0 },
  { pin: 3, wire: 1 },
  { pin: 4, wire: 2 },
  { pin: 7, wire: 3 },
];
export const MOTORS = [
  { x: 442, z: 76 },
  { x: 442, z: 92 },
];
const BATTERY = { x: 319, z: 116 };

/** The same line for whoever draws it: a loop that is mostly out of sight. */
export const CURVE = { x0: LINE.x, x1: 900, z0: -500, z1: LINE.z, r: LINE.r };

/** Along the line, from the slipper to the last stop. */
function track() {
  const all: Array<[number, number]> = [];
  const add = (x: number, z: number) => {
    const was = all[all.length - 1];
    if (was?.[0] === x && was[1] === z) return;
    // Never only corner to corner.
    if (was && was[0] !== x && was[1] !== z) all.push([was[0], z]);
    all.push([x, z]);
  };
  for (let z = LINE.end; z <= LINE.z - LINE.r; z++) add(LINE.x, z);
  for (let a = 0; a <= 90; a++) {
    const w = (a / 180) * Math.PI;
    add(
      Math.round(LINE.x + LINE.r * (1 - Math.cos(w))),
      Math.round(LINE.z - LINE.r * (1 - Math.sin(w))),
    );
  }
  for (let x = LINE.x + LINE.r; x <= LINE.out; x++) add(x, LINE.z);
  return all;
}
/** How high the rail lies: up onto the carpet, and down again behind it. */
const railY = (x: number, z: number) => {
  const { x0, x1, z0, up } = CARPET;
  const deep = Math.min(x - x0, x1 - x, z - z0) + 2;
  return F - 1 + Math.max(0, Math.min(up, Math.ceil(deep / 2)));
};

export function shape(e: Earth) {
  const { cells } = e;
  const set = (x: number, y: number, z: number, m: number) => {
    if (inside(x, y, z)) cells[at(x, y, z)] = m;
  };
  /** From here to there, both of them included. */
  const box = (
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    m: number,
  ) => {
    for (let z = Math.round(z0); z <= z1; z++)
      for (let y = Math.round(y0); y <= y1; y++)
        for (let x = Math.round(x0); x <= x1; x++) set(x, y, z, m);
  };
  /** Anything round, if it says for every cell what it is. */
  const blob = (
    [x, y, z]: number[],
    [rx, ry, rz]: number[],
    m: number | ((a: number, b: number, c: number) => number),
  ) => {
    for (let c = -Math.ceil(rz); c <= rz; c++)
      for (let b = -Math.ceil(ry); b <= ry; b++)
        for (let a = -Math.ceil(rx); a <= rx; a++) {
          if ((a / rx) ** 2 + (b / ry) ** 2 + (c / rz) ** 2 > 1) continue;
          const what = typeof m === "number" ? m : m(a, b, c);
          if (what) set(x + a, y + b, z + c, what);
        }
  };
  /** Standing up: so wide at every height. */
  const post = (
    x: number,
    z: number,
    y0: number,
    high: number,
    r: (y: number) => number,
    m: (y: number, far: number) => number,
  ) => {
    for (let y = 0; y < high; y++) {
      const n = Math.ceil(r(y));
      for (let c = -n; c <= n; c++)
        for (let a = -n; a <= n; a++) {
          const far = Math.hypot(a, c);
          const what = far <= r(y) + 0.3 && m(y, r(y) - far);
          if (what) set(x + a, y0 + y, z + c, what);
        }
    }
  };
  /** A picture, one letter for each cell. The first row is the top. */
  const paint = (
    rows: string[],
    ink: Record<string, number>,
    put: (a: number, b: number, m: number) => void,
  ) =>
    rows.forEach((row, b) =>
      Array.from(row).forEach((c, a) => ink[c] && put(a, b, ink[c])),
    );

  // ── Floor and walls ───────────────────────────────────────────────────────
  const { x0, x1, z0, z1 } = ROOM;
  for (let z = 0; z < NZ; z++)
    for (let x = 0; x < NX; x++) {
      const out = x > x1 + 6;
      const wall = !out && (x < x0 || x > x1 || z < z0 || z > z1);
      for (let y = 0; y < F; y++)
        set(x, y, z, y < 5 ? ROCK : y < F - 1 ? SOIL : out ? GRASS : PLANK);
      if (wall) for (let y = 0; y < 96; y++) set(x, y, z, WHITE);
      // The skirting board.
      else if (!out && (x === x0 || x === x1 || z === z0 || z === z1))
        for (let y = F; y < F + 6; y++) set(x, y, z, CREAM);
    }

  // ── What you see from the window: the town, as small as it looks from here
  outside(set, box, post);
  const pane = { z0: 176, z1: 328, y0: F + 32, y1: F + 78 };
  box(
    x1 - 1,
    pane.y0 - 3,
    pane.z0 - 3,
    x1 + 7,
    pane.y1 + 3,
    pane.z1 + 3,
    WHITE,
  );
  box(x1 - 1, pane.y0, pane.z0, x1 + 7, pane.y1, pane.z1, AIR);
  box(x1 + 2, pane.y0, 251, x1 + 4, pane.y1, 253, WHITE);
  box(x1 + 2, F + 58, pane.z0, x1 + 4, F + 60, pane.z1, WHITE);
  box(x1 - 6, pane.y0 - 5, pane.z0 - 6, x1, pane.y0 - 3, pane.z1 + 6, WHITE);

  // ── The door. Somebody was in here before, and left a red line on it ─────
  box(330, F, z0, 412, 95, z0 + 1, CREAM);
  for (const x of [328, 413]) box(x, F, z0, x + 1, 95, z0 + 2, WHITE);
  box(346, F + 40, z0 + 2, 396, 95, z0 + 2, WHITE);
  box(370, F + 48, z0 + 3, 372, 95, z0 + 3, RED);
  box(330, F, z0, 412, F, z0 + 1, BLACK);

  // ── The meadow, and a mat like a field of wheat ──────────────────────────
  for (let z = CARPET.z0; z <= CARPET.z1; z++)
    for (let x = CARPET.x0; x <= CARPET.x1; x++) {
      const edge = Math.min(
        x - CARPET.x0,
        CARPET.x1 - x,
        z - CARPET.z0,
        CARPET.z1 - z,
      );
      set(x, F, z, edge ? SOIL : GRASS);
      if (edge) set(x, F + 1, z, GRASS);
    }
  box(476, F, 108, 532, F, 178, WHEAT);
  box(RUG.x0, F, RUG.z0, RUG.x1, F, RUG.z1, WHITE);
  for (let x = RUG.x0; x <= RUG.x1; x += 2)
    for (const z of [RUG.z0 - 1, RUG.z1 + 1]) set(x, F, z, WHITE);

  // ── Two bats. Their far end lies on something, so they are a ramp ────────
  for (const x of [BATS.x - 8, BATS.x + 8]) {
    const long = BATS.z1 - BATS.z0;
    for (let z = BATS.z0; z <= BATS.z1; z++) {
      const u = (z - BATS.z0) / long;
      // Round at the handle, and nearly straight where it ends.
      const w = 7.6 * Math.sqrt(1 - Math.max(0, 0.55 - u) ** 2 * 2.6);
      const h = Math.round(u * BATS.up);
      for (let a = -8; a <= 8; a++)
        if (Math.abs(a) <= w)
          box(x + a, F + 1, z, x + a, F + 1 + h, z, h ? PLANK : BLACK);
      for (let a = -8; a <= 8; a++)
        if (Math.abs(a) <= w) set(x + a, F + 1 + h, z, BLACK);
    }
    box(x - 1, F + 1, BATS.z0 - 11, x + 1, F + 1, BATS.z0 - 1, OCHRE);
  }

  // ── The jacket ────────────────────────────────────────────────────────────
  const j = JACKET;
  for (let z = j.z - j.rz; z <= j.z + j.rz; z++)
    for (let x = j.x - j.rx; x <= j.x + j.rx; x++) {
      const far = ((x - j.x) / j.rx) ** 2 + ((z - j.z) / j.rz) ** 2;
      if (far >= 1) continue;
      // Quilted: a seam every few steps, and air between them.
      const seam = Math.abs(((x + 4000 + Math.sin(z * 0.09) * 5) % 13) - 6.5);
      const puff = 1 - (Math.max(0, seam - 4) / 2.5) * 0.24;
      const fold = 1 + 0.14 * Math.sin(x * 0.06 + z * 0.13);
      const h = Math.round(j.up * Math.sqrt(1 - far) * puff * fold);
      const m = x < j.x - 26 ? RED : x < j.x + 18 ? CREAM : BLACK;
      box(x, F + 2, z, x, F + 1 + h, z, m);
    }
  blob([j.x + 34, F + 12, j.z - 6], [22, 15, 26], BLACK);
  /** A sleeve: a tube you can go through. */
  const sleeve = (
    a0: number,
    a1: number,
    mid: number,
    r: number,
    along: boolean,
    cuffs: number[],
  ) => {
    for (let a = a0; a <= a1; a++) {
      const cuff = cuffs.some((c) => Math.abs(a - c) < 5);
      const out = cuff ? r - 1.4 : r - 1.6 * Math.abs(Math.sin(a * 0.26)) ** 6;
      for (let b = -r; b <= r; b++)
        for (let y = 0; y <= r + 4; y++) {
          const d = Math.hypot(b, y - 3);
          const [x, z] = along ? [a, mid + b] : [mid + b, a];
          if (d > out) continue;
          set(x, F + 2 + y, z, d < r - 3 ? AIR : cuff ? BLACK : RED);
        }
    }
  };
  sleeve(SLEEVE.x0, SLEEVE.x1, SLEEVE.z, SLEEVE.r, true, [SLEEVE.x0 + 3]);
  sleeve(j.z + 36, j.z + 92, 416, 8, false, [j.z + 90]);

  // ── Two slippers. One of them is a station ───────────────────────────────
  for (const [x, z] of [
    [LINE.x, 76],
    [262, 62],
  ]) {
    for (let b = -17; b <= 17; b++) {
      const u = b / 17;
      const w = Math.round((6.6 - u * 0.9) * Math.sqrt(1 - Math.abs(u) ** 5));
      box(x - w, F, z + b, x + w, F + 1, z + b, BLACK);
      // Straps with light between them.
      if (b > -13 && b < 5 && (b + 40) % 5 > 1)
        for (let a = -w; a <= w; a++) {
          const y = Math.round(8.4 * Math.sqrt(1 - (a / (w + 0.6)) ** 2));
          box(
            x + a,
            F + 2 + Math.max(0, y - 1),
            z + b,
            x + a,
            F + 2 + y,
            z + b,
            BLACK,
          );
        }
    }
  }

  // ── A paper bag, open to the west ────────────────────────────────────────
  {
    const { x, z, w, d, h } = BAG;
    const y = F + 2;
    const [a, b] = [x, z - d / 2];
    for (let i = 0; i < w; i++) {
      // Crumpled: no two folds are alike, and the lip is torn.
      const torn = i < 4 ? Math.round(2 + 2 * Math.sin(i * 2.2)) : 0;
      const c = Math.round(Math.sin(i * 0.5) * 0.8);
      box(a + i, y, b + c, a + i, y + h - torn, b + c + 1, OCHRE);
      box(a + i, y, b + d - c, a + i, y + h - torn, b + d - c + 1, OCHRE);
      if (torn < 2)
        box(a + i, y + h + c, b, a + i, y + h + c, b + d + 1, OCHRE);
      box(a + i, y - 1, b + 1, a + i, y - 1, b + d, OCHRE);
    }
    box(a + w - 1, y, b, a + w, y + h, b + d + 1, OCHRE);
  }

  // ── The bed, and a blanket down to the floor ─────────────────────────────
  {
    const top = BED.y - 1;
    box(x0, F, BED.z0 + 3, BED.x1 - 4, F + 12, z1, PLANK);
    box(x0, F + 13, BED.z0 + 2, BED.x1 - 3, top - 3, z1, WHITE);
    const bands = [SHEET, WHITE, ROSE, WHITE, SHEET, ROSE];
    for (let z = BED.z0; z <= z1; z++) {
      const m = bands[Math.floor((z - BED.z0) / 42) % bands.length];
      const wave = Math.round(1.4 * Math.sin(z * 0.23));
      for (let x = x0; x <= BED.x1 + wave; x++) {
        const dot = (x % 14) + (z % 14) === 7 || (x % 14) - (z % 14) === 7;
        const high = top - Math.round(1.3 + 1.3 * Math.sin(x * 0.1 + z * 0.07));
        box(x, top - 4, z, x, high, z, dot ? BLACK : m);
      }
      box(BED.x1 + wave - 1, F + 1, z, BED.x1 + wave, top - 4, z, m);
    }
    blob([46, top + 1, 432], [34, 9, 19], WHITE);
  }

  desk(set, box, post);
  shelf(set, box, blob, paint);

  // ── A tin of gingerbread, and what is left of Christmas on top of it ─────
  {
    const { x, z, r, h } = TIN;
    box(x - r, F, z - r, x + r, F + h - 1, z + r, RED);
    for (const y of [F, F + h - 1]) {
      box(x - r - 1, y, z - r - 1, x + r + 1, y, z + r + 1, OCHRE);
    }
    // The castle on its side.
    paint(
      [
        "....o.........",
        "...ooo........",
        "...ccc...o....",
        "...ccc..ooo...",
        "...ccc..ccc.o.",
        "o..ccc.occcooo",
        "c.cccccccccccc",
        "cccccccccccccc",
      ],
      { o: OCHRE, c: CREAM },
      (a, b, m) => {
        for (const k of [0, 1])
          for (const q of [0, 1]) {
            set(x - r - 1, F + h - 3 - b, z - 14 + a * 2 + k, m);
            set(x - 14 + a * 2 + q, F + h - 3 - b, z - r - 1, m);
          }
      },
    );
    baubles().forEach((b) => blob([b.x, b.y, b.z], [3.2, 3.2, 3.2], b.m));
  }

  plan(set, box, paint, post);

  // ── The railway, on top of all of it ─────────────────────────────────────
  for (const [x, z] of track()) {
    const y = railY(x, z);
    // Through the wall, where a mouse would.
    if (x > x1 - 2 && x < x1 + 8)
      for (let b = -6; b <= 6; b++)
        box(
          x,
          F,
          z + b,
          x,
          F + 5 + Math.round(4 * Math.sqrt(1 - (b / 7) ** 2)),
          z + b,
          AIR,
        );
    for (let b = -1; b <= 1; b++) {
      const [u, v] =
        x === LINE.x && z < LINE.z - LINE.r ? [x + b, z] : [x, z + b];
      if (z < 96 && x === LINE.x) box(u, F, v, u, F + 1, v, AIR);
      if (y > F - 1 && e.get(u, y - 1, v) === AIR) set(u, y - 1, v, SOIL);
    }
    box(x, F - 1, z, x, y - 1, z, SOIL);
    set(x, y, z, RAIL);
    if (x === LINE.out) box(x + 1, F - 1, z - 1, x + 1, F, z + 1, RED);
    for (let up = 1; up < 4; up++)
      if (e.get(x, y + up, z) === GRASS) set(x, y + up, z, AIR);
  }

  // ── Up to the desk on a ruler, with a line every five centimetres ────────
  for (let i = 0; i < 63; i++) {
    const y = F + Math.round((i / 62) * (DESK.y - 1 - F));
    const x = DESK.x0 - 63 + i;
    box(x, Math.max(F, y - 2), 418, x, y, 422, OCHRE);
    if (i % 5 === 0) box(x, y, 418, x, y, i % 10 ? 419 : 421, BLACK);
  }
  e.fresh();
}

type Set = (x: number, y: number, z: number, m: number) => void;
type Fill = (
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  m: number,
) => void;
type Post = (
  x: number,
  z: number,
  y0: number,
  high: number,
  r: (y: number) => number,
  m: (y: number, far: number) => number,
) => void;
type Paint = (
  rows: string[],
  ink: Record<string, number>,
  put: (a: number, b: number, m: number) => void,
) => void;

/** Nuremberg on the horizon: the castle on its rock, and two churches. */
function outside(set: Set, box: Fill, post: Post) {
  /** The rock of the castle, and a valley for the train. */
  const hill = (z: number) =>
    Math.round(
      (17 * Math.exp(-(((z - 240) / 44) ** 2)) + 2 * Math.sin(z * 0.11)) *
        Math.max(0, Math.min(1, (Math.abs(z - LINE.z) - 6) / 22)),
    );
  for (let z = 0; z < NZ; z++)
    for (let x = 546; x < NX; x++) {
      const h = Math.max(0, Math.round(hill(z) * Math.min(1, (x - 545) / 9)));
      if (h) box(x, F, z, x, F + h - 2, z, STONE);
      if (h) set(x, F + h - 1, z, GRASS);
    }
  const roof = (
    x0: number,
    z0: number,
    w: number,
    d: number,
    y: number,
    m = ROOF,
  ) => {
    for (let i = 0; i * 2 <= w; i++)
      box(x0 - 1 + i, y + i, z0 - 1, x0 + w - i, y + i, z0 + d, m);
  };
  const house = (
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    m: number,
  ) => {
    const y = F + Math.max(0, hill(z + d / 2));
    for (let b = z; b < z + d; b++)
      for (let a = x; a < x + w; a++)
        for (let k = F; k < y + h; k++) {
          const open = k >= y && (k - y) % 3 === 1 && (a + b) % 2 === 1;
          set(a, k, b, open ? m + WINDOW : m);
        }
    roof(x, z, w, d, y + h);
  };
  const walls = [CREAM, OCHRE, ROSE, SAGE, TIMBER];
  // Row after row, and none as high as the one next to it.
  for (let z = 8, i = 0; z < 452; i++) {
    const d = 7 + ((i * 5) % 6);
    if (Math.abs(z + d / 2 - LINE.z) > 12 + d / 2 && Math.abs(z - 240) > 34) {
      house(
        549 + ((i * 3) % 4),
        z,
        7,
        d,
        5 + ((i * 7) % 6),
        walls[(i * 3) % 5],
      );
      if (i % 2) house(561, z + 2, 8, d, 8 + ((i * 5) % 7), walls[(i * 2) % 5]);
    }
    z += d + 1 + (i % 3 === 2 ? 4 : 0);
  }
  // The castle: a round tower, a hall, a wall between them.
  const rock = F + 17;
  box(554, F, 217, 570, rock + 6, 262, STONE);
  box(556, rock + 7, 236, 567, rock + 14, 260, STONE);
  roof(556, 236, 12, 25, rock + 15);
  post(
    561,
    222,
    rock,
    24,
    () => 4.4,
    (y) => (y % 7 === 3 ? STONE + WINDOW : STONE),
  );
  post(
    561,
    222,
    rock + 24,
    7,
    (y) => 5 - y * 0.75,
    () => ROOF,
  );
  box(558, rock + 7, 266, 564, rock + 20, 272, STONE);
  roof(558, 266, 7, 7, rock + 21);
  // Two towers and one roof, and further down two more of them.
  for (const [z, high, m] of [
    [150, 34, COPPER],
    [330, 30, ROOF],
  ]) {
    for (const k of [z, z + 12]) {
      box(556, F, k, 561, F + high, k + 5, STONE);
      for (let i = 0; i < 9; i++)
        box(
          556 + i * 0.34,
          F + high + 1 + i,
          k + i * 0.34,
          561 - i * 0.34,
          F + high + 1 + i,
          k + 5 - i * 0.34,
          m,
        );
    }
    box(558, F, z + 3, 573, F + 16, z + 14, STONE);
    roof(558, z + 3, 16, 12, F + 17);
  }
  // The television tower, thin as a needle.
  post(
    566,
    396,
    F,
    58,
    (y) => (y > 36 && y < 43 ? 3.4 : y > 50 ? 0.4 : 1.2),
    (y) => (y > 36 && y < 43 ? SHEET : CONCRETE),
  );
  for (let z = 14; z < 450; z += 23)
    if (Math.abs(z - LINE.z) > 12) {
      post(
        548,
        z,
        F + 2,
        5,
        (y) => 2.2 - Math.abs(y - 2) * 0.5,
        () => LEAF,
      );
    }
}

function desk(set: Set, box: Fill, post: Post) {
  const { x0, x1, z0, z1, y } = DESK;
  box(x0, y - 3, z0, x1, y - 1, z1, SHEET);
  for (const x of [x0, x1 - 4]) box(x, F, z0 + 4, x + 4, y - 4, z1, SHEET);
  box(x0, F + 14, z1 - 3, x1, y - 4, z1, SHEET);
  /** A screen on its foot, looking north. */
  const screen = (x: number, z: number, w: number, h: number, m: number) => {
    box(x + w / 2 - 8, y, z - 3, x + w / 2 + 8, y, z + 6, m);
    box(x + w / 2 - 2, y, z + 2, x + w / 2 + 2, y + 5, z + 4, m);
    box(x, y + 3, z, x + w - 1, y + 2 + h, z + 2, m);
    box(x + 2, y + 5, z, x + w - 3, y + h, z, BLACK);
  };
  SCREENS.forEach((s) => screen(s.x, s.z, s.w, s.h, s.m));
  // A lamp that looks down, with half a moon in it.
  post(
    LIGHT.x,
    448,
    y,
    2,
    () => 6,
    () => BLACK,
  );
  box(LIGHT.x, y, 448, LIGHT.x, y + 28, 448, BLACK);
  box(LIGHT.x, y + 28, LIGHT.z, LIGHT.x, y + 28, 448, BLACK);
  post(
    LIGHT.x,
    LIGHT.z,
    y + 19,
    10,
    (k) => (k > 6 ? 2.4 : 4.4),
    () => BLACK,
  );
  post(
    LIGHT.x,
    LIGHT.z,
    y + 15,
    4,
    (k) => [2.2, 3.4, 4, 4.2][k],
    () => LAMP,
  );
  // Tea, in paper and in clay.
  post(
    CUP.x,
    CUP.z,
    y,
    10,
    (k) => 3.3 + k * 0.12,
    (k, far) => (far < 1 || !k ? WHITE : k < 8 ? SOIL : 0),
  );
  post(
    330,
    410,
    y,
    10,
    () => 4.4,
    (k, far) => (far < 1.2 || !k ? RED : k < 8 ? SOIL : 0),
  );
  for (const [a, b] of [
    [5, 7],
    [6, 7],
    [7, 6],
    [7, 5],
    [7, 4],
    [6, 3],
    [5, 3],
  ])
    set(330 + a, y + b, 410, RED);
  // A keyboard, a few sheets, and a remote control with every colour there is.
  box(366, y, 408, 410, y, 421, BLACK);
  for (let b = 0; b < 4; b++)
    for (let a = 0; a < 14; a++)
      box(
        367 + a * 3,
        y + 1,
        409 + b * 3,
        368 + a * 3,
        y + 1,
        410 + b * 3,
        WHITE,
      );
  box(340, y, 398, 361, y, 427, WHITE);
  for (let b = 0; b < 8; b++)
    box(343, y, 401 + b * 3, 350 + ((b * 5) % 9), y, 401 + b * 3, BLACK);
  box(418, y, 400, 425, y, 412, WHITE);
  [RED, SAGE, BLUE, OCHRE, LAMP, ROSE, COPPER, BLACK, RED].forEach((m, i) =>
    set(420 + (i % 3) * 2, y, 402 + Math.floor(i / 3) * 3, m),
  );
  // Below: a reel with an orange cable, and where everything is plugged in.
  post(
    446,
    440,
    F,
    12,
    () => 11,
    (k, far) => (k < 2 || k > 9 ? OCHRE : far > 4 ? BLACK : ROOF),
  );
  box(370, F, 444, 414, F + 3, 449, WHITE);
  for (let i = 0; i < 6; i++)
    box(374 + i * 7, F + 3, 446, 376 + i * 7, F + 3, 447, BLACK);
}
export const LIGHT = { x: 432, z: 424 };
/** What the screens show is drawn by whoever is near enough to see it. */
export const SCREENS = [
  { x: 312, z: 440, w: 40, h: 26, m: WHITE },
  { x: 366, z: 442, w: 54, h: 28, m: BLACK },
  { x: 442, z: 444, w: 26, h: 28, m: BLACK },
];

function shelf(
  set: Set,
  box: Fill,
  blob: (at: number[], r: number[], m: number) => void,
  paint: Paint,
) {
  const { x0, x1, z0, z1 } = SHELF;
  box(x1 - 1, F, z0, x1, 95, z1, BLUE);
  for (const z of [z0, z1 - 1]) box(x0, F, z, x1, 95, z + 1, BLUE);
  for (const y of BOARDS) box(x0, y - 2, z0, x1, y - 1, z1, BLUE);
  const [one, two, three] = BOARDS;

  // At the bottom a drone with a cage of wire around every propeller.
  {
    const [x, y, z] = [522, one + 5, 74];
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      for (let i = 0; i <= 9; i++) set(x + a * i, y, z + b * i, WHITE);
      for (let i = 0; i < 48; i++) {
        const w = (i / 24) * Math.PI;
        set(
          Math.round(x + a * 8 + Math.cos(w) * 7),
          y + 1,
          Math.round(z + b * 11 + Math.sin(w) * 7),
          WHITE,
        );
      }
      box(
        x + a * 8 - 4,
        y + 2,
        z + b * 11,
        x + a * 8 + 4,
        y + 2,
        z + b * 11,
        a > 0 ? RED : WHITE,
      );
      box(x + a * 9, one, z + b * 9, x + a * 9, y, z + b * 9, WHITE);
    }
    box(x - 3, y - 1, z - 4, x + 3, y + 1, z + 4, WHITE);
    box(x - 1, y + 2, z - 3, x + 1, y + 2, z + 3, RED);
  }

  // An alarm clock, and somebody who watches over everything.
  box(520, two, 78, 527, two + 17, 101, BLACK);
  box(519, two + 3, 81, 519, two + 14, 98, SAGE);
  // Midnight, and a new year.
  const [bar, open, dots] = [
    "111.111...111.111",
    "1.1.1.1...1.1.1.1",
    "1.1.1.1.1.1.1.1.1",
  ];
  paint(
    [bar, open, open, dots, open, dots, open, open, bar],
    { "1": BLACK },
    (a, b, m) => set(518, two + 13 - b, 81 + a, m),
  );
  {
    const { x, z } = DINO;
    // The body is behind the head, light as sand.
    blob([x + 12, two + 7, z], [9, 5.4, 5.4], CREAM);
    for (const [a, b] of [
      [6, -4],
      [6, 3],
      [17, -4],
      [17, 3],
    ])
      box(x + a, two, z + b, x + a + 2, two + 5, z + b + 1, CREAM);
    box(x + 20, two + 6, z - 1, x + 24, two + 8, z + 1, CREAM);
    // The collar with small horns all around it, the face, and a beak.
    for (let b = -10; b <= 10; b++)
      for (let y = -4; y <= 12; y++) {
        const r = Math.hypot(b, y - 2);
        const horn = Math.round((Math.atan2(y - 2, b) * 9) / Math.PI) % 2;
        if (r < 8.4 || (r < 9.7 && horn))
          set(x + 4, two + 8 + y, z + b, r < 8.4 ? BLACK : CREAM);
      }
    box(x - 1, two + 4, z - 3, x + 3, two + 13, z + 3, BLACK);
    box(x - 3, two + 5, z - 2, x - 2, two + 8, z + 2, BLACK);
    box(x - 4, two + 3, z - 1, x - 2, two + 5, z + 1, SHEET);
    set(x - 3, two + 9, z, CREAM);
    set(x - 4, two + 10, z, CREAM);
    // Two long horns, forward and up.
    for (const b of [-3, 3])
      for (let k = 0; k < 6; k++)
        box(x - k, two + 13 + k, z + b, x - k, two + 14 + k, z + b, CREAM);
    // And the eyes, that somebody else gave him. They never look the same way.
    for (const [b, up, on] of [
      [-5, 0, 2],
      [3, 1, 0],
    ]) {
      box(x - 2, two + 9, z + b, x - 2, two + 11, z + b + 2, WHITE);
      set(x - 2, two + 9 + up, z + b + on, BLACK);
    }
  }

  // A unicorn out of bricks, next to a board with chalk.
  {
    const [x, y, z] = [520, three, 58];
    for (const [a, b] of [
      [-3, 0],
      [3, 0],
      [-3, 13],
      [3, 13],
    ])
      box(x + a - 1, y, z + b, x + a + 1, y + 6, z + b + 2, WHITE);
    box(x - 4, y + 7, z, x + 4, y + 12, z + 15, WHITE);
    box(x - 2, y + 11, z - 3, x + 2, y + 19, z + 2, WHITE);
    box(x - 2, y + 16, z - 9, x + 2, y + 20, z + 1, WHITE);
    for (const [k, m] of [RED, OCHRE, OCHRE, SAGE, BLUE].entries())
      box(
        x - 1,
        y + 20 - k * 2,
        z + 2 + k,
        x + 1,
        y + 21 - k * 2,
        z + 4 + k,
        m,
      );
    box(x - 2, y + 21, z - 3, x + 2, y + 22, z, ROSE);
    box(x, y + 23, z - 2, x, y + 26, z - 2, OCHRE);
    for (const a of [-3, 3]) {
      box(x + a, y + 18, z - 5, x + a, y + 19, z - 4, BLACK);
      set(x + a, y + 19, z - 4, WHITE);
    }
    box(x - 1, y + 10, z + 16, x + 1, y + 12, z + 18, COPPER);
  }
  box(534, three, 80, 535, three + 24, 101, PLANK);
  box(533, three + 2, 82, 533, three + 22, 99, BLACK);
  paint(
    [
      "..1...1..",
      ".1.1.1.1.",
      "1...1...1",
      "1.......1",
      ".1.....1.",
      "..1...1..",
      "...1.1...",
      "....1....",
    ],
    { "1": WHITE },
    (a, b, m) => {
      set(532, three + 18 - b, 82 + a * 2, m);
      set(533, three + 18 - b, 82 + a * 2, WHITE);
    },
  );
  // Small lamps on round boards.
  for (const z of [84, 92]) {
    for (let c = -3; c <= 3; c++)
      for (let a = -3; a <= 3; a++)
        if (Math.hypot(a, c) < 3.6)
          set(520 + a, three, z + c, (a + c) % 3 ? WHITE : LAMP);
  }

  // Hearts out of paper, on a string along the wall.
  for (let i = 0; i < 6; i++) {
    const [y, z] = [
      F + 62 - Math.round(7 * Math.sin((i / 5) * Math.PI)),
      110 + i * 10,
    ];
    paint(
      [".1.1.", "11111", "11111", ".111.", "..1.."],
      { "1": RED },
      (a, b, m) => set(x1, y - b, z + a, m),
    );
  }
}

/** Red, gold and silver, piled up as well as they can be. */
export function baubles() {
  const { x, z, h } = TIN;
  const y = F + h + 3;
  const all: Array<{ x: number; y: number; z: number; m: number }> = [];
  const ring = (n: number, r: number, up: number, turn: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + turn;
      all.push({
        x: Math.round(x + Math.cos(a) * r),
        y: y + up,
        z: Math.round(z + Math.sin(a) * r),
        m: [RED, OCHRE, WHITE][all.length % 3],
      });
    }
  };
  ring(8, 11, 0, 0);
  ring(1, 0, 0, 0);
  ring(5, 7, 6, 0.4);
  ring(1, 0, 11, 0);
  return all;
}

/** The big sheet on the floor. Everything on it is as in the real rover. */
function plan(set: Set, box: Fill, paint: Paint, post: Post) {
  const y = F - 1;
  const { x0, x1, z0, z1 } = PLAN;
  box(x0, y, z0, x1, y, z1, WHITE);
  const line = (points: number[][], m: number) => {
    for (let i = 1; i < points.length; i++) {
      const [[a, b], [c, d]] = [points[i - 1], points[i]];
      box(
        Math.min(a, c),
        y,
        Math.min(b, d),
        Math.max(a, c) + 1,
        y,
        Math.max(b, d) + 1,
        m,
      );
    }
  };
  /** Over other wires it goes like a bridge. */
  const over = (from: number[], to: number[], m: number) => {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const n = Math.round(long * 2);
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const [x, z] = [0, 1].map((k) =>
        Math.round(from[k] + (to[k] - from[k]) * u),
      );
      const up = Math.round(5 * Math.sqrt(1 - (2 * u - 1) ** 2));
      box(x, F, z, x, F, z, up ? AIR : m);
      box(x, F + up, z, x, F + up, z, m);
      // As steep as it is at both ends, it needs a post there.
      if (u < 0.12 || u > 0.88) box(x, F, z, x, F + up, z, m);
    }
  };
  const right = CHIP.x1 + 4;
  // Minus: from the battery to the chip, and to the little computer.
  line(
    [
      [312, 60],
      [306, 60],
      [306, 134],
      [404, 134],
      [404, pinZ(1)],
      [right, pinZ(1)],
    ],
    BLACK,
  );
  for (const i of [2, 5, 6])
    line(
      [
        [404, pinZ(i)],
        [right, pinZ(i)],
      ],
      BLACK,
    );
  line(
    [
      [BATTERY.x, 132],
      [BATTERY.x, 134],
    ],
    BLACK,
  );
  // Plus: through the diode, and to both halves of the chip.
  line(
    [
      [BATTERY.x, 104],
      [BATTERY.x, 98],
      [CHIP.x0 - 4, 98],
    ],
    RED,
  );
  over([352, 99], [352, 83], RED);
  line(
    [
      [352, pinZ(3)],
      [CHIP.x0 - 4, pinZ(3)],
    ],
    RED,
  );
  line(
    [
      [360, 98],
      [360, 108],
    ],
    RED,
  );
  line(
    [
      [360, 120],
      [360, 134],
    ],
    BLACK,
  );
  // What the little computer lives on, 3.3 volts.
  line(
    [
      [336, 62],
      [336, pinZ(0)],
      [CHIP.x0 - 4, pinZ(0)],
    ],
    OCHRE,
  );
  over([336, 66], [326, 66], OCHRE);
  line(
    [
      [326, 66],
      [326, pinZ(4)],
      [CHIP.x0 - 4, pinZ(4)],
    ],
    OCHRE,
  );
  for (const w of WIRES)
    line(
      [
        [w.from, 62],
        [w.from, pinZ(w.pin)],
        [CHIP.x0 - 4, pinZ(w.pin)],
      ],
      BLUE,
    );
  // And on to the motors.
  MOTORS.forEach((m, i) => {
    const [a, b] = [pinZ(OUTS[i * 2].pin), pinZ(OUTS[i * 2 + 1].pin)];
    for (const z of [a, b]) {
      line(
        [
          [right, z],
          [400, z],
        ],
        COPPER,
      );
      if (z > pinZ(0)) {
        box(400, y, z, 409, y, z + 1, WHITE);
        box(
          404,
          y,
          z,
          405,
          y,
          z + 1,
          z === pinZ(3) || z === pinZ(4) || z === pinZ(7) ? BLACK : WHITE,
        );
        over([400, z], [410, z], COPPER);
      } else
        line(
          [
            [400, z],
            [410, z],
          ],
          COPPER,
        );
      line(
        [
          [410, z],
          [m.x - 12, z],
        ],
        COPPER,
      );
    }
    box(m.x - 12, F, m.z - 6, m.x + 6, F + 9, m.z + 6, SHEET);
    box(m.x + 7, F + 3, m.z - 1, m.x + 9, F + 6, m.z + 1, BLACK);
    post(
      m.x - 13,
      m.z,
      F,
      1,
      () => 0.5,
      () => BLACK,
    );
  });
  // The chip, and its legs.
  box(CHIP.x0, F, CHIP.z0, CHIP.x1, F + 4, CHIP.z1, BLACK);
  set(CHIP.x0 + 3, F + 4, CHIP.z0 + 3, WHITE);
  for (let i = 0; i < 8; i++) {
    box(CHIP.x0 - 3, F, pinZ(i), CHIP.x0 - 1, F + 1, pinZ(i) + 1, SHEET);
    box(CHIP.x1 + 1, F, pinZ(i), CHIP.x1 + 3, F + 1, pinZ(i) + 1, SHEET);
  }
  // Two batteries side by side.
  for (const [k, x] of [BATTERY.x - 4, BATTERY.x + 5].entries())
    for (let z = 104; z <= 130; z++)
      for (let a = -4; a <= 4; a++)
        for (let b = 0; b <= 8; b++) {
          const far = Math.hypot(a, b - 4);
          const top = k ? z > 128 : z < 106;
          if (far > (top ? 1.6 : 4.2)) continue;
          const u = k ? 130 - z : z - 104;
          set(x + a, F + b, z, top ? SHEET : u < 10 ? OCHRE : BLACK);
        }
  // The diode with its ring, and the bucket next to the chip.
  box(334, F, 96, 341, F + 4, 101, BLACK);
  box(339, F, 96, 340, F + 4, 101, WHITE);
  post(
    360,
    114,
    F,
    13,
    () => 5,
    (_, far) => (far < 1 ? BLUE : SHEET),
  );
  box(359, F, 109, 361, F + 12, 109, WHITE);
  // The little computer: 38 pins, a tin lid, and an aerial like a river.
  box(308, F, 40, 342, F + 1, 60, BLACK);
  for (let i = 0; i < 17; i++)
    for (const z of [39, 61])
      box(309 + i * 2, F, z, 309 + i * 2, F + 2, z, OCHRE);
  box(312, F + 2, 45, 325, F + 3, 56, SHEET);
  for (let i = 0; i < 6; i++) {
    box(328 + i * 2, F + 2, 45, 328 + i * 2, F + 2, 53, OCHRE);
    set(329 + i * 2, F + 2, i % 2 ? 45 : 53, OCHRE);
  }
  // Large enough to be read from the air.
  const word = [
    "111..111.1...1.1111.111.",
    "1..1.1.1.1...1.1....1..1",
    "111..1.1.1...1.111..111.",
    "1.1..1.1..1.1..1....1.1.",
    "1..1.111...1...1111.1..1",
  ];
  paint(word, { "1": BLACK }, (a, b, m) =>
    box(408 + a * 2, y, 42 + b * 2, 409 + a * 2, y, 43 + b * 2, m),
  );
  for (const [x, z] of [
    [x0, z0],
    [x1, z0],
    [x0, z1],
    [x1, z1],
  ])
    box(x - 2, F, z - 2, x + 2, F + 3, z + 2, RED);
}

// ── Where to go, what to read, what to do ───────────────────────────────────

export const FLEET: Array<[Kind, number, number, number]> = [
  ["rover", ROVER.x, ROVER.z, 0],
  ["car", 244, 130, 0],
  ["drone", 258, 112, 0],
  ["wheel", 46, 40, 1.2],
  ["dozer", 40, 92, 1.4],
  ["borer", 40, 134, 1.5],
  ["lifter", 46, 182, 1.4],
];
export const PLATFORM = { x: 243, z: 86 };

export const STOPS_HERE: Stop[] = [
  { id: "slipper", name: "Slipper", icon: "🩴", x: 247, z: 98, yaw: 0.25 },
  { id: "wires", name: "Plan", icon: "🔌", x: 334, z: 146, yaw: 2.9 },
  { id: "meadow", name: "Carpet", icon: "⛳", x: 206, z: 286, yaw: 1.1 },
  { id: "jacket", name: "Jacket", icon: "🧥", x: 300, z: 214, yaw: 1.4 },
  { id: "desk", name: "Desk", icon: "🖥️", x: 392, z: 398, yaw: 0 },
  { id: "bed", name: "Bed", icon: "🛏️", x: 74, z: 300, yaw: 1.5 },
  { id: "shelf", name: "Shelf", icon: "🦖", x: 486, z: 70, yaw: 1.5 },
  { id: "rug", name: "Rug", icon: "🏓", x: 145, z: 34, yaw: 0 },
];

const on = (x: number, z: number, y = F) => ({ x: x + 0.5, y, z: z + 0.5 });
export const SIGNS_HERE: Sign[] = [
  {
    ...on(254, 101),
    title: "One block is one centimetre",
    de: "Ein Block ist ein Zentimeter. Du bist so klein wie ein Fingernagel.",
    en: "One block is one centimetre. You are as small as a fingernail.",
    more: "This is a room in Nuremberg, built from a few photos. The carpet is a meadow, the jacket is a mountain, and the S-Bahn ends in a slipper. Everything is about as large as it really is. Only the desk is a little lower, because the sky ends at 96 centimetres.",
  },
  {
    ...on(332, 114),
    title: "Where the current comes from",
    de: "Die Batterie ist voll. Der Strom will los!",
    en: "The battery is full. The current wants to go!",
    more: "Red is plus, black is minus. The driver chip takes 2 to 8.6 volts for the motors. All the minus wires have to meet: the battery, the chip and the little computer. If one of them doesn't, nobody understands the signals.",
  },
  {
    ...on(338, 104),
    title: "A door that opens one way",
    de: "Diese Tür geht nur in eine Richtung auf.",
    en: "This door only opens in one direction.",
    more: "It is called a Schottky diode. If somebody puts the battery in the wrong way round, nothing flows, and nothing starts to smoke. The data sheet of the chip draws one here for exactly that reason.",
  },
  {
    ...on(368, 114),
    title: "A bucket for the jerks",
    de: "Der Motor will plötzlich viel Strom. Hier ist Vorrat.",
    en: "The motor suddenly wants a lot of current. Here is a reserve.",
    more: "When a motor starts, the voltage falls for a moment. Then the little computer starts all over again, and nobody knows why. A capacitor of 100 to 470 µF next to VDD helps out, and a small one of 4.7 µF belongs to VCC. If they are missing, put them back first.",
  },
  {
    ...on(380, 106),
    title: "The one with the muscles",
    de: "Der kleine Computer denkt. Dieser Chip hat die Kraft.",
    en: "The little computer thinks. This chip has the muscles.",
    more: "MX1616H: two bridges in one chip, one for each motor. Every bridge listens to two wires, A and B. Only A is on: forwards. Only B: backwards. None: it rolls out. Both: it brakes. Chips like this usually work that way, and the data sheet has the last word. Drive the rover, and the four blue wires here glow with what it does.",
  },
  {
    ...on(346, 50),
    title: "The little computer",
    de: "Hier wohnt das Programm.",
    en: "This is where the program lives.",
    more: "It has 38 pins, and four of them are enough to drive. They are much too weak for a motor, so they only say A or B. They do that very quickly, on and off, and the longer they are on, the faster the wheels turn.",
  },
  {
    ...on(440, 106),
    title: "Two motors, four wheels",
    de: "Links schnell, rechts langsam: Er fährt nach rechts.",
    en: "Left fast, right slow: it turns right.",
    more: "The rover has no steering wheel. Both wheels on one side belong to one motor. One side forwards and the other backwards, and it spins on the spot. Tanks and excavators do the same.",
  },
  {
    ...on(322, 190, F + 2),
    title: "Next stop: sleeve",
    de: "Der Zug fährt durch den Ärmel.",
    en: "The train goes through the sleeve.",
    more: "Behind it there is a hole in the wall, and behind the hole is Nuremberg. It is a toy train, so here you may sit on its roof. With a real one you never do that: there are 15,000 volts above it.",
  },
  {
    ...on(490, 62),
    title: "Somebody is watching you",
    de: "Wer hat ihm diese Augen gegeben?",
    en: "Who gave him these eyes?",
    more: "On the second board, next to the alarm clock, lives a triceratops. Take the drone and look at him from close up.",
  },
  {
    ...on(232, 427, F + 2),
    title: "Up to the desk",
    de: "Das Lineal ist eine Straße.",
    en: "The ruler is a road.",
    more: "There is a line every five centimetres, so every five blocks. Up there stand three screens, two cups of tea and a lamp.",
  },
];

/** Names over the plan. Those of the pins only when you stand next to them. */
export const TAGS_HERE: Tag[] = [
  ...PINS.left.map((text, i) => ({
    ...{ text: `${i + 1} ${text}`, x: CHIP.x0 - 2, y: F, z: pinZ(i) + 1 },
    far: 44,
  })),
  ...PINS.right.map((text, i) => ({
    ...{ text: `${16 - i} ${text}`, x: CHIP.x1 + 3, y: F, z: pinZ(i) + 1 },
    far: 44,
  })),
  ...(
    [
      ["Battery", BATTERY.x + 1, F + 8, 116],
      ["Diode", 338, F + 4, 99],
      ["Capacitor", 360, F + 12, 114],
      ["MX1616H", 380, F + 4, 84],
      ["Left motor", 440, F + 9, 76],
      ["Right motor", 440, F + 9, 92],
      ["The little computer", 326, F + 3, 50],
    ] as const
  ).map(([text, x, y, z]) => ({ text, x, y, z, far: 190 })),
];

export const AREAS_HERE = [
  { name: "Slipper Central", x: 240, z: 82, r: 18 },
  { name: "The plan of the rover", x: 383, z: 87, r: 85, d: 55 },
  { name: "The desk", x: 388, z: 425, r: 89, d: 34 },
  { name: "Mount Jacket", x: 398, z: 244, r: 62 },
  { name: "The blue shelf", x: 508, z: 74, r: 32 },
  { name: "The bed", x: 48, z: 336, r: 46, d: 122 },
  { name: "The rug", x: 145, z: 96, r: 50, d: 57 },
  { name: "The carpet", x: 285, z: 295, r: 185, d: 135 },
];

export const WAYS_HERE = [
  {
    label: "Climb the blanket",
    from: [97, F, 300] as [number, number, number],
    to: [86, BED.y, 300] as [number, number, number],
  },
  {
    label: "Slide down",
    from: [88, BED.y, 306] as [number, number, number],
    to: [128, F + 2, 306] as [number, number, number],
    curve: true,
  },
];

export const VOICES_HERE: Voices = {
  any: [
    [
      "Der Motor braucht mehr Strom als der Chip.",
      "The motor needs more current than the chip.",
    ],
    ["Vorsicht, der Rover kommt!", "Careful, the rover is coming!"],
    ["Bitte zieh die Schuhe aus!", "Please take off your shoes!"],
    ["Hast du die grüne Perle gesehen?", "Have you seen the green bead?"],
    [
      "Heute Nacht war das Licht lange an.",
      "The light was on for a long time last night.",
    ],
    ["Zuerst das Minus, dann das Plus.", "First the minus, then the plus."],
    ["Ich wohne unter dem Regal.", "I live below the shelf."],
  ],
  ouch: [
    ["He, ich bin auch nur so klein!", "Hey, I'm only this small, too!"],
    ["Pass auf, der Lötkolben ist heiß!", "Mind the soldering iron, it's hot!"],
  ],
  near: [
    {
      x: 240,
      z: 88,
      r: 26,
      lines: [
        [
          "Endstation! Alle aussteigen, bitte.",
          "Last stop! Everybody off, please.",
        ],
        ["Der Zug wohnt in dem Schuh.", "The train lives in the shoe."],
      ],
    },
    {
      x: 383,
      z: 87,
      r: 95,
      lines: [
        ["Rot ist Plus, Schwarz ist Minus.", "Red is plus, black is minus."],
        [
          "Ohne Kondensator startet er immer neu.",
          "Without the capacitor it keeps starting over.",
        ],
        ["Vier Drähte reichen zum Fahren.", "Four wires are enough to drive."],
      ],
    },
  ],
};

export const ROOM_LEVELS: Level[] = [
  {
    id: "rover",
    icon: "🤖",
    place: "Floorboards",
    title: "Get into the rover",
    de: "Steig in den Rover ein!",
    how: "The one with the four red wheels, a few steps ahead of you.",
    at: [ROVER.x, ROVER.z],
    start: "slipper",
    when: "rover",
    after:
      "Two motors and no steering wheel. Watch its four lamps while you turn.",
  },
  {
    id: "putt",
    icon: "⛳",
    place: "Carpet",
    title: "Push a golf ball into the bag",
    de: "Schieb einen Ball in die Tüte!",
    how: "Five of them lie in the meadow. The paper bag is open on one side.",
    at: [BAG.x - 4, BAG.z],
    start: "meadow",
    when: "putt",
    ride: "rover",
    after: "It rolls like a ball, because it is one.",
  },
  {
    id: "current",
    icon: "🔌",
    place: "Plan",
    title: "Go with the current",
    de: "Geh mit dem Strom!",
    how: "Along the red wire: battery, diode, chip. Then along the green one.",
    at: [BATTERY.x, 102],
    points: [
      [BATTERY.x + 10, 118],
      [338, 104],
      [362, 98],
      [380, 106],
      [418, 98],
      [440, 104],
    ],
    within: 6,
    start: "wires",
    after:
      "Through the door, past the bucket, through the chip, into the motor.",
  },
  {
    id: "sleeve",
    icon: "🚆",
    place: "Slipper",
    title: "Ride through the sleeve",
    de: "Fahr mit dem Zug durch den Ärmel!",
    how: "It waits in the slipper. Stand beside it and press Get on the toy train.",
    at: [LINE.x + 4, 92],
    start: "slipper",
    when: "sleeve",
    after: "In the dark for a moment, and then there is Nuremberg.",
  },
  {
    id: "dino",
    icon: "🦖",
    place: "Shelf",
    title: "Say hello to the triceratops",
    de: "Sag dem Triceratops Hallo!",
    how: "He lives on the second board of the blue shelf. Fly up to his face.",
    at: [DINO.x - 6, DINO.z],
    start: "shelf",
    when: "dino",
    ride: "drone",
    after: "He has seen everything in here, and says nothing.",
  },
  {
    id: "leap",
    icon: "🏓",
    place: "Rug",
    title: "Jump over the bats",
    de: "Spring über die Schläger!",
    how: "They lean on the rug like a ramp. Full speed, straight on, and off.",
    at: [BATS.x, BATS.z1],
    start: "rug",
    when: "leap",
    ride: "rover",
    side: true,
    after: "All four wheels were in the air.",
  },
  {
    id: "bead",
    icon: "💚",
    place: "Carpet",
    title: "Find the green bead",
    de: "Finde die grüne Perle!",
    how: "Somebody lost it in the carpet, and it is no larger than you. The light only marks the middle.",
    at: [290, 300],
    start: "meadow",
    when: "bead",
    side: true,
    after: "It was there all the time.",
  },
];

/** Is it in the bag? */
export const bagged = ({ x, z }: { x: number; z: number }) =>
  x > BAG.x + 5 && x < BAG.x + BAG.w && Math.abs(z - BAG.z) < BAG.d / 2;
