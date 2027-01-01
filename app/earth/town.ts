import { PIECES } from "./pieces";
import {
  AIR,
  at,
  BLACK,
  CONCRETE,
  COPPER,
  CREAM,
  GLASS,
  GRASS,
  LEAF,
  NX,
  NY,
  NZ,
  OCHRE,
  type Piece,
  piece,
  ROAD,
  ROOF,
  ROSE,
  SAGE,
  STONE,
  TIMBER,
  turned,
  WATER,
  WINDOW,
  WOOD,
} from "../engine/matter";

/** The first land ended here, and here. The town begins behind it. */
export const OLD = 320;
export const OLD_Z = 320;
export const LAKE = 39;
/** The wall runs round this. */
export const TOWN = { x: 458, z: 165, rx: 102, rz: 112 };
export const CASTLE = { x: 470, z: 97 };
export const MARKET = { x: 460, z: 164 };

type Noise = (x: number, z: number, seed: number) => number;
type Dice = (x: number, z: number, seed: number) => number;
const step = (from: number, to: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** The clearing before the west gate, where the machines stand. */
export const yard = (x: number, z: number) =>
  Math.hypot((x - 318) / 52, (z - 184) / 38) < 1;
export const out = (x: number, z: number) =>
  Math.hypot((x - TOWN.x) / TOWN.rx, (z - TOWN.z) / TOWN.rz);

/** Where the river of the town runs, from the east down to the south. */
const RIVER = [
  [590, 214],
  [520, 224],
  [455, 212],
  [408, 232],
  [384, 270],
  [388, 330],
  [374, 390],
  [386, 480],
];
function river(x: number, z: number) {
  let near = Infinity;
  for (let i = 1; i < RIVER.length; i++) {
    const [ax, az] = RIVER[i - 1];
    const [bx, bz] = RIVER[i];
    const t = Math.max(
      0,
      Math.min(
        1,
        ((x - ax) * (bx - ax) + (z - az) * (bz - az)) /
          ((bx - ax) ** 2 + (bz - az) ** 2),
      ),
    );
    near = Math.min(
      near,
      Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t),
    );
  }
  return near;
}

/** The hills east of the meadow: one for the castle, one for the view. */
export function hills(x: number, z: number, wild: number, noise: Noise) {
  const castle = Math.hypot(x - CASTLE.x, z - CASTLE.z);
  let h =
    44 +
    noise(x / 50, z / 50, 31) * 4 +
    22 * Math.exp(-(castle * castle) / (2 * 40 * 40)) +
    8 * Math.exp(-((x - 392) ** 2 + (z - 190) ** 2) / (2 * 26 * 26)) +
    9 * Math.exp(-((x - 520) ** 2 + (z - 250) ** 2) / (2 * 30 * 30));
  // The market is level, so a stall doesn't roll away.
  const square = Math.hypot(
    Math.max(0, Math.abs(x - 439) - 35),
    Math.max(0, Math.abs(z - 165) - 18),
  );
  h += (51 - h) * step(20, 3, square);
  // The castle stands on a rock with a flat top.
  h += (67 - h) * step(25, 20, castle);
  h = wild + (h - wild) * step(1.3, 1.04, out(x, z));
  const bank = river(x, z) + noise(x / 14, z / 14, 33) * 4;
  return h + (LAKE - 5 - h) * step(17, 7, bank);
}

/**
 * A house with its gable to the street, as they stood in Nuremberg, Frankfurt
 * and Dresden. The front is at z = 0.
 */
export function house(
  w: number,
  d: number,
  floors: number,
  wall: number,
  upper = wall,
): Piece {
  const walls = 3 + floors * 2;
  const roof = Math.ceil(w / 2) + 1;
  const mid = w >> 1;
  return piece(w, walls + roof, d, (x, y, z) => {
    const edge = x === 0 || z === 0 || x === w - 1 || z === d - 1;
    const corner = (x % (w - 1) === 0 ? 1 : 0) + (z % (d - 1) === 0 ? 1 : 0);
    if (y < walls) {
      if (!edge) return y > 0 && y % 2 === 0 ? TIMBER : AIR;
      if (z === 0 && x === mid && y < 2) return AIR;
      if (y === 0) return STONE;
      const m = y < 3 ? wall : upper;
      const light = y % 2 === 1 && corner === 1 && (z % (d - 1) ? z : x) % 2;
      return light ? m + WINDOW : m;
    }
    const up = y - walls;
    // The steps go up one by one, and two in the first row.
    const in1 = Math.max(0, up - 1);
    const left = Math.min(x, w - 1 - x);
    if (left < in1) return AIR;
    if (left <= in1 + 1) return ROOF;
    if (z === 0 || z === d - 1)
      return up % 2 === 1 && x % 2 ? upper + WINDOW : upper;
    return AIR;
  });
}

/** A round tower with a pointed hat. */
export const tower = (r: number, h: number, hat = ROOF): Piece => {
  const n = r * 2 + 1;
  const tip = r * 2 + 2;
  return piece(n, h + tip, n, (x, y, z) => {
    const far = Math.hypot(x - r, z - r);
    if (y >= h) return far <= r + 0.4 - (y - h) / 2 ? hat : AIR;
    if (far > r + 0.4) return AIR;
    if (far <= r - 0.9) return y % 5 === 4 ? TIMBER : AIR;
    if (z === 0 && x === r && y < 2) return AIR;
    return y % 5 === 2 && (x === r || z === r) ? GLASS : STONE;
  });
};

/**
 * The house over the gate, next to the Handwerkerhof: sandstone below with a
 * way through, and above it ochre between dark beams, leaning out over the
 * street.
 */
export const gatehouse = (): Piece =>
  piece(21, 23, 11, (left, y, z) => {
    // Seen from the street, x runs to the left.
    const x = 20 - left;
    const side = x === 0 || x === 20;
    const front = z === 0 || z === 10;
    // The roof. Its ridge runs along the street.
    if (y >= 16) {
      const up = y - 16;
      const deep = Math.min(z, 10 - z);
      if (deep < up) return AIR;
      if (deep === up || up === 5) return ROOF;
      return side ? (z === 5 || up === 2 ? BLACK : OCHRE) : AIR;
    }
    // The upper floor, one cell further out than the wall below.
    if (y >= 10) {
      if (y === 10) return BLACK;
      if (!side && !front) return AIR;
      const post = side ? z % 5 === 0 : x % 4 === 0;
      if (y === 15 || post) return BLACK;
      if (y === 12 || y === 13) return (x + z) % 4 === 2 ? GLASS : OCHRE;
      // A beam leans against every second post.
      return y === 11 && (x + z) % 8 === 1 ? BLACK : OCHRE;
    }
    // The ends of the beams that carry it.
    if (z === 0) return y === 9 && x % 2 === 0 ? BLACK : AIR;
    // The way through, round at the top.
    const from = Math.abs(x - 5);
    if (from < (y < 5 ? 4 : y === 5 ? 3 : y === 6 ? 2 : 0)) return AIR;
    if (x < 11) return STONE;
    if (!side && z !== 1 && z !== 10) return AIR;
    // And a bay of beams in the middle of the stone.
    if (z === 1 && x > 11 && x < 19 && y > 0) {
      if (x % 2 === 0 || y === 1 || y === 5 || y === 9) return BLACK;
      return y === 3 || y === 7 || y === 8 ? GLASS : OCHRE;
    }
    return STONE;
  });

/** One of the four fat towers of the wall: as wide as it likes, and round. */
export const keep = (): Piece =>
  piece(17, 28, 17, (x, y, z) => {
    const far = Math.hypot(x - 8, z - 8);
    // A flat hat that stands out, a lantern on top, and a tip.
    if (y >= 20) {
      const up = y - 20;
      if (up < 3) return far <= 8.4 - up * 2.4 ? BLACK : AIR;
      if (up < 5) return far < 1.5 ? (up === 4 ? COPPER : STONE) : AIR;
      return far < 0.5 ? COPPER : AIR;
    }
    const r = y === 13 || y === 16 ? 7.9 : 7.3;
    if (far > r) return AIR;
    if (far < 6.1) return y % 6 === 5 || y === 19 ? TIMBER : AIR;
    if (z < 3 && x === 8 && y < 2) return AIR;
    // Small openings all around, right under the hat.
    if (y === 18 && (x + z) % 2) return BLACK;
    return y === 9 && (x === 8 || z === 8) ? GLASS : STONE;
  });

/** A long nave with a steep roof and two towers in front. */
export const church = (long = 40, rose = 2.2, frame = STONE): Piece =>
  piece(17, 40, long, (x, y, z) => {
    if (z < 7) {
      const t = x < 7 ? x : x > 9 ? x - 10 : -1;
      if (t < 0) {
        // The front between the towers, with a door and a round window.
        if (z !== 3 || y > 15) return AIR;
        if (y < 4) return AIR;
        const far = Math.hypot(x - 8, y - 9);
        return far < rose ? GLASS : far < rose + 1 ? frame : STONE;
      }
      const edge = t === 0 || t === 6 || z === 0 || z === 6;
      if (y < 26) {
        if (!edge) return y % 8 === 7 ? TIMBER : AIR;
        const slot = (t === 3 || z === 3) && y % 8 > 3 && y > 8;
        return slot ? GLASS : STONE;
      }
      const far = Math.max(Math.abs(t - 3), Math.abs(z - 3));
      return far <= 3 - (y - 26) / 4 ? COPPER : AIR;
    }
    const left = Math.min(x, 16 - x);
    if (y < 13) {
      if (x % 16 && z !== long - 1) return AIR;
      const slot = z !== long - 1 ? z % 4 === 1 : x % 4 === 2;
      return slot && y > 2 && y < 11 ? GLASS : STONE;
    }
    const up = Math.max(0, (y - 13) >> 0);
    if (up > 9 || left < up) return AIR;
    if (left <= up + 1) return ROOF;
    return z === long - 1 ? STONE : AIR;
  });

/** A round tree, as they stand along streets. */
export const tree = (h: number): Piece =>
  piece(5, h, 5, (x, y, z) =>
    x === 2 && z === 2 && y < h - 2
      ? WOOD
      : Math.hypot(x - 2, y - h + 2.6, z - 2) < 2.4
        ? LEAF
        : AIR,
  );

/** What the lifter knows from the town. */
export const ALL_PIECES: typeof PIECES = [
  ...PIECES.filter((p) => p.name !== "House"),
  { name: "Old house", piece: house(9, 11, 2, CREAM, TIMBER) },
  { name: "Tower", piece: tower(4, 20) },
  { name: "Gatehouse", piece: gatehouse() },
  { name: "Fat tower", piece: keep() },
  { name: "Tree", piece: tree(6) },
];

interface Block {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/** A building with its own place in the town. */
export interface Sight {
  piece: Piece;
  x: number;
  z: number;
  /** Its floor. Without one it stands as high as the street in front of it. */
  y?: number;
  street?: [number, number];
  /** Over water only the lowest layer reaches down. */
  over?: boolean;
}

/** Hands to build with, before there is anybody. */
export function builder(cells: Uint8Array, high: Uint8Array) {
  const ground = (x: number, z: number) => high[x + NX * z];
  const set = (x: number, y: number, z: number, m: number) => {
    if (x >= 0 && z >= 0 && y > 0 && x < NX && y < NY && z < NZ)
      cells[at(x, y, z)] = m;
  };
  const put = (p: Piece, x: number, y: number, z: number) => {
    for (let k = 0; k < p.d; k++)
      for (let i = 0; i < p.w; i++) {
        let solid = false;
        for (let j = 0; j < p.h; j++)
          if (p.cells[i + p.w * (j + p.h * k)]) solid = true;
        if (!solid) continue;
        const g = ground(x + i, z + k);
        // Steps of stone on the low side, a cutting on the high side.
        for (let j = g; j < y; j++) set(x + i, j, z + k, STONE);
        for (let j = y; j < Math.max(g, y + p.h); j++) set(x + i, j, z + k, 0);
        for (let j = 0; j < p.h; j++) {
          const m = p.cells[i + p.w * (j + p.h * k)];
          if (m) set(x + i, y + j, z + k, m);
        }
      }
  };
  return { ground, set, put };
}

/** Streets first, then houses along them, then the wall around it all. */
export function town(
  cells: Uint8Array,
  high: Uint8Array,
  hash: Dice,
  seed: number,
  /** Without them it is the town as it stood on the first day. */
  sights: Sight[] | null,
) {
  const { ground, set, put } = builder(cells, high);
  const castle = (x: number, z: number) =>
    Math.hypot(x - CASTLE.x, z - CASTLE.z);
  /** One cell of street. Over the river it is a bridge. */
  const pave = (x: number, z: number) => {
    let g = ground(x, z);
    if (g >= LAKE + 4) return set(x, g - 1, z, ROAD);
    const deep = g < LAKE;
    const pier = deep && (x % 10 < 2 || z % 10 < 2) && (x + z) % 3 < 2;
    for (let y = g; y < LAKE + 3; y++)
      if (!deep || pier || y === LAKE + 2) set(x, y, z, STONE);
    set(x, LAKE + 3, z, ROAD);
    g = LAKE + 4;
    high[x + NX * z] = g;
  };

  // The streets that cross the whole town, and the block with the church.
  const X = [348, 400, 474, 566];
  const Z = [48, 142, 186, 284];
  const W = 4;
  const blocks: Block[] = [];
  const split = (b: Block, depth: number) => {
    const w = b.x1 - b.x0;
    const d = b.z1 - b.z0;
    const t = 0.42 + hash(b.x0, b.z0, seed + depth) * 0.16;
    if (w > 46 && w >= d) {
      const m = Math.round(b.x0 + w * t);
      split({ ...b, x1: m }, depth + 1);
      split({ ...b, x0: m + W }, depth + 1);
      for (let z = b.z0; z < b.z1; z++)
        for (let x = m; x < m + W; x++) street(x, z, 0.95);
    } else if (d > 46) {
      const m = Math.round(b.z0 + d * t);
      split({ ...b, z1: m }, depth + 1);
      split({ ...b, z0: m + W }, depth + 1);
      for (let x = b.x0; x < b.x1; x++)
        for (let z = m; z < m + W; z++) street(x, z, 0.95);
    } else blocks.push(b);
  };
  const roads: Array<[number, number]> = [];
  const mark = new Uint8Array(NX * NZ);
  const street = (x: number, z: number, most: number) => {
    if (x < 0 || z < 0 || x >= NX || z >= NZ || mark[x + NX * z]) return;
    if (out(x, z) > most || castle(x, z) < 23) return;
    mark[x + NX * z] = 1;
    roads.push([x, z]);
  };
  for (const x0 of X.slice(1, 3))
    for (let z = 0; z < NZ; z++)
      for (let i = 0; i < W; i++) street(x0 + i, z, 1.04);
  for (const z0 of Z.slice(1, 3))
    for (let x = 0; x < NX; x++)
      for (let i = 0; i < W; i++) street(x, z0 + i, 1.04);
  for (let i = 0; i < 3; i++)
    for (let k = 0; k < 3; k++)
      if (i !== 1 || k !== 1)
        split(
          {
            x0: X[i] + (i ? W : 0),
            x1: X[i + 1],
            z0: Z[k] + (k ? W : 0),
            z1: Z[k + 1],
          },
          1,
        );
  // A lane inside the wall, the market, and the way to the village.
  for (let z = 0; z < NZ; z++)
    for (let x = OLD; x < NX; x++) {
      const o = out(x, z);
      if (o > 0.925 && o < 0.965) street(x, z, 1);
      if (x >= 404 && x < 474 && z >= 146 && z < 186) street(x, z, 1);
    }
  for (let x = 214; x < 362; x++) {
    const z = Math.round(186 + 33 * step(330, 262, x));
    for (let i = 0; i < W; i++)
      if (
        ground(x, z + i) > LAKE + 1 &&
        cells[at(x, ground(x, z + i), z + i)] === 0
      )
        if (!mark[x + NX * (z + i)]) {
          mark[x + NX * (z + i)] = 1;
          roads.push([x, z + i]);
        }
  }
  roads.forEach(([x, z]) => pave(x, z));

  // Houses along the edges of every block, gardens in the middle.
  const taken = new Uint8Array(NX * NZ);
  const free = (x: number, z: number, w: number, d: number) => {
    let lo = NY;
    let hi = 0;
    for (let k = -1; k <= d; k++)
      for (let i = -1; i <= w; i++) {
        const q = x + i + NX * (z + k);
        const own = i >= 0 && k >= 0 && i < w && k < d;
        if (own ? taken[q] || mark[q] : taken[q]) return false;
        if (out(x + i, z + k) > 0.92 || castle(x + i, z + k) < 24) return false;
        lo = Math.min(lo, high[q]);
        hi = Math.max(hi, high[q]);
      }
    return lo > LAKE + 1 && hi - lo < 9;
  };
  const claim = (x: number, z: number, w: number, d: number) => {
    for (let k = 0; k < d; k++)
      for (let i = 0; i < w; i++) taken[x + i + NX * (z + k)] = 1;
  };
  const colours = [CREAM, OCHRE, ROSE, SAGE, CREAM, OCHRE];
  const one = (x: number, z: number, long: number, side: number) => {
    const dice = (k: number) => hash(x, z, seed + 40 + side * 10 + k);
    const w = 7 + Math.floor(dice(0) * 2) * 2;
    if (w > long) return 0;
    const d = 9 + Math.floor(dice(1) * 3);
    const wall = colours[Math.floor(dice(2) * colours.length)];
    const p = house(
      w,
      d,
      1 + Math.floor(dice(3) * 2.6),
      wall,
      dice(4) < 0.45 ? TIMBER : wall,
    );
    // The front looks at the street, on whichever side that is.
    const q = [p, turned(p), turned(turned(p)), turned(turned(turned(p)))][
      side
    ];
    const px = side === 1 ? x - q.w : x;
    const pz = side === 2 ? z - q.d : z;
    if (!free(px, pz, q.w, q.d)) return 2;
    const front = [
      [px + (q.w >> 1), pz - 1],
      [px + q.w, pz + (q.d >> 1)],
      [px + (q.w >> 1), pz + q.d],
      [px - 1, pz + (q.d >> 1)],
    ][side];
    put(q, px, ground(front[0], front[1]), pz);
    claim(px, pz, q.w, q.d);
    return w + 1;
  };
  sights?.forEach((s) => claim(s.x, s.z, s.piece.w, s.piece.d));
  blocks.forEach((b) => {
    for (let x = b.x0; x < b.x1; ) x += one(x, b.z0, b.x1 - x, 0) || 99;
    for (let x = b.x0; x < b.x1; ) x += one(x, b.z1, b.x1 - x, 2) || 99;
    for (let z = b.z0; z < b.z1; ) z += one(b.x1, z, b.z1 - z, 1) || 99;
    for (let z = b.z0; z < b.z1; ) z += one(b.x0, z, b.z1 - z, 3) || 99;
  });

  // The church looks across the market, where a fountain stands.
  put(turned(church()), 405, ground(446, 164), 156);
  const f = ground(460, 164);
  if (!sights) {
    for (let b = -3; b <= 3; b++)
      for (let a = -3; a <= 3; a++) {
        const r = Math.hypot(a, b);
        if (r > 3.3) continue;
        for (let y = ground(460 + a, 164 + b); y < f; y++)
          set(460 + a, y, 164 + b, STONE);
        set(460 + a, f, 164 + b, r > 2.2 || r < 0.5 ? STONE : WATER);
      }
    for (let y = 1; y < 4; y++) set(460, f + y, 164, y === 3 ? COPPER : STONE);
  }

  // Trees in the yards.
  for (let z = 50; z < 284; z += 4)
    for (let x = 352; x < 564; x += 4) {
      const g = ground(x, z);
      if (hash(x, z, seed + 70) > 0.5 || out(x, z) > 0.9) continue;
      let ok = g > LAKE + 1 && castle(x, z) > 24;
      for (let k = -2; k <= 2; k++)
        for (let i = -2; i <= 2; i++) {
          const q = x + i + NX * (z + k);
          if (taken[q] || mark[q]) ok = false;
        }
      if (!ok || cells[at(x, g - 1, z)] !== GRASS) continue;
      const r = 1.6 + hash(x, z, seed + 71) * 0.9;
      for (let j = -2; j <= 2; j++)
        for (let k = -2; k <= 2; k++)
          for (let i = -2; i <= 2; i++)
            if (Math.hypot(i, j, k) <= r && !cells[at(x + i, g + 4 + j, z + k)])
              set(x + i, g + 4 + j, z + k, LEAF);
      for (let j = 0; j < 4; j++) set(x, g + j, z, WOOD);
    }

  // The wall, with an arch wherever a street or the river goes through.
  for (let z = 40; z < 290; z++)
    for (let x = 350; x < 568; x++) {
      const o = out(x, z);
      if (o < 0.982 || o > 1.012) continue;
      const g = ground(x, z);
      const gate = mark[x + NX * z];
      const base = Math.max(g, LAKE + 1);
      const teeth = o > 0.998 && (x + z) % 4 < 2 ? 1 : 0;
      for (let y = gate || g < LAKE ? base + 4 : g; y < base + 7 + teeth; y++)
        set(x, y, z, STONE);
    }
  const small = tower(3, 11);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + 0.1;
    const x = Math.round(TOWN.x + Math.cos(a) * TOWN.rx) - 3;
    const z = Math.round(TOWN.z + Math.sin(a) * TOWN.rz) - 3;
    let ok = ground(x + 3, z + 3) > LAKE + 2;
    for (let k = -2; k < 9; k++)
      for (let j = -2; j < 9; j++) if (mark[x + j + NX * (z + k)]) ok = false;
    if (ok) put(small, x, ground(x + 3, z + 3), z);
  }

  // The castle: a ring, a hall and the round tower that sees everything.
  const { x: cx, z: cz } = CASTLE;
  for (let z = cz - 21; z <= cz + 21; z++)
    for (let x = cx - 21; x <= cx + 21; x++) {
      const r = castle(x, z);
      const g = ground(x, z);
      if (r < 18) set(x, g - 1, z, ROAD);
      if (r < 18 || r > 20.4) continue;
      const gate = z > cz && Math.abs(x - cx - 3) < 2.6;
      for (let y = gate ? g + 3 : g; y < 73 + ((x + z) % 4 < 2 ? 1 : 0); y++)
        set(x, y, z, STONE);
    }
  // The way up to it.
  for (let z = cz + 17; z < cz + 27; z++)
    for (let x = cx + 1; x < cx + 6; x++) set(x, ground(x, z) - 1, z, ROAD);
  if (!sights) put(tower(4, 17), cx - 13, ground(cx - 9, cz), cz - 7);
  put(house(11, 24, 2, STONE, OCHRE), cx + 3, ground(cx + 3, cz), cz - 13);
  put(house(9, 11, 1, STONE, TIMBER), cx - 12, ground(cx, cz), cz + 4);

  sights?.forEach(({ piece: p, x, z, y, street, over }) => {
    if (!over) return put(p, x, y ?? ground(...street!), z);
    for (let k = 0; k < p.d; k++)
      for (let i = 0; i < p.w; i++) {
        // Its feet go down to the bed of the river.
        if (p.cells[i + p.w * p.h * k])
          for (let j = ground(x + i, z + k); j < y!; j++)
            set(x + i, j, z + k, STONE);
        for (let j = 0; j < p.h; j++) {
          const m = p.cells[i + p.w * (j + p.h * k)];
          if (m || j > 3) set(x + i, y! + j, z + k, m);
        }
      }
  });

  // Somebody began to build outside the wall. It is yours to finish.
  const floor = PIECES[0].piece;
  const y0 = ground(300, 168);
  for (let i = 0; i < 3; i++) put(floor, 293, y0 + i * floor.h, 160);
  for (let z = 158; z < 176; z++)
    for (let x = 291; x < 309; x++)
      if (ground(x, z) === y0 && !cells[at(x, y0, z)])
        set(x, y0 - 1, z, CONCRETE);
}
