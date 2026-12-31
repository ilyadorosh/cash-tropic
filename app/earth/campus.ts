import { PIECES } from "./pieces";
import {
  AIR,
  BLUE,
  CONCRETE,
  COPPER,
  CREAM,
  GLASS,
  LAMP,
  LEAF,
  NX,
  NZ,
  OCHRE,
  piece,
  ROAD,
  ROSE,
  SAGE,
  SOIL,
  STEEL,
  STONE,
  TIMBER,
  WINDOW,
  WOOD,
} from "../engine/matter";
import { builder, tree } from "./town";

/**
 * A museum outside the west gate, and a road south to a campus with something
 * from Garching, Erlangen and Nuremberg. Small models, from love, not from
 * plans.
 */
export const MUSEUM = { x: 327, z: 197, y: 46, w: 28, d: 35 };
export const CAMPUS = { x0: 112, z0: 332, x1: 350, z1: 456, y: 50 };
/** The slope on which a learned rule grows. */
export const BED = { x: 198, z: 394, n: 56, slope: 2 };
export const bedAt = (row: number) =>
  CAMPUS.y + 1 + Math.floor(row / BED.slope);
/** The road from the lane down to the campus. */
const WAY = { x: 321, w: 4 };
const STREET = { z: 386, w: 5 };

const step = (from: number, to: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const line = (from: number, to: number, v: number) =>
  Math.max(0, Math.min(1, (v - from) / (to - from)));
/** How far outside of a rectangle. */
const off = (
  x: number,
  z: number,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));

const away = (x: number, z: number) => ({
  hall: off(
    x,
    z,
    MUSEUM.x - 2,
    MUSEUM.z - 3,
    MUSEUM.x + MUSEUM.w + 1,
    MUSEUM.z + MUSEUM.d + 1,
  ),
  way: off(x, z, WAY.x - 1, 190, WAY.x + WAY.w, CAMPUS.z0),
  campus: off(x, z, CAMPUS.x0, CAMPUS.z0, CAMPUS.x1, CAMPUS.z1),
});
/** Nothing grows wild here. */
export function reserved(x: number, z: number) {
  const { hall, way, campus } = away(x, z);
  return hall < 5 || way < 4 || campus < 3;
}
/** Levels the ground for what is going to stand on it. */
export function level(x: number, z: number, h: number) {
  const { hall, way, campus } = away(x, z);
  const road = 43 + 6 * line(205, 262, z) + line(262, 325, z);
  h += (road - h) * step(7, 0, way);
  h += (MUSEUM.y - h) * step(8, 0, hall);
  return h + (CAMPUS.y - h) * step(11, 0, campus);
}

// ── What is in the museum ───────────────────────────────────────────────────

/** Behaim's globe: Europe, Africa and Asia, and then only sea. */
const globe = piece(9, 11, 9, (x, y, z) => {
  const [a, b, c] = [x - 4, y - 6, z - 4];
  const r = Math.hypot(a, b, c);
  if (r <= 3.7) {
    const land =
      Math.sin(a * 1.1 + 0.6) + Math.cos(c * 0.9 + b * 0.8) > 0.55 && a > -1;
    return land ? (b > 1 ? SAGE : OCHRE) : BLUE;
  }
  if (b === 0 && r < 4.6) return TIMBER;
  return y < 3 && Math.max(Math.abs(a), Math.abs(c)) === (y ? 2 : 3) - y
    ? TIMBER
    : AIR;
});
/** A table with lines, and tokens laid out on it. */
const tokens = piece(8, 8, 7, (x, y, z) => {
  if (y === 1) return TIMBER;
  if (y === 0) return x % 7 === 0 && z % 6 === 0 ? TIMBER : AIR;
  for (const [a, b, h] of [
    [1.5, 1.5, 6],
    [5, 2, 3],
    [2, 5, 4],
  ])
    if (Math.hypot(x - a, z - b) < 1.3 && y < 2 + h) return OCHRE;
  return y === 2 && z === 5 && x > 4 ? COPPER : AIR;
});
/** A round clock that looks at you. */
const watch = piece(4, 11, 9, (x, y, z) => {
  const r = Math.hypot(y - 5, z - 4);
  if (y === 10) return z === 4 && x === 1 ? OCHRE : AIR;
  if (x === 3) {
    // Ten past ten, as in every shop window.
    const hand =
      (z === 4 && y === 5) ||
      (y - 5 === Math.abs(z - 4) && y < 8) ||
      (z === 7 && y === 7);
    return hand ? WOOD : AIR;
  }
  if (r > 4.5) return AIR;
  return r > 3.4 || x === 0 ? OCHRE : x === 2 ? CREAM : OCHRE;
});
/** The Adler, with one wagon. The chimney is almost as long as the boiler. */
export const train = piece(5, 9, 13, (x, y, z) => {
  const side = Math.abs(x - 2);
  const wheel = (at: number, r: number) =>
    side === 2 && Math.hypot(y - r, z - at) <= r + 0.3;
  if (wheel(2, 1) || wheel(5, 1.6) || wheel(9, 1) || wheel(12, 1)) return STEEL;
  if (z < 7) {
    if (z === 1 && side === 0 && y > 4) return y === 8 ? OCHRE : WOOD;
    if (y === 2 && side < 2) return STEEL;
    return z < 6 && Math.hypot(side, y - 3.7) < 1.8 ? COPPER : AIR;
  }
  if (z === 7) return y === 2 && !side ? STEEL : AIR;
  if (y === 2) return OCHRE;
  if (y === 6) return OCHRE;
  if (y > 2 && y < 6)
    return y < 4 && side === 2
      ? OCHRE
      : side === 2 && z % 2 === 0
        ? OCHRE
        : AIR;
  return AIR;
});
/** Dürer's rhinoceros, in plates, with the second horn it never had. */
const rhino = piece(7, 10, 13, (x, y, z) => {
  const side = Math.abs(x - 3);
  const leg = (z === 4 || z === 5 || z === 10 || z === 11) && y < 4;
  if (leg) return side === 2 ? STONE : AIR;
  const body = Math.hypot(side / 3.1, (y - 5) / 2.9, (z - 7.6) / 4.6);
  if (body <= 1) return z === 5 || z === 9 || y === 4 ? STONE : CONCRETE;
  const head = Math.hypot(side / 1.7, (y - 5) / 1.8, (z - 2.4) / 2.2);
  if (head <= 1) return CONCRETE;
  if (!side && z === 0 && y > 5 && y < 9) return CREAM;
  if (!side && z === 1 && y === 6) return CREAM;
  if (side === 1 && z === 3 && y === 7) return STONE;
  return !side && z === 5 && y === 8 ? CREAM : AIR;
});
/** A broken wall, and next to it the same wall, whole. */
const before = piece(4, 8, 8, (x, y, z) => {
  if (x === 0 && y === 0 && z === 1) return LAMP;
  if (x !== 2) return AIR;
  if (z < 4) return y < [3, 1, 4, 2][z] ? STONE : AIR;
  if (y === 7) return AIR;
  return y % 3 === 1 && z % 2 ? CREAM + WINDOW : y < 1 ? STONE : CREAM;
});
/** An open book, as large as a bed. */
const book = piece(8, 4, 5, (x, y, z) => {
  const up = Math.abs(x - 3.5) > 2 ? 3 : 2;
  if (y === up) return x > 0 && x < 7 && z % 2 && z < 4 ? WOOD : CREAM;
  return y < up && x > 1 && x < 6 && z > 0 && z < 4 ? TIMBER : AIR;
});

/** Halls left and right, and above the middle the sky. */
const museum = piece(MUSEUM.w, 12, MUSEUM.d, (x, y, z) => {
  const { w, d } = MUSEUM;
  const middle = x > 9 && x < 18;
  if (y === 0) return middle || z < 3 ? ROAD : CREAM;
  const wall = z > 2 && (x === 0 || x === w - 1 || z === 3 || z === d - 1);
  if (y < 10) {
    if (z === 0) return [1, 6, 10, 17, 21, 26].includes(x) ? STONE : AIR;
    if (!wall) return AIR;
    if (z === 3 && x > 10 && x < 17 && y < 7) return AIR;
    const slot = (x % (w - 1) ? x % 4 === 1 : z % 4 === 1) && y > 2 && y < 8;
    return slot && !(z === 3 && middle) ? GLASS : STONE;
  }
  if (wall || z < 4) return y === 10 || (z < 4 && middle) ? STONE : AIR;
  if (y > 10) return AIR;
  if (z % 6 === 4) return STONE;
  return middle ? AIR : GLASS;
});

// ── What is on the campus ───────────────────────────────────────────────────

/** Rows of windows, a flat roof, and floors inside. */
const block = (w: number, h: number, d: number, wall: number, glass: number) =>
  piece(w, h, d, (x, y, z) => {
    const edge = x === 0 || z === 0 || x === w - 1 || z === d - 1;
    if (y === h - 1) return CONCRETE;
    if (!edge) return y % 2 === 0 ? CONCRETE : AIR;
    const corner = x % (w - 1) === 0 && z % (d - 1) === 0;
    return y % 2 && !corner ? glass : wall;
  });

export const HALL = { x: 124, z: 358, w: 61, h: 13, d: 14 };
export const TOWER = { x: 226, z: 350, n: 14, h: 31 };
/** Down from the platform, as steep as the formula says: h · x² / d². */
export const SLIDE = { long: 17, high: 7 };
export interface Ride {
  /** What the button says. */
  label: string;
  from: [number, number, number];
  to: [number, number, number];
  /** Down a parabola, or straight up in a lift. */
  curve?: boolean;
}
const slide = (top: number, way: number, z: number): Ride[] => {
  const y = CAMPUS.y;
  const up: [number, number, number] = [top, y + SLIDE.high + 1, z];
  const down: [number, number, number] = [top + way * SLIDE.long, y, z];
  return [
    { label: "Slide", from: up, to: down, curve: true },
    { label: "Go up", from: down, to: up },
  ];
};
const LIFT = {
  low: [TOWER.x + 7, CAMPUS.y, TOWER.z + TOWER.n + 1.5],
  high: [TOWER.x + 7, CAMPUS.y + TOWER.h, TOWER.z + TOWER.n - 3],
} as const;
export const RIDES: Ride[] = [
  ...slide(130.5, 1, 362),
  ...slide(178.5, -1, 368),
  { label: "Lift up", from: [...LIFT.low], to: [...LIFT.high] },
  { label: "Lift down", from: [...LIFT.high], to: [...LIFT.low] },
];

export function campus(cells: Uint8Array, high: Uint8Array) {
  const { ground, set, put } = builder(cells, high);
  const { y } = CAMPUS;
  const road = (x0: number, z0: number, w: number, d: number, m = ROAD) => {
    for (let z = z0; z < z0 + d; z++)
      for (let x = x0; x < x0 + w; x++) set(x, ground(x, z) - 1, z, m);
  };
  /** Puts something down without touching what is around it. */
  const lay = (p: typeof globe, x: number, y: number, z: number) => {
    for (let k = 0; k < p.d; k++)
      for (let j = 0; j < p.h; j++)
        for (let i = 0; i < p.w; i++) {
          const m = p.cells[i + p.w * (j + p.h * k)];
          if (m) set(x + i, y + j, z + k, m);
        }
  };

  // The museum, with its floor level with the ground.
  const { x: mx, z: mz, y: my } = MUSEUM;
  road(mx + 8, mz - 7, 12, 7);
  put(museum, mx, my - 1, mz);
  lay(globe, mx + 18, my, mz + 5);
  lay(train, mx + 20, my, mz + 14);
  lay(before, mx + 20, my, mz + 26);
  lay(tokens, mx + 1, my, mz + 6);
  lay(rhino, mx + 2, my, mz + 14);
  lay(watch, mx + 4, my, mz + 27);
  lay(book, mx + 10, my, mz + 28);
  // One plinth is empty. It waits for something of yours.
  for (let z = 16; z < 19; z++)
    for (let x = 12; x < 16; x++) set(mx + x, my, mz + z, STONE);

  road(WAY.x, 190, WAY.w, STREET.z - 190);
  road(118, STREET.z, 228, STREET.w);

  // Garching: one long hall under glass, with offices like the teeth of a comb.
  const { x: hx, z: hz } = HALL;
  put(
    piece(HALL.w, HALL.h, HALL.d, (x, j, z) => {
      if (j === 0) return ROAD;
      const edge = x === 0 || z === 0 || x === HALL.w - 1 || z === HALL.d - 1;
      if (j === HALL.h - 1) return edge || x % 6 === 0 ? CONCRETE : GLASS;
      if (!edge) return AIR;
      if (z && Math.abs(x - 30) < 3 && j < 5) return AIR;
      return x % 6 === 0 || j < 2 ? CONCRETE : GLASS;
    }),
    hx,
    y - 1,
    hz,
  );
  const comb = block(9, 9, 15, CONCRETE, GLASS);
  for (const i of [0, 17, 34, 51]) put(comb, hx + i, y, hz - 15);
  const teeth = block(9, 9, 10, CONCRETE, GLASS);
  for (const i of [0, 14, 38, 51]) put(teeth, hx + i, y, hz + HALL.d);
  road(hx + 28, hz + HALL.d, 5, STREET.z - hz - HALL.d);
  for (const { from, to, curve } of RIDES) {
    if (!curve) continue;
    const way = Math.sign(to[0] - from[0]);
    const z = Math.floor(from[2]);
    for (let i = 0; i < SLIDE.long; i++) {
      const h = SLIDE.high * (1 - i / SLIDE.long) ** 2;
      const x = Math.floor(from[0]) + way * (i + 1);
      for (let k = -1; k < 1; k++)
        for (let j = Math.floor(h); j >= Math.max(0, Math.floor(h) - 1); j--)
          if (h >= 0.5) set(x, y + j, z + k, STEEL);
    }
    // The platform on its four legs.
    for (let a = -3; a <= 0; a++)
      for (let k = -2; k < 2; k++) {
        const x = Math.floor(from[0]) + way * a;
        set(x, y + SLIDE.high, z + k, CONCRETE);
        if ((a === -3 || !a) && (k === -2 || k === 1))
          for (let j = 0; j < SLIDE.high; j++) set(x, y + j, z + k, CONCRETE);
      }
  }

  // The egg next door, which slept in after forty-three years.
  put(
    piece(19, 16, 19, (x, j, z) => {
      const r = Math.hypot((x - 9) / 9.2, j / 15.4, (z - 9) / 9.2);
      if (r > 1 || (z === 0 && j < 3)) return AIR;
      if (Math.hypot((x - 9) / 8, j / 14.2, (z - 9) / 8) < 1)
        return j ? AIR : CONCRETE;
      return Math.abs(x - 9) < 2 && z < 4 && j < 3 ? AIR : CONCRETE;
    }),
    141,
    y,
    402,
  );
  road(148, 391, 5, 12);

  // Erlangen: the blue tower on the red square, small music, and symmetry.
  road(212, 367, 42, STREET.z - 367, ROSE);
  road(TOWER.x + 4, TOWER.z + TOWER.n, 6, STREET.z - TOWER.z - TOWER.n);
  put(
    piece(TOWER.n, TOWER.h + 1, TOWER.n, (x, j, z) => {
      const n = TOWER.n - 1;
      const edge = x === 0 || z === 0 || x === n || z === n;
      // Open to the south: from up here you look at the creature.
      if (j === TOWER.h)
        return edge && (x + z) % 2 && (z < n || x === 0 || x === n)
          ? STEEL
          : AIR;
      if (!edge) return j % 3 === 0 ? CONCRETE : AIR;
      if (z === n && Math.abs(x - 6.5) < 2 && j < 3) return AIR;
      return j % 3 === 2 && (x % n === 0 || z % n === 0) && (x % 13) | (z % 13)
        ? GLASS
        : BLUE;
    }),
    TOWER.x,
    y,
    TOWER.z,
  );
  for (let i = 0; i < 27; i++) {
    const h = Math.round(
      1 + 6 * Math.abs(Math.sin(i * 0.9) * Math.sin(i * 0.23 + 0.4)),
    );
    for (let j = 0; j < h; j++)
      set(258 + i, y + j, 380, j === h - 1 ? LAMP : j % 2 ? COPPER : BLUE);
  }
  // The left half is a mirror of the right half, and that is the theorem.
  put(
    piece(21, 17, 3, (x, j, z) => {
      const a = Math.abs(x - 10);
      if (j === 0) return STONE;
      if (z !== 1) return AIR;
      if (!a) return CREAM;
      const wing = Math.hypot((a - 5) / 5, (j - 11) / 5);
      const low = Math.hypot((a - 4) / 4, (j - 4.5) / 3.6);
      return Math.abs(wing - 0.85) < 0.18 || Math.abs(low - 0.85) < 0.2
        ? CREAM
        : AIR;
    }),
    260,
    y,
    356,
  );

  // Nuremberg: a wooden cube with plants climbing up, and a frame next to it.
  put(
    piece(22, 13, 22, (x, j, z) => {
      const out = x === 0 || z === 0 || x === 21 || z === 21;
      if (out) {
        const side = x === 0 || x === 21 ? z : x;
        const at = side % 4 === 2 && side > 1 && side < 20;
        return at && j < 6 + ((side * 7) % 6) ? LEAF : AIR;
      }
      const edge = x === 1 || z === 1 || x === 20 || z === 20;
      if (j === 12) return edge ? TIMBER : LEAF;
      if (!edge) return j % 2 === 0 ? TIMBER : AIR;
      if (z === 20 && Math.abs(x - 10.5) < 2 && j < 2) return AIR;
      return j % 2 ? TIMBER + WINDOW : TIMBER;
    }),
    291,
    y,
    354,
  );
  road(299, 375, 5, STREET.z - 375);
  const floor = PIECES[0].piece;
  put(floor, 330, y, 358);
  put(floor, 330, y + floor.h, 358);

  // The hill on which something learned to grow.
  for (let row = 0; row < BED.n; row++)
    for (let a = -1; a <= BED.n; a++) {
      const top = bedAt(row);
      const edge = a < 0 || a === BED.n;
      for (let j = y; j < top; j++)
        set(
          BED.x + a,
          j,
          BED.z + row,
          edge ? STONE : j < top - 1 ? SOIL : CREAM,
        );
      if (edge && row % 9 === 4) set(BED.x + a, top, BED.z + row, LAMP);
    }

  // Trees along the way, and a lawn that is still free.
  for (let x = 121; x < 346; x += 9)
    for (const z of [383, 393]) {
      if (z > 390 && x > BED.x - 6 && x < BED.x + BED.n + 6) continue;
      const wide = [-2, 2].some((a) =>
        [-2, 2].some(
          (b) =>
            cells[x + a + NX * (y + 96 * (z + b))] ||
            cells[x + a + NX * (y - 1 + 96 * (z + b))] === ROAD,
        ),
      );
      if (!wide && z + 3 < NZ) lay(tree(6), x - 2, y, z - 2);
    }
}
