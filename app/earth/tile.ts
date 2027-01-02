import {
  AIR,
  ASPHALT,
  at,
  BLACK,
  BRICK,
  CONCRETE,
  COPPER,
  CREAM,
  DIRT,
  type Earth,
  EDGE,
  GLASS,
  GRASS,
  isBuilt,
  LAMP,
  LANE,
  LEAF,
  NX,
  NY,
  NZ,
  OCHRE,
  PANES,
  PETAL,
  type Piece,
  PLOUGH,
  PURPLE,
  ROAD,
  ROCK,
  ROOF,
  ROSE,
  SAGE,
  SHEET,
  SOIL,
  SPROUT,
  STEEL,
  STONE,
  TIMBER,
  TOMATO,
  WATER,
  WHEAT,
  WHITE,
  WINDOW,
  WOOD,
} from "../engine/matter";
import { noise, shape as town } from "./land";
import type { Tag } from "./lands";
import { tree } from "./town";
import { dice, LOCAL, shape as works } from "./works";
import {
  BED,
  CANAL,
  CANALS,
  corner,
  type District,
  DISTRICTS,
  ease,
  FLAT,
  height,
  homeAt,
  HOMES,
  LEVEL,
  type Line,
  LOCKS,
  lowlands,
  pines,
  roads,
  type Spot,
  SQUARES,
  type Style,
  VILLAGES,
  type Way,
  waters,
} from "./world";

/** A real quarter of a real city, as in public/maps. All of it in metres. */
export interface Plan {
  streets: Array<{
    n: string;
    t: "main" | "side" | "alley";
    w: number;
    pts: Spot[];
  }>;
  buildings: Array<{
    n?: string;
    x: number;
    z: number;
    w: number;
    d: number;
    rot: number;
    h: number;
    lm?: boolean;
  }>;
  pois?: Array<{ n: string; x: number; z: number }>;
}
export type Plans = Partial<Record<string, Plan>>;

/** What belongs to a tile, and isn't made of cells. */
export interface Extras {
  mills: Mill[];
  /** The streets that begin here, in cells from the corner of the world. */
  streets: Way[];
  /** Names that hang over what is worth a look. */
  tags: Tag[];
}
/** A mill: what turns on it is drawn by whoever looks at it. */
export interface Mill {
  kind: "mill" | "turbine";
  /** The middle of its wheel, in cells from the corner of the world. */
  x: number;
  y: number;
  z: number;
  /** Which way it looks. */
  yaw: number;
}

const touches = (c: number, r: number, d: District) => {
  const [x, z] = corner(c, r);
  const [w, n, e, s] = d.reach;
  return (
    d.at[0] + w < x + NX &&
    d.at[0] + e > x &&
    d.at[1] + n < z + NZ &&
    d.at[1] + s > z
  );
};
/** The cities of which there is a part in this tile. */
export const districtsAt = (c: number, r: number) =>
  homeAt(c, r) ? [] : DISTRICTS.filter((d) => touches(c, r, d));

const hash = (x: number, z: number, n: number) =>
  dice(x + 0.5, z * 1.7 + 0.31, n + 11);

const ON = 1;
const SIDE = 2;
const WET = 4;
const HOUSE = 8;
const NEAR = 16;
/** Gardens and yards: part of a city, and still free. */
const CITY = 32;

/** One tile on the drawing board. */
function board(e: Earth, c: number, r: number) {
  const { cells } = e;
  const [ox, oz] = corner(c, r);
  /** The first free cell over the ground, or over the ground under water. */
  const high = new Uint8Array(NX * NZ);
  /** What is there already. */
  const taken = new Uint8Array(NX * NZ);
  const set = (x: number, y: number, z: number, m: number) => {
    if (x >= 0 && z >= 0 && y > 0 && x < NX && z < NZ && y < NY)
      cells[at(x, y, z)] = m;
  };
  const free = (x0: number, z0: number, x1: number, z1: number, may = 0) => {
    if (x0 < 1 || z0 < 1 || x1 > NX - 2 || z1 > NZ - 2) return false;
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) if (taken[x + NX * z] & ~may) return false;
    return true;
  };
  const mark = (x0: number, z0: number, x1: number, z1: number, m: number) => {
    for (let z = Math.max(0, z0); z <= Math.min(NZ - 1, z1); z++)
      for (let x = Math.max(0, x0); x <= Math.min(NX - 1, x1); x++)
        taken[x + NX * z] |= m;
  };
  const put = (p: Piece, x: number, y: number, z: number) => {
    for (let k = 0; k < p.d; k++)
      for (let j = 0; j < p.h; j++)
        for (let i = 0; i < p.w; i++) {
          const m = p.cells[i + p.w * (j + p.h * k)];
          if (m) set(x + i, y + j, z + k, m);
        }
  };
  /** Moves the ground up or down to h, and clears what stood on it. */
  const level = (x: number, z: number, h: number, top: number) => {
    const k = x + NX * z;
    const was = high[k];
    for (let y = h; y < Math.min(NY, Math.max(was, h) + 16); y++)
      cells[at(x, y, z)] = AIR;
    for (let y = Math.min(was, h) - 1; y < h - 1; y++)
      cells[at(x, y, z)] = SOIL;
    cells[at(x, h - 1, z)] = top;
    high[k] = h;
  };
  return { e, cells, c, r, ox, oz, high, taken, set, free, mark, put, level };
}
type Board = ReturnType<typeof board>;

/** The fields, just as they are painted where the land isn't unpacked. */
function crop(x: number, z: number) {
  const row = Math.floor(z / 46);
  const u = x / 74 + row * 0.37;
  const i = Math.floor(u);
  const h = dice(i, row, 4);
  return { i, row, h, a: (u - i) * 74, b: z - row * 46 };
}

const TULIPS = [
  [PETAL],
  [TOMATO],
  [PURPLE],
  [WHITE, PETAL],
  [TOMATO, TOMATO, WHITE],
  [PURPLE, PETAL],
];
const isField = (m: number) =>
  m === WHEAT || m === PLOUGH || m === WHITE || (m >= PETAL && m <= PURPLE);

function ground(b: Board) {
  const { cells, ox, oz, high, taken } = b;
  const wet = waters(ox - 1, oz - 1, ox + NX + 1, oz + NZ + 1);
  // One more on every side, to see what is next to the last one.
  const row1 = NX + 2;
  const lies = new Uint8Array(row1 * (NZ + 2));
  const shore = new Float32Array(lies.length);
  for (let z = -1; z <= NZ; z++)
    for (let x = -1; x <= NX; x++) {
      const [wx, wz] = [ox + x, oz + z];
      let h = height(wx, wz);
      const bank = wet(wx, wz);
      if (bank < 0) h = Math.max(BED, LEVEL - 0.6 + bank);
      else if (bank < 46) h = Math.min(h, FLAT + bank * 0.85);
      const q = x + 1 + row1 * (z + 1);
      lies[q] = Math.max(BED - 2, Math.min(NY - 8, Math.round(h)));
      shore[q] = bank;
    }
  for (let z = 0; z < NZ; z++)
    for (let x = 0; x < NX; x++) {
      const [wx, wz] = [ox + x, oz + z];
      const q = x + 1 + row1 * (z + 1);
      const h = lies[q];
      const bank = shore[q];
      const k = x + NX * z;
      high[k] = h;
      if (bank < 3.5) taken[k] |= WET;
      const south = lowlands(wx, wz);
      const wood = pines(wx, wz);
      const { i, row, h: what, a, b: d } = crop(wx, wz);
      // Around the cities it is greener than out in the country.
      let top = GRASS;
      if (bank < 1.5) {
        // Loose ground would slide into the river, where it goes down steeply.
        const low = Math.min(
          lies[q - 1],
          lies[q + 1],
          lies[q - row1],
          lies[q + row1],
        );
        top = low > h - 2 ? DIRT : SOIL;
      } else if (h > FLAT + 3 || wood > 0.5) top = GRASS;
      else if (what >= 0.34 && what < 0.58) top = WHEAT;
      else if (what >= 0.76 && what < 0.9) top = PLOUGH;
      if (south > 0.5 && top === WHEAT && hash(i, row, 9) > 0.3) {
        // Tulips, in long rows, and a path of grass between them.
        const kind = TULIPS[Math.floor(hash(i, row, 10) * TULIPS.length)];
        const line = Math.floor(d / 6);
        top = d % 6 < 1 || a < 1 ? GRASS : kind[line % kind.length];
      }
      const base = at(x, 0, z);
      for (let y = 0; y < h - 1; y++)
        cells[base + NX * y] = y < h - 9 ? ROCK : SOIL;
      cells[base + NX * (h - 1)] = top;
      for (let y = h; y < LEVEL; y++) cells[base + NX * y] = WATER;
    }
  // Canals, with a wall on both sides.
  for (const { x0, x1, z0, z1 } of CANALS)
    for (let z = Math.max(0, z0 - oz); z < Math.min(NZ, z1 - oz); z++)
      for (let x = x0 - 1 - ox; x <= x1 + 1 - ox; x++) {
        if (x < 0 || x >= NX) continue;
        const k = x + NX * z;
        const wall = x + ox < x0 || x + ox > x1;
        for (let y = BED - 3; y < Math.max(high[k], FLAT); y++)
          cells[at(x, y, z)] =
            wall || y === BED - 3 ? CONCRETE : y < CANAL ? WATER : AIR;
        high[k] = wall ? FLAT : BED - 2;
        taken[k] |= WET;
      }
  for (const { x0, x1, z, long } of LOCKS)
    for (let w = z - oz; w <= z + long - oz; w++)
      for (let x = x0 - 3 - ox; x <= x1 + 3 - ox; x++) {
        if (w < 0 || w >= NZ || x < 0 || x >= NX) continue;
        const inside = x + ox >= x0 && x + ox <= x1;
        const gate = w === z - oz || w === z + long - oz;
        taken[x + NX * w] |= WET;
        if (!inside) {
          cells[at(x, FLAT - 1, w)] = CONCRETE;
          continue;
        }
        if (gate) for (let y = BED - 2; y < FLAT; y++) b.set(x, y, w, STEEL);
        else b.set(x, CANAL, w, WATER);
      }
}

/** How high the ground is in a land that somebody made by hand. */
function measure(b: Board) {
  const { cells, high } = b;
  const own = new Set([
    ROCK,
    SOIL,
    GRASS,
    DIRT,
    ROAD,
    ASPHALT,
    LANE,
    WHEAT,
    PLOUGH,
  ]);
  for (let z = 0; z < NZ; z++)
    for (let x = 0; x < NX; x++) {
      let y = NY - 1;
      while (y > 0 && !own.has(cells[at(x, y, z)])) y--;
      high[x + NX * z] = y + 1;
    }
}

/** Which road is nearest to a cell, how far, how high, and how far along. */
interface Near {
  far: Float32Array;
  y: Float32Array;
  s: Float32Array;
  way: Int16Array;
  /** Asphalt of any road, and whether there are two of them. */
  on: Uint8Array;
}
const nobody = (): Near => ({
  far: new Float32Array(NX * NZ).fill(1e9),
  y: new Float32Array(NX * NZ),
  s: new Float32Array(NX * NZ),
  way: new Int16Array(NX * NZ).fill(-1),
  on: new Uint8Array(NX * NZ),
});
/** Draws one line of road into it, as wide as reach. */
function along(
  n: Near,
  b: Board,
  id: number,
  half: number,
  reach: number,
  x: ArrayLike<number>,
  z: ArrayLike<number>,
  y: ArrayLike<number> | null,
  s: ArrayLike<number> | null,
) {
  let run = 0;
  for (let i = 0; i + 1 < x.length; i++) {
    const [ax, az] = [x[i] - b.ox, z[i] - b.oz];
    const [dx, dz] = [x[i + 1] - x[i], z[i + 1] - z[i]];
    const long = Math.hypot(dx, dz);
    const from = s ? s[i] : run;
    run += long;
    const x0 = Math.max(0, Math.floor(Math.min(ax, ax + dx) - reach));
    const x1 = Math.min(NX - 1, Math.ceil(Math.max(ax, ax + dx) + reach));
    const z0 = Math.max(0, Math.floor(Math.min(az, az + dz) - reach));
    const z1 = Math.min(NZ - 1, Math.ceil(Math.max(az, az + dz) + reach));
    if (x0 > x1 || z0 > z1) continue;
    for (let c = z0; c <= z1; c++)
      for (let a = x0; a <= x1; a++) {
        const [px, pz] = [a + 0.5 - ax, c + 0.5 - az];
        const t = Math.max(
          0,
          Math.min(1, (px * dx + pz * dz) / (long * long || 1)),
        );
        const far = Math.hypot(px - dx * t, pz - dz * t);
        if (far > reach) continue;
        const k = a + NX * c;
        if (far <= half + 1) {
          if (far <= half) n.on[k] |= ON;
          if (n.way[k] >= 0 && n.way[k] !== id && n.far[k] < half + 1)
            n.on[k] |= SIDE;
        }
        if (far >= n.far[k]) continue;
        n.far[k] = far;
        n.way[k] = id;
        n.s[k] = from + long * t;
        if (y) n.y[k] = y[i] + (y[i + 1] - y[i]) * t;
      }
  }
}

/** The roads between the cities: over hills, through woods, across rivers. */
function ways(b: Board) {
  const { cells, high, taken, ox, oz } = b;
  const home = homeAt(b.c, b.r);
  const near = nobody();
  const all = roads();
  const m = 24;
  let any = false;
  all.forEach((l, i) => {
    const [x0, z0, x1, z1] = l.box;
    if (x0 - m > ox + NX || x1 + m < ox || z0 - m > oz + NZ || z1 + m < oz)
      return;
    any = true;
    along(near, b, i, l.way.half, l.way.half + 13, l.x, l.z, l.y, l.s);
  });
  if (!any) return near;
  for (let z = 0; z < NZ; z++)
    for (let x = 0; x < NX; x++) {
      const k = x + NX * z;
      if (near.way[k] < 0) continue;
      const { way, long } = all[near.way[k]];
      const d = near.far[k];
      const s = near.s[k];
      const { half, kind } = way;
      // At its ends a road doesn't dig into what is already there.
      const end = Math.min(s, long - s);
      const h = Math.round(near.y[k]);
      const walk = half + (kind === "bahn" ? 1 : 2);
      const was = high[k];
      const over = was < LEVEL;
      const on = near.on[k] & ON;
      if (on || d <= walk) {
        if (end < 0.5 && !on) continue;
        if (home && was > FLAT + 40) continue;
        let top = ROAD;
        if (on) {
          // Grass between the two directions of an Autobahn.
          const mid = kind === "bahn" && d < 1.1 && end > 12;
          top = mid && !(near.on[k] & SIDE) ? GRASS : ASPHALT;
        } else if (kind === "bahn") top = GRASS;
        if (over) {
          // A bridge. The river goes on under it.
          for (let y = Math.max(h - 2, LEVEL - 1); y < h + 12; y++)
            cells[at(x, y, z)] = AIR;
          cells[at(x, h - 1, z)] = top === GRASS ? CONCRETE : top;
          // Two thick, so it holds together where it goes up or down.
          cells[at(x, h - 2, z)] = CONCRETE;
          cells[at(x, h - 3, z)] = CONCRETE;
          if (s % 18 < 2)
            for (let y = was - 1; y < h - 3; y++) cells[at(x, y, z)] = CONCRETE;
          high[k] = h;
        } else b.level(x, z, h, top);
        taken[k] |= on ? ON : SIDE;
      } else if (d <= walk + 1 && (over || Math.abs(was - h) > 2) && !home) {
        // Something to hold on to, where it goes down.
        if (over) {
          for (let y = h - 3; y < h; y++) cells[at(x, y, z)] = CONCRETE;
          b.set(x, h, z, STEEL);
        } else {
          b.level(x, z, h, GRASS);
          if (was < h) b.set(x, h, z, STEEL);
        }
        taken[k] |= NEAR;
      } else if (!over) {
        // The slope next to it, down or up to the land around.
        const t = ease(walk, walk + 11, d);
        const to = Math.round(h + (was - h) * t);
        if (to !== was && end > 1)
          b.level(x, z, to, home ? GRASS : cells[at(x, was - 1, z)]);
        if (d < walk + 3) taken[k] |= NEAR;
      }
    }
  for (const { way, x, z, long } of all)
    for (const off of way.kind === "bahn" ? [-4, 4] : [0])
      dashes(b, near, x, z, off, long);
  return near;
}

/**
 * The white lines in the middle of a road, or between its lanes. Each one is
 * three cells long and then there is room, all the way from where it begins.
 */
function dashes(
  b: Board,
  near: Near,
  x: ArrayLike<number>,
  z: ArrayLike<number>,
  off: number,
  long: number,
) {
  const { cells, high, ox, oz } = b;
  let n = 0;
  let run = 0;
  let [la, lc] = [NaN, NaN];
  const step = (a: number, c: number, s: number) => {
    [la, lc] = [a, c];
    if (n++ % 8 > 2 || s < 9 || s > long - 9) return;
    if (a < 0 || c < 0 || a >= NX || c >= NZ) return;
    const k = a + NX * c;
    // Nobody paints lines where two roads meet.
    if (near.on[k] !== ON) return;
    const i = at(a, high[k] - 1, c);
    if (cells[i] === ASPHALT) cells[i] = EDGE;
  };
  for (let i = 0; i + 1 < x.length; i++) {
    const [dx, dz] = [x[i + 1] - x[i], z[i + 1] - z[i]];
    const far = Math.hypot(dx, dz) || 1;
    const px = x[i] - (dz / far) * off - ox;
    const pz = z[i] + (dx / far) * off - oz;
    for (let t = 0; t < far; t += 0.2) {
      const a = Math.floor(px + (dx * t) / far);
      const c = Math.floor(pz + (dz * t) / far);
      if (a === la && c === lc) continue;
      // Never over a corner, or the line would be torn there.
      if (a !== la && c !== lc && !Number.isNaN(la)) step(a, lc, run + t);
      step(a, c, run + t);
    }
    run += far;
  }
}

const inTile = (b: Board, x: number, z: number) =>
  x >= b.ox && z >= b.oz && x < b.ox + NX && z < b.oz + NZ;

/** Half of the asphalt of a street in a city, in cells. */
const HALF = { main: 3.6, side: 2.3, alley: 1.6 };
/** The streets and sights of a city that begin, or stand, in this tile. */
function known(b: Board, d: District, plan: Plan) {
  const { ox, oz, e } = b;
  const at = ([x, z]: Spot): Spot => [d.at[0] + x / 2, d.at[1] + z / 2];
  const sights = [
    ...plan.buildings.filter((h) => h.lm).map((h) => ({ ...h, far: 190 })),
    ...(plan.pois ?? []).map((h) => ({ ...h, far: 80 })),
  ];
  return {
    streets: plan.streets
      .filter(({ pts }) => inTile(b, ...at(pts[0])))
      .map(
        ({ n, t, pts }): Way => ({
          // Some have no name on the map, only what they are.
          name: /^[A-ZÄÖÜ]/.test(n) ? n : "",
          kind: t,
          half: HALF[t],
          pts: pts.map(at),
        }),
      ),
    tags: sights.flatMap(({ n, x, z, far }): Tag[] => {
      const [a, c] = at([x, z]);
      if (!n || !inTile(b, a, c)) return [];
      const y = e.top(Math.floor(a - ox), Math.floor(c - oz));
      return [{ text: n, x: a, y, z: c, far }];
    }),
  };
}

/** The streets of a real city. Says how far it is to the next one. */
function pave(b: Board, d: District, plan: Plan, outer: Near) {
  const { cells, high, taken } = b;
  const near = nobody();
  const all = plan.streets;
  all.forEach(({ pts, t }, i) => {
    const x = pts.map((p) => d.at[0] + p[0] / 2);
    const z = pts.map((p) => d.at[1] + p[1] / 2);
    along(near, b, i, HALF[t], HALF[t] + 9, x, z, null, null);
  });
  for (let z = 0; z < NZ; z++)
    for (let x = 0; x < NX; x++) {
      const k = x + NX * z;
      if (near.way[k] < 0 || taken[k] & (ON | SIDE)) continue;
      const { t } = all[near.way[k]];
      const far = near.far[k];
      const half = HALF[t];
      const on = near.on[k] & ON;
      const walk = half + (t === "main" ? 2 : t === "side" ? 1.3 : 0);
      if (!on && far > walk) {
        if (far < walk + 1.5) taken[k] |= NEAR;
        continue;
      }
      const top = !on ? ROAD : t === "alley" ? ROAD : ASPHALT;
      if (high[k] < LEVEL) {
        cells[at(x, FLAT - 1, z)] = top;
        cells[at(x, FLAT - 2, z)] = CONCRETE;
        if (near.s[k] % 12 < 2)
          for (let y = high[k] - 1; y < FLAT - 2; y++)
            cells[at(x, y, z)] = CONCRETE;
        high[k] = FLAT;
      } else cells[at(x, high[k] - 1, z)] = top;
      taken[k] = (taken[k] & ~WET) | (on && t !== "alley" ? ON : SIDE);
    }
  all.forEach(({ pts, t }) => {
    if (t !== "main") return;
    const x = pts.map((p) => d.at[0] + p[0] / 2);
    const z = pts.map((p) => d.at[1] + p[1] / 2);
    dashes(b, near, x, z, 0, Infinity);
  });
  // A street in a city stays as far from a house as any other.
  for (let k = 0; k < near.far.length; k++)
    if (outer.way[k] >= 0 && outer.far[k] < near.far[k])
      near.far[k] = outer.far[k];
  return near;
}

type Look = {
  wall: number;
  upper: number;
  glass: number;
  top: number;
  roof: "gable" | "hip" | "flat" | "steep";
};
/** What a wall with a window in it is made of. */
const pane = (m: number) =>
  m >= CREAM && m <= TIMBER ? m + WINDOW : m === BRICK ? PANES : GLASS;
function look(style: Style, h: number, short: number, n: number): Look {
  const pick = <T>(list: T[], k: number) =>
    list[Math.floor(dice(n, k, 3) * list.length) % list.length];
  const wall = {
    old: pick([CREAM, OCHRE, ROSE, CREAM, STONE, OCHRE, SAGE, TIMBER], 1),
    stone: pick([STONE, OCHRE, STONE, CREAM, BRICK, STONE, ROSE], 1),
    garden: pick([CREAM, CREAM, OCHRE, SAGE, ROSE, CREAM], 1),
    blocks: pick([CREAM, STONE, OCHRE, CONCRETE, CREAM, STONE, BRICK], 1),
    brick: pick([BRICK, OCHRE, ROSE, CREAM, BRICK, SAGE], 1),
  }[style];
  const upper = style === "old" && dice(n, 2, 3) < 0.34 ? TIMBER : wall;
  const big = short > 17;
  const roof =
    style === "blocks"
      ? dice(n, 4, 3) < 0.5
        ? "flat"
        : "steep"
      : big
        ? style === "garden"
          ? "flat"
          : "hip"
        : style === "stone" || style === "brick"
          ? dice(n, 4, 3) < 0.45
            ? "steep"
            : "gable"
          : "gable";
  return {
    wall,
    upper,
    glass: pane(wall),
    top: roof === "flat" ? (dice(n, 5, 3) < 0.5 ? CONCRETE : SHEET) : ROOF,
    roof,
  };
}

interface Block {
  /** Its middle, in cells from the corner of the world. */
  x: number;
  z: number;
  /** How wide and how deep, in cells, and how far it is turned. */
  w: number;
  d: number;
  rot: number;
  /** How high its walls are. */
  h: number;
  style: Style;
  name?: string;
  /** Any number, always the same for the same house. */
  n: number;
}
/** What the more important houses are, by what they are called. */
const sortOf = ({ name = "", w, d }: Block) => {
  if (/Dom\b|Hedwig/.test(name) && Math.min(w, d) > 14) return "dome";
  if (/kapelle/i.test(name)) return "hall";
  if (/^St\.|Frau|kirche/i.test(name)) return "church";
  if (/turm/i.test(name) && Math.max(w, d) < 11) return "tower";
  return "house";
};

/** Large houses have pillars inside, two cells thick, every eight. */
const pillar = (v: number) => ((v % 8) + 8) % 8 < 2;

/**
 * One house, as it lies there, turned or not. Its walls follow whatever is left
 * of its ground when the street has taken its part.
 */
function block(b: Board, it: Block, street?: Near) {
  const { ox, oz, high, taken, set } = b;
  const [hw, hd] = [it.w / 2, it.d / 2];
  const r = Math.hypot(hw, hd);
  const [x0, z0] = [Math.floor(it.x - r), Math.floor(it.z - r)];
  const n = Math.ceil(r * 2) + 2;
  if (x0 > ox + NX || z0 > oz + NZ || x0 + n < ox || z0 + n < oz) return false;
  const [cos, sin] = [Math.cos(it.rot), Math.sin(it.rot)];
  const on = new Uint8Array(n * n);
  const us = new Float32Array(n * n);
  const vs = new Float32Array(n * n);
  let many = 0;
  let sum = 0;
  let wet = 0;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const [px, pz] = [x0 + i + 0.5 - it.x, z0 + j + 0.5 - it.z];
      const u = px * cos - pz * sin;
      const v = px * sin + pz * cos;
      const q = i + n * j;
      us[q] = u;
      vs[q] = v;
      if (Math.abs(u) > hw || Math.abs(v) > hd) continue;
      const [x, z] = [x0 + i - ox, z0 + j - oz];
      const here = x >= 0 && z >= 0 && x < NX && z < NZ;
      if (here) {
        const t = taken[x + NX * z];
        if (t & (ON | HOUSE)) continue;
        if (t & SIDE && street && street.far[x + NX * z] < 2.2) continue;
        if (high[x + NX * z] < LEVEL) wet++;
      }
      on[q] = 1;
      many++;
      sum += here ? Math.max(FLAT, high[x + NX * z]) : height(x0 + i, z0 + j);
    }
  if (many < 9 || wet > many * 0.4) return false;
  const floor = Math.round(sum / many);
  const has = (i: number, j: number) =>
    i >= 0 && j >= 0 && i < n && j < n && on[i + n * j] === 1;
  const sort = sortOf(it);
  const short = Math.min(it.w, it.d);
  const like = look(it.style, it.h, short, it.n);
  const tall = Math.max(3, Math.min(NY - floor - 12, it.h));
  /** The ridge runs along the longer side. */
  const wideU = it.w >= it.d;
  const [halfShort, halfLong] = wideU ? [hd, hw] : [hw, hd];

  // The way in: where the wall is nearest to the street.
  let door = -1;
  let best = 1e9;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      if (!has(i, j)) continue;
      const open =
        +!has(i - 1, j) + +!has(i + 1, j) + +!has(i, j - 1) + +!has(i, j + 1);
      if (open !== 1) continue;
      const [x, z] = [x0 + i - ox, z0 + j - oz];
      if (x < 0 || z < 0 || x >= NX || z >= NZ) continue;
      const u = us[i + n * j];
      const v = vs[i + n * j];
      // In the middle of a wall rather than at its corner.
      const mid = Math.min(Math.abs(u), Math.abs(v)) * 0.12;
      const far = (street ? Math.min(40, street.far[x + NX * z]) : 0) + mid;
      if (far < best) [best, door] = [far, i + n * j];
    }

  const lit = (q: number, y: number, step = 2) => {
    const p = hw - Math.abs(us[q]) < hd - Math.abs(vs[q]) ? vs[q] : us[q];
    return Math.floor(p + 64) % step === 0 && y % 2 === 1;
  };
  const columns = short > 18;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const q = i + n * j;
      if (!on[q]) continue;
      const [x, z] = [x0 + i - ox, z0 + j - oz];
      if (x < 0 || z < 0 || x >= NX || z >= NZ) continue;
      const k = x + NX * z;
      const edge = !(
        has(i - 1, j) &&
        has(i + 1, j) &&
        has(i, j - 1) &&
        has(i, j + 1)
      );
      const [u, v] = wideU ? [us[q], vs[q]] : [vs[q], us[q]];
      const inS = halfShort - Math.abs(v);
      const inL = halfLong - Math.abs(u);
      const inside = Math.min(inS, inL);
      // Its ground: a cutting on the high side, a foot of stone on the low one.
      const g = high[k];
      for (let y = Math.min(g, floor) - 1; y < floor; y++)
        set(x, y, z, g < LEVEL ? STONE : y < floor - 1 ? SOIL : STONE);
      for (let y = floor; y < g + 14; y++) set(x, y, z, AIR);
      taken[k] |= HOUSE;
      const wall = (from: number, to: number, step = 2) => {
        for (let y = from; y < to; y++) {
          const m = y < 3 ? like.wall : like.upper;
          if (edge) {
            const way = q === door && y < 2;
            if (way) continue;
            set(
              x,
              floor + y,
              z,
              y === 0
                ? STONE
                : lit(q, y, step)
                  ? y < 3
                    ? like.glass
                    : pane(m)
                  : m,
            );
          } else if (columns && pillar(i + x0) && pillar(j + z0))
            set(x, floor + y, z, CONCRETE);
          else if (y && y % 2 === 0) set(x, floor + y, z, TIMBER);
        }
      };

      if (sort === "tower") {
        const t = Math.max(tall, 16);
        for (let y = 0; y < t; y++)
          if (edge) {
            if (!(q === door && y < 2))
              set(x, floor + y, z, y % 5 === 3 && lit(q, 1, 3) ? GLASS : STONE);
          } else if (y % 5 === 4) set(x, floor + y, z, TIMBER);
        for (let y = 0; y < 7; y++)
          if (inside >= y * 0.62) set(x, floor + t + y, z, ROOF);
        continue;
      }
      if (sort === "church") {
        // Two towers in front, a long nave behind them, and its choir.
        const t = Math.min(13, Math.max(9, halfShort * 1.3));
        const front = halfLong + u < Math.min(9, halfLong * 0.5);
        const side = Math.abs(v) > halfShort * 0.34;
        if (front && side) {
          const up = Math.min(NY - floor - 9, Math.round(t * 2.5));
          const lane = edge || Math.abs(Math.abs(v) - halfShort * 0.34) < 1;
          const back = halfLong + u > Math.min(9, halfLong * 0.5) - 1;
          for (let y = 0; y < up; y++)
            if (lane || back) {
              if (!(q === door && y < 2))
                set(
                  x,
                  floor + y,
                  z,
                  y > 7 && y % 6 > 2 && lit(q, 1, 3) ? GLASS : STONE,
                );
            } else if (y % 8 === 7) set(x, floor + y, z, TIMBER);
          const m = Math.abs(Math.abs(v) - halfShort * 0.67);
          const l = Math.abs(halfLong + u - Math.min(9, halfLong * 0.5) / 2);
          for (let y = 0; y < 8; y++)
            if (Math.max(m, l) < halfShort * 0.36 - y * 0.42)
              set(x, floor + up + y, z, COPPER);
          continue;
        }
        for (let y = 0; y < t; y++)
          if (edge && !(q === door && y < 2))
            set(
              x,
              floor + y,
              z,
              y > 1 && y < t - 1 && lit(q, 1, 3) ? GLASS : STONE,
            );
        const up = Math.floor(inS);
        for (let y = Math.max(0, up - 1); y <= up && y < 11; y++)
          set(x, floor + Math.round(t) + y, z, ROOF);
        if (edge && inL < 1.2)
          for (let y = 0; y < Math.min(11, up); y++)
            set(x, floor + Math.round(t) + y, z, STONE);
        continue;
      }
      if (sort === "dome") {
        const t = Math.min(15, Math.round(short * 0.42));
        for (let y = 0; y < t; y++)
          if (edge && !(q === door && y < 2))
            set(
              x,
              floor + y,
              z,
              y > 1 && y % 6 > 1 && y < t - 1 && lit(q, 1, 3) ? GLASS : STONE,
            );
          else if (columns && pillar(i + x0) && pillar(j + z0))
            set(x, floor + y, z, STONE);
        set(x, floor + t, z, STONE);
        const a = Math.hypot(us[q], vs[q]);
        const big = Math.min(hw, hd) * 0.56;
        const drum = 5;
        if (a < big && a > big - 1.3)
          for (let y = 1; y <= drum; y++)
            set(x, floor + t + y, z, y % 4 > 1 && lit(q, 1, 3) ? GLASS : STONE);
        for (let y = 0; y <= big + 3; y++) {
          const wide = Math.max(0.8, Math.sqrt(Math.max(0, big * big - y * y)));
          const under = y + 1 <= big ? Math.sqrt(big * big - (y + 1) ** 2) : 0;
          if (a <= wide && a >= under - 1)
            set(x, floor + t + drum + y, z, COPPER);
        }
        // Four small ones on the corners.
        const c4 = Math.hypot(
          Math.abs(us[q]) - hw + 3.5,
          Math.abs(vs[q]) - hd + 3.5,
        );
        for (let y = 1; y < 8; y++)
          if (c4 < (y < 4 ? 2.6 : 2.9 - (y - 4) * 0.8))
            set(x, floor + t + y, z, y < 4 ? STONE : COPPER);
        continue;
      }

      // A house like most of them.
      const walls = Math.max(3, tall - (like.roof === "flat" ? 0 : 1));
      wall(0, walls);
      /** Something has to hold a wide roof up, all the way under it. */
      const post = (to: number) => {
        if (edge || !columns || !pillar(i + x0) || !pillar(j + z0)) return;
        for (let y = 0; y < to; y++) set(x, floor + walls + y, z, WOOD);
      };
      if (like.roof === "flat") {
        set(x, floor + walls, z, like.top);
        if (edge) set(x, floor + walls + 1, z, like.wall);
        else if (inside > 4 && (i + x0) % 11 < 3 && (j + z0) % 13 < 4)
          set(x, floor + walls + 1, z, SHEET);
      } else if (like.roof === "gable") {
        const up = Math.floor(inS);
        const most = 9;
        post(Math.min(up, most));
        for (let y = Math.max(0, up - 1); y <= up && y <= most; y++)
          set(x, floor + walls + y, z, ROOF);
        if (up > most) set(x, floor + walls + most, z, ROOF);
        if (edge && inL < 1.3)
          for (let y = 0; y < Math.min(most, up); y++)
            set(
              x,
              floor + walls + y,
              z,
              y % 2 && lit(q, 1) ? pane(like.upper) : like.upper,
            );
      } else {
        // All sides lean in. Some stop early and are flat on top.
        const most = like.roof === "steep" ? 2 : 6;
        const up = Math.floor(like.roof === "steep" ? inside * 1.6 : inside);
        post(Math.min(up, most));
        for (
          let y = Math.max(0, Math.min(up, most) - 1);
          y <= Math.min(up, most);
          y++
        )
          set(x, floor + walls + y, z, ROOF);
      }
    }
  return true;
}

function houses(b: Board, d: District, plan: Plan, street: Near) {
  plan.buildings.forEach((h, i) => {
    const x = d.at[0] + h.x / 2;
    const z = d.at[1] + h.z / 2;
    if (Math.abs(x - b.ox - NX / 2) > NX || Math.abs(z - b.oz - NZ / 2) > NZ)
      return;
    block(
      b,
      {
        x,
        z,
        w: Math.max(3, h.w / 2),
        d: Math.max(3, h.d / 2),
        rot: h.rot,
        h: Math.round(h.h / 2),
        style: d.style,
        name: h.lm ? h.n : undefined,
        n: i + d.id.length * 1000,
      },
      street,
    );
  });
}

/** Nobody ploughs between the houses: gardens there, and cobbles on squares. */
function gardens(b: Board, squares: District[]) {
  const { cells, taken, high, ox, oz } = b;
  const G = 8;
  const [w, d] = [NX / G, NZ / G];
  const near = new Uint8Array(w * d);
  for (let z = 0; z < NZ; z++)
    for (let x = 0; x < NX; x++) {
      if (!(taken[x + NX * z] & (HOUSE | SIDE))) continue;
      const [i, j] = [x >> 3, z >> 3];
      for (let q = Math.max(0, j - 2); q <= Math.min(d - 1, j + 2); q++)
        for (let p = Math.max(0, i - 2); p <= Math.min(w - 1, i + 2); p++)
          near[p + w * q] = 1;
      x |= G - 1;
    }
  for (let z = 0; z < NZ; z++)
    for (let x = 0; x < NX; x++) {
      if (!near[(x >> 3) + w * (z >> 3)]) continue;
      const k = x + NX * z;
      if (high[k] < LEVEL) continue;
      const i = at(x, high[k] - 1, z);
      if (isField(cells[i])) cells[i] = GRASS;
      taken[k] |= CITY;
    }
  for (const q of squares)
    for (const [x0, z0, x1, z1] of SQUARES[q.id] ?? [])
      for (let z = q.at[1] + z0 - oz; z < q.at[1] + z1 - oz; z++)
        for (let x = q.at[0] + x0 - ox; x < q.at[0] + x1 - ox; x++) {
          if (x < 0 || z < 0 || x >= NX || z >= NZ) continue;
          const k = x + NX * z;
          if (taken[k] & ~CITY) continue;
          cells[at(x, high[k] - 1, z)] = ROAD;
          taken[k] |= SIDE;
        }
}

/** Lamps on the pavement, and trees wherever there is room for them. */
function furnish(
  b: Board,
  x: ArrayLike<number>,
  z: ArrayLike<number>,
  half: number,
  step: number,
  from = 8,
) {
  const { ox, oz, cells, taken, high } = b;
  let next = from;
  let run = 0;
  for (let i = 0; i + 1 < x.length; i++) {
    const [dx, dz] = [x[i + 1] - x[i], z[i + 1] - z[i]];
    const long = Math.hypot(dx, dz) || 1;
    while (next < run + long) {
      const t = (next - run) / long;
      for (const side of [-1, 1])
        for (let off = half, was = -1; off < half + 7; off += 0.5) {
          const a = Math.floor(x[i] + dx * t - (dz / long) * off * side) - ox;
          const c = Math.floor(z[i] + dz * t + (dx / long) * off * side) - oz;
          if (a < 1 || c < 1 || a >= NX - 1 || c >= NZ - 1) break;
          const k = a + NX * c;
          if (k === was) continue;
          if (taken[k] & HOUSE) {
            // It hangs on the first house over there, over your head.
            const y = was < 0 ? 0 : high[was] + 3;
            const j = (was % NX) + NX * (y + NY * Math.floor(was / NX));
            const wall = [1, -1, NX * NY, -NX * NY].some((o) =>
              isBuilt(cells[j + o]),
            );
            if (y && wall && cells[j] === AIR) cells[j] = LAMP;
            break;
          }
          was = k;
        }
      next += step;
    }
    run += long;
  }
}

const TREES = [5, 6, 7, 8].map(tree);
const make = (
  w: number,
  h: number,
  d: number,
  f: (x: number, y: number, z: number) => number,
): Piece => {
  const cells = new Uint8Array(w * h * d);
  let cost = 0;
  for (let z = 0; z < d; z++)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const m = f(x, y, z);
        cells[x + w * (y + h * z)] = m;
        if (m) cost++;
      }
  return { w, h, d, cells, cost };
};
/** A poplar: as slim as a candle. */
const POPLAR = [11, 13].map((h) =>
  make(3, h, 3, (x, y, z) => {
    const r = Math.abs(x - 1) + Math.abs(z - 1);
    if (!r && y < h - 2) return WOOD;
    return y > 1 && r <= (y > h - 3 ? 0 : 1) ? LEAF : AIR;
  }),
);
const PINE = [9, 12, 14].map((h) =>
  make(5, h, 5, (x, y, z) => {
    const r = Math.hypot(x - 2, z - 2);
    if (!r && y < h - 1) return WOOD;
    const wide = ((h - y) / (h - 2)) * 2.5 * (y % 3 === 0 ? 1.1 : 0.72);
    return y > 1 && r <= Math.max(0.3, wide) ? LEAF : AIR;
  }),
);
/** A windmill out of bricks, with a gallery around it and a dark cap. */
const MILL = make(11, 17, 11, (x, y, z) => {
  const r = Math.hypot(x - 5, z - 5);
  if (y > 13) return r <= 2.9 - (y - 14) * 1.1 ? BLACK : AIR;
  const wide = 3.9 - y * 0.12;
  if (y === 5 && r > wide - 0.75)
    return r <= wide + 0.35 ? BRICK : r <= 5.3 ? WOOD : AIR;
  if (r > wide + 0.35) return AIR;
  if (r <= wide - 0.75) return y % 4 === 3 || y === 5 ? TIMBER : AIR;
  if (x === 5 && z < 5 && y < 2) return AIR;
  const window = (x === 5 || z === 5) && y % 4 === 2;
  return y < 5 ? (window ? PANES : BRICK) : window ? GLASS : WHITE;
});
export const HUB = { mill: 13.5, turbine: 37 };
const TURBINE = make(5, 40, 5, (x, y, z) => {
  const r = Math.hypot(x - 2, z - 2);
  if (y > 35) return Math.abs(x - 2) < 2 && y < 39 ? WHITE : AIR;
  return r <= (y < 3 ? 1.9 : y < 22 ? 1.45 : 1.05) ? WHITE : AIR;
});
/** A barn with a roof down to your head, and a door for the tractor. */
const barn = (w: number, d: number) =>
  make(w, 5 + Math.ceil(d / 2), d, (x, y, z) => {
    const edge = x === 0 || z === 0 || x === w - 1 || z === d - 1;
    if (y < 4) {
      if (!edge) return AIR;
      if (x === 0 && Math.abs(z - (d >> 1)) < 2 && y < 3) return AIR;
      return y === 0 ? STONE : z % 4 === 0 && x % 4 === 0 ? WOOD : BRICK;
    }
    const up = y - 4;
    const left = Math.min(z, d - 1 - z);
    if (left < up) return AIR;
    if (left <= up + 1) return ROOF;
    return x === 0 || x === w - 1 ? WOOD : AIR;
  });
const BARN = barn(17, 11);
/** Vegetables under glass. At night there is light in it. */
const HOTHOUSE = make(34, 6, 15, (x, y, z) => {
  const bay = z % 5;
  const edge = x === 0 || x === 33 || z === 0 || z === 14;
  const top = bay === 0 || bay === 4 ? 3 : 4;
  if (y > top) return AIR;
  // The panes of the gable hang on each other, edge to edge.
  if (y === top || (y === 3 && (bay === 1 || bay === 3)))
    return x % 8 === 0 ? STEEL : GLASS;
  if (edge) {
    if (x === 0 && z === 7 && y < 2) return AIR;
    return x % 8 === 0 || (z % 7 === 0 && x % 33 === 0) ? STEEL : GLASS;
  }
  if (y === 0) return bay === 2 ? AIR : x % 3 ? SPROUT : TOMATO;
  return y === 3 && bay === 2 && x % 9 === 4 ? LAMP : AIR;
});

/** It holds the next piece of the line, and waits for somebody like you. */
const CRANE = make(21, 27, 3, (x, y, z) => {
  const post = (x === 5 || x === 7) && z !== 1;
  if (y < 22) {
    if (post) return OCHRE;
    const rung = y % 5 === 2 && x > 4 && x < 8;
    if (rung && (x === 6 || z === 1)) return OCHRE;
    return y > 17 && x === 17 && z === 1 ? STEEL : AIR;
  }
  if (y === 22) return z === 1 || (x > 4 && x < 8) ? OCHRE : AIR;
  if (x < 2) return y < 24 ? CONCRETE : AIR;
  return x === 6 && z === 1 && y < 26 ? OCHRE : AIR;
});
/**
 * The local line ends at the edge of the works. The next pillars stand
 * already, and a train drives on as far as somebody lays the rails.
 */
function unfinished(b: Board): Tag[] {
  const z = HOMES.works.r * NZ + LOCAL.z - b.oz;
  if (b.ox !== (HOMES.works.c + 1) * NX || z < 9 || z > NZ - 9) return [];
  const y = FLAT - 1 + LOCAL.high;
  const ground = (x: number, k: number) => b.high[x + NX * (z + k)];
  for (let x = 0; x < 15; x++)
    for (let k = -1; k <= 1; k++) {
      if (x < 13 || k) b.set(x, y - 1, z + k, CONCRETE);
      // In the middle the rails are missing.
      if (k && x < 11 + k) b.set(x, y, z + k, CONCRETE);
    }
  for (let i = 0; i < 7; i++) {
    const x = i * 12;
    const free = [-1, 0, 1].every(
      (k) => !(b.taken[x + NX * (z + k)] & (ON | SIDE | WET)),
    );
    // The last ones aren't as high as they will be.
    const top = y - 2 - Math.max(0, i - 3) * 2;
    if (!free || ground(x, 0) > top) continue;
    for (let k = -1; k <= 1; k++) {
      for (let h = ground(x, k); h <= top; h++) b.set(x, h, z + k, CONCRETE);
      if (i > 3 && k) b.set(x, top + 1, z + k, STEEL);
    }
  }
  b.mark(0, z - 4, 78, z + 4, HOUSE);
  const [cx, cz] = [20, z + 6];
  if (b.free(cx - 1, cz - 1, cx + 21, cz + 3)) {
    b.put(CRANE, cx, ground(cx + 6, 7), cz);
    b.mark(cx - 1, cz - 1, cx + 21, cz + 3, HOUSE);
  }
  return [
    {
      text: "🚧 Lay rails here, and the S-Bahn drives on",
      x: b.ox + 13,
      y: y + 2,
      z: b.oz + z,
      far: 190,
    },
  ];
}

/** What stands on the fields: farms, mills, glass houses, woods. */
function country(b: Board): Mill[] {
  const { ox, oz, high, taken, cells } = b;
  const mills: Mill[] = [];
  const level = (x0: number, z0: number, x1: number, z1: number) => {
    let lo = NY;
    let hi = 0;
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        lo = Math.min(lo, high[x + NX * z]);
        hi = Math.max(hi, high[x + NX * z]);
      }
    return hi - lo <= 2 && lo >= FLAT - 1 ? hi : 0;
  };
  const stand = (p: Piece, x: number, z: number, m = 2) => {
    if (!b.free(x - m, z - m, x + p.w - 1 + m, z + p.d - 1 + m)) return 0;
    const y = level(x, z, x + p.w - 1, z + p.d - 1);
    if (!y) return 0;
    for (let k = 0; k < p.d; k++)
      for (let i = 0; i < p.w; i++) {
        const g = high[x + i + NX * (z + k)];
        for (let j = g; j < y; j++)
          if (p.cells[i + p.w * p.h * k]) b.set(x + i, j, z + k, STONE);
      }
    b.put(p, x, y, z);
    b.mark(x - 1, z - 1, x + p.w, z + p.d, HOUSE);
    return y;
  };
  const row0 = Math.floor(oz / 46);
  for (let row = row0; row <= Math.floor((oz + NZ) / 46); row++)
    for (
      let i = Math.floor(ox / 74 + row * 0.37);
      i <= Math.floor((ox + NX) / 74 + row * 0.37);
      i++
    ) {
      // One field. Where its corner is, from the corner of this tile.
      const x = Math.ceil((i - row * 0.37) * 74) - ox;
      const z = row * 46 - oz;
      const [wx, wz] = [x + ox + 37, z + oz + 23];
      const die = hash(i, row, 1);
      const south = lowlands(wx, wz) > 0.5;
      const wood = pines(wx, wz) > 0.5;
      const garden = !south && !wood && wz < -470 && wx > -260 && wx < 900;
      const a = 6 + Math.floor(hash(i, row, 2) * 30);
      if (garden && die < 0.42) {
        for (let k = 0; k < (die < 0.2 ? 2 : 1); k++)
          stand(HOTHOUSE, x + 4 + Math.floor(a / 4), z + 5 + k * 19, 1);
      } else if (die > 0.86 && !wood) {
        // A farm: a house, a barn, and a few trees around the yard.
        if (!b.free(x + a - 2, z + 6, x + a + 32, z + 30)) continue;
        if (!stand(BARN, x + a + 14, z + 9)) continue;
        block(b, {
          x: ox + x + a + 5,
          z: oz + z + 20,
          w: 8,
          d: 11,
          rot: 0,
          h: 5,
          style: south ? "brick" : "old",
          n: i * 31 + row * 7,
        });
        for (const [q, w] of [
          [12, 24],
          [20, 25],
          [28, 24],
          [-1, 7],
        ])
          stand(TREES[(i + q) & 3], x + a + q, z + w, 0);
        for (let q = 12; q < 30; q++)
          for (let w = 21; w < 24; w++) {
            const k = x + a + q + NX * (z + w);
            if (!taken[k]) cells[at(x + a + q, high[k] - 1, z + w)] = DIRT;
          }
      } else if (south && die > 0.6 && die < 0.74) {
        const y = stand(MILL, x + a + 8, z + 14, 3);
        if (y)
          mills.push({
            kind: "mill",
            x: ox + x + a + 13.5,
            y: y + HUB.mill,
            z: oz + z + 14,
            yaw: Math.PI,
          });
      } else if ((wood || wx > 1100) && die > 0.52 && die < 0.66) {
        const y = stand(TURBINE, x + a + 10, z + 18, 3);
        if (y)
          mills.push({
            kind: "turbine",
            x: ox + x + a + 12.5,
            y: y + HUB.turbine,
            z: oz + z + 17.4,
            yaw: Math.PI,
          });
      }
    }

  // Trees: woods in the east, and a few everywhere.
  for (let z = 2; z < NZ - 8; z += 3)
    for (let x = 2; x < NX - 8; x += 3) {
      const [wx, wz] = [ox + x, oz + z];
      const k = x + NX * z;
      if (taken[k] & ~CITY) continue;
      const die = hash(wx, wz, 5);
      const wood = pines(wx, wz);
      const thick = wood * ease(0.44, 0.62, noise(wx / 58, wz / 58, 71));
      const few = ease(0.62, 0.8, noise(wx / 42, wz / 42, 72)) * 0.1;
      if (die > Math.max(thick * 0.42, few, 0.0022)) continue;
      const p =
        wood > 0.5
          ? PINE[Math.floor(die * 7919) % 3]
          : TREES[Math.floor(die * 104729) & 3];
      const mid = x + 2 + NX * (z + 2);
      if (!b.free(x, z, x + 4, z + 4, CITY)) continue;
      if (Math.abs(high[mid] - high[k]) > 2) continue;
      // Not in the middle of somebody's field.
      if (cells[at(x + 2, high[mid] - 1, z + 2)] !== GRASS) continue;
      b.put(p, x, high[mid], z);
      // They may touch each other, but nothing else may stand in them.
      b.mark(x + 1, z + 1, x + 3, z + 3, HOUSE);
    }
  return mills;
}

/** Trees in one row on both sides of a country road. */
function avenue(b: Board, l: Line) {
  const { ox, oz, high, taken } = b;
  if (l.way.kind === "bahn") return;
  let next = 14;
  for (let i = 1; i < l.x.length; i++) {
    if (l.s[i] < next) continue;
    next += 15;
    const [dx, dz] = [l.x[i] - l.x[i - 1], l.z[i] - l.z[i - 1]];
    const long = Math.hypot(dx, dz) || 1;
    for (const side of [-1, 1]) {
      const off = (l.way.half + 5) * side;
      const wx = Math.round(l.x[i] - (dz / long) * off) - 1;
      const wz = Math.round(l.z[i] + (dx / long) * off) - 1;
      if (!inTile(b, wx, wz)) continue;
      const [x, z] = [wx - ox, wz - oz];
      const slim = lowlands(wx, wz) > 0.4;
      const p = slim
        ? POPLAR[Math.floor(hash(wx, wz, 6) * 2)]
        : TREES[Math.floor(hash(wx, wz, 6) * 4)];
      if (x < 1 || z < 1 || x + p.w > NX - 1 || z + p.d > NZ - 1) continue;
      let fits = true;
      for (let c = 0; c < p.d; c++)
        for (let a = 0; a < p.w; a++)
          if (taken[x + a + NX * (z + c)] & (ON | SIDE | HOUSE | WET))
            fits = false;
      const g = high[x + (p.w >> 1) + NX * (z + (p.d >> 1))];
      if (!fits || g < LEVEL) continue;
      b.put(p, x, g, z);
      b.mark(x, z, x + p.w - 1, z + p.d - 1, HOUSE);
    }
  }
}

/** Houses on both sides of the road, and a church if it has one. */
function villages(b: Board, near: Near) {
  const all = roads();
  for (const v of VILLAGES) {
    const l = all.find(({ way }) => way.name === v.way)!;
    const at = (s: number) => {
      let i = 0;
      while (i + 2 < l.s.length && l.s[i + 1] < s) i++;
      const t = (s - l.s[i]) / (l.s[i + 1] - l.s[i] || 1);
      const [dx, dz] = [l.x[i + 1] - l.x[i], l.z[i + 1] - l.z[i]];
      const long = Math.hypot(dx, dz) || 1;
      return {
        x: l.x[i] + dx * t,
        z: l.z[i] + dz * t,
        ux: dx / long,
        uz: dz / long,
      };
    };
    const a = at(v.from);
    const far = Math.max(
      Math.abs(a.x - b.ox - NX / 2),
      Math.abs(a.z - b.oz - NZ / 2),
    );
    if (far > NX) continue;
    for (const side of [-1, 1]) {
      let s = v.from + (side > 0 ? 3 : 0);
      for (let n = 0; s < v.from + v.long; n++) {
        const die = hash(v.from + n * 3, side, 8);
        const holy = v.church && side > 0 && n === 3;
        const w = holy ? 12 : 7 + Math.floor(die * 4);
        const d = holy ? 26 : 9 + (Math.floor(die * 37) % 4);
        const p = at(s + w / 2);
        const off =
          (l.way.half + 3.5 + (holy ? 4 : Math.floor(die * 11) % 3) + d / 2) *
          side;
        block(
          b,
          {
            x: p.x - p.uz * off,
            z: p.z + p.ux * off,
            w,
            d,
            rot: -Math.atan2(p.uz, p.ux) + (side < 0 ? Math.PI : 0),
            h: holy ? 9 : 4 + (Math.floor(die * 5) % 3),
            style: v.style,
            name: holy ? "St. Georg" : undefined,
            n: v.from * 13 + n * 2 + (side > 0 ? 1 : 0),
          },
          near,
        );
        s += w + 3 + (Math.floor(die * 29) % 4);
      }
    }
    // Its own lamps.
    const pts: Spot[] = [];
    for (let s = v.from; s <= v.from + v.long; s += 3) {
      const p = at(s);
      pts.push([p.x, p.z]);
    }
    furnish(
      b,
      pts.map((p) => p[0]),
      pts.map((p) => p[1]),
      l.way.half + 1,
      21,
    );
  }
}

/**
 * Builds one tile of the world into this land: one of the two that were made by
 * hand, a real city from its map, or the country between them. The same place
 * looks the same every time.
 */
export function build(
  e: Earth,
  c: number,
  r: number,
  plans: Plans = {},
): Extras {
  e.cells.fill(0);
  const b = board(e, c, r);
  const home = homeAt(c, r);
  if (home) {
    (home === "town" ? town : works)(e);
    measure(b);
    ways(b);
    return { mills: [], streets: [], tags: [] };
  }
  ground(b);
  const near = ways(b);
  const cities = districtsAt(c, r).filter((d) => plans[d.id]);
  const more: Omit<Extras, "mills"> = { streets: [], tags: [] };
  for (const d of cities) {
    const plan = plans[d.id]!;
    const street = pave(b, d, plan, near);
    houses(b, d, plan, street);
    const { streets, tags } = known(b, d, plan);
    more.streets.push(...streets);
    more.tags.push(...tags);
    for (const s of plan.streets)
      if (s.t !== "alley")
        furnish(
          b,
          s.pts.map((p) => d.at[0] + p[0] / 2),
          s.pts.map((p) => d.at[1] + p[1] / 2),
          s.t === "main" ? 4.6 : 3,
          s.t === "main" ? 20 : 26,
        );
  }
  more.tags.push(...unfinished(b));
  if (cities.length) gardens(b, cities);
  villages(b, near);
  roads().forEach((l) => avenue(b, l));
  return { mills: country(b), ...more };
}
