import {
  AIR,
  BLUE,
  CONCRETE,
  COPPER,
  CREAM,
  GLASS,
  GRASS,
  LAMP,
  LEAF,
  NY,
  OCHRE,
  type Piece,
  piece,
  ROAD,
  ROOF,
  ROSE,
  SAGE,
  SOIL,
  STEEL,
  STONE,
  TIMBER,
  turned,
  WATER,
} from "../engine/matter";
import { train } from "./campus";
import {
  builder,
  CASTLE,
  church,
  house,
  LAKE,
  MARKET,
  type Sight,
  tree,
} from "./town";

/*
 * What makes the city this one and no other, as large as it is: one cell is
 * two metres. Small models, from pictures and love, not from plans.
 */
const west = (p: Piece) => turned(turned(turned(p)));
const round = (x: number, z: number) => Math.hypot(x, z);

/** The Frauenkirche: a gable like stairs, and in it the clock with the men. */
const frauen = piece(13, 26, 27, (x, y, z) => {
  const a = Math.abs(x - 6);
  const door = !a && y < 3;
  // The porch, with a small choir on top and the clock in front of it.
  if (z < 4) {
    if (a > 2) return AIR;
    if (y > 10) return AIR;
    if (y === 6 || y === 10) return z === 3 || a === 2 || !z ? CREAM : STONE;
    if (y > 6) {
      if (!z) return AIR;
      if (z === 1 && round(x - 6, y - 8) < 1.3)
        return a || y !== 8 ? BLUE : OCHRE;
      return a === 2 || z === 1 ? STONE : AIR;
    }
    if (door || (z && a < 2)) return AIR;
    return !z && a < 2 ? (y < 4 ? AIR : STONE) : STONE;
  }
  const up = Math.max(0, y - 11);
  if (z === 4) {
    // Step by step to the top, each with a little point.
    const wide = 6 - Math.floor(up / 2);
    if (door || a > wide) return AIR;
    if (y > 24) return a ? AIR : COPPER;
    if (up && a === wide && up % 2 === 0) return CREAM;
    return up % 2 === 1 && a % 2 === 1 && a < wide ? GLASS : STONE;
  }
  const choir = z > 17;
  const half = choir ? 4 - Math.max(0, z - 24) : 6;
  if (a > half) return AIR;
  if (y < 11) {
    const edge = a === half || z === 26 || (choir && z > 23 && a === half);
    if (!edge) return y === 0 && z % 5 === 0 && a === 3 ? LAMP : AIR;
    return z % 3 === 1 && y > 1 && y < 9 ? GLASS : STONE;
  }
  if (half - a < up - 1) return AIR;
  return half - a <= up ? ROOF : AIR;
});

/** The Schöner Brunnen: a church spire that forgot its church. */
const brunnen = piece(9, 11, 9, (x, y, z) => {
  const [a, b] = [x - 4, z - 4];
  const r = round(a, b);
  const bright = [ROSE, CREAM, BLUE, CREAM][(x + z * 3 + y) & 3];
  if (r > 4.3) return AIR;
  if (y === 0) return r > 3.3 || r < 1.6 ? STONE : WATER;
  // One post of the railing, for the golden ring.
  if (y === 1 && r > 3.3) return !a && b === 4 ? STONE : AIR;
  if (y < 4) return r < 1.6 ? (y % 2 ? bright : OCHRE) : AIR;
  if (y < 7) return r < 1.2 && (!a || !b) ? (y === 5 ? bright : OCHRE) : AIR;
  return r < 0.5 ? (y < 10 ? OCHRE : COPPER) : AIR;
});
/** Where the golden ring hangs in the railing. */
export const WISH = { x: MARKET.x + 0.5, z: MARKET.z + 5.2 };
/** And where the seven men come out at noon. */
export const NOON = { x: 479.4, y: 62, z: 166.5 };

/** The keep of the castle, round as its name says, with a way around it. */
const sinwell = piece(13, 27, 13, (x, y, z) => {
  const r = round(x - 6, z - 6);
  if (y === 18) return r < 6.2 ? TIMBER : AIR;
  if (y === 19 && r > 5.3 && r < 6.4) return (x + z) % 2 ? STONE : AIR;
  if (y > 18) {
    if (y < 21) return r < 3.4 && r > 2.3 ? STONE : AIR;
    return r < 5 - (y - 21) * 0.85 ? ROOF : AIR;
  }
  if (r > 4.4) return AIR;
  if (r < 3.4) return y % 5 === 4 ? TIMBER : AIR;
  return y % 5 === 2 && (x === 6 || z === 6) ? GLASS : STONE;
});
/** The Hospital of the Holy Spirit, with its feet in the river. */
const spital = piece(11, 19, 28, (x, y, z) => {
  const a = Math.abs(x - 5);
  const bay = Math.min(Math.abs(z - 8), Math.abs(z - 19));
  if (y < 4) {
    // Two arches, and what stands between them.
    const pier = z < 3 || z > 24 || Math.abs(z - 13.5) < 1;
    return pier || (y && bay > Math.sqrt(30 - y * y * 1.6)) ? STONE : AIR;
  }
  // A bay window with its own hat looks down the river.
  if (Math.abs(z - 13.5) < 2 && x > 7 && y < 15)
    return y > 12 ? (y === 13 || x === 9 ? ROOF : AIR) : y % 3 ? STONE : GLASS;
  if (a > 4) return AIR;
  if (y === 4) return STONE;
  if (y < 11) {
    const edge = a === 4 || z === 0 || z === 27;
    if (!edge) return y === 7 ? TIMBER : AIR;
    if (y === 5 && !a && !z) return AIR;
    return (y === 6 || y === 9) && z % 2 === 1 ? GLASS : y < 8 ? STONE : CREAM;
  }
  const up = y - 11;
  if (4 - a < up - 1) return AIR;
  return 4 - a <= up ? ROOF : z % 27 ? AIR : CREAM;
});
/** The Henkersteg: a wooden bridge under a roof. */
const steg = piece(4, 6, 16, (x, y, z) => {
  const side = x === 0 || x === 3;
  if (y === 0) return z % 7 < 2 ? STONE : AIR;
  if (y === 1) return TIMBER;
  if (y === 2) return side ? TIMBER : AIR;
  if (y === 3) return side && z % 3 === 0 ? TIMBER : AIR;
  return y === 4 ? ROOF : side ? AIR : ROOF;
});

export const SIGHTS: Sight[] = [
  { piece: west(frauen), x: 478, z: 160, street: [475, 166] },
  {
    piece: brunnen,
    x: MARKET.x - 4,
    z: MARKET.z - 4,
    street: [MARKET.x, MARKET.z],
  },
  // Its front looks west, along the street that ends here.
  { piece: west(church(32, 2.7, OCHRE)), x: 442, z: 239, street: [440, 247] },
  {
    piece: sinwell,
    x: CASTLE.x - 15,
    z: CASTLE.z - 9,
    street: [CASTLE.x - 9, CASTLE.z],
  },
  {
    piece: west(house(11, 11, 3, STONE, TIMBER)),
    x: 442,
    z: 111,
    street: [440, 116],
  },
  { piece: spital, x: 456, z: 199, y: LAKE + 1, over: true },
  { piece: steg, x: 414, z: 219, y: LAKE + 2, over: true },
];

// ── Fürth, the city next door ───────────────────────────────────────────────

export const FUERTH = { x0: 456, z0: 322, x1: 548, z1: 392, y: 46 };
/** From the south gate, with rails beside it: the first railway in Germany. */
const WAY = { x: 474, w: 9, z: 278 };
const step = (from: number, to: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const away = (x: number, z: number) => {
  const { x0, z0, x1, z1 } = FUERTH;
  const far = (a: number, b: number, c: number, d: number) =>
    round(Math.max(a - x, 0, x - c), Math.max(b - z, 0, z - d));
  return {
    city: far(x0, z0, x1, z1),
    way: far(WAY.x - 1, WAY.z + 6, WAY.x + WAY.w, z0),
  };
};
export function beside(x: number, z: number) {
  const { city, way } = away(x, z);
  return city < 3 || way < 3;
}
export function plain(x: number, z: number, h: number) {
  const { city, way } = away(x, z);
  h += (FUERTH.y - h) * step(9, 0, way);
  return h + (FUERTH.y - h) * step(14, 0, city);
}

/** The town hall. Its tower took a look at the one in Florence. */
const rathaus = piece(45, 30, 14, (x, y, z) => {
  const [a, b] = [Math.abs(x - 4), Math.abs(z - 4)];
  const r = Math.max(a, b);
  if (r <= 4 && y >= 17) {
    if (y === 17) return OCHRE;
    if (y === 18 && r === 4) return (x + z) % 2 ? AIR : OCHRE;
    if (y < 20 && r > 2) return AIR;
    if (y < 23) return a === 2 && b === 2 ? OCHRE : AIR;
    if (y === 23) return r < 4 ? OCHRE : AIR;
    if (y === 24 && r === 3) return (x + z) % 2 ? AIR : OCHRE;
    return y > 23 && r <= 2 - (y - 24) / 2 ? COPPER : AIR;
  }
  if (r <= 3) {
    if (r < 3) return y % 4 === 0 && y ? TIMBER : AIR;
    if (!z && !a && y < 3) return AIR;
    return y % 4 === 2 && (!a || !b) ? GLASS : OCHRE;
  }
  if (x < 6 || z < 3 || y > 12) return AIR;
  const wall = x === 6 || x === 44 || z === 3 || z === 13;
  if (y > 9) {
    // A cornice, and behind it a roof that hardly shows.
    const inside = Math.min(x - 6, 44 - x, z - 3, 13 - z);
    return y === 10
      ? wall
        ? CREAM
        : ROOF
      : inside >= (y - 10) * 2
        ? ROOF
        : AIR;
  }
  if (!wall) return y % 3 === 0 && y ? CONCRETE : AIR;
  if (z === 3 && Math.abs(x - 26) < 2 && y < 3) return AIR;
  const along = x === 6 || x === 44 ? z : x;
  return y % 3 && along % 3 === 1 ? GLASS : y % 3 === 0 && y ? CREAM : OCHRE;
});
const HALL = { x: 484, z: 346 };
/** The middle of the tower, on the ground and behind the battlements. */
const top = { x: HALL.x + 40.5, z: HALL.z + 9.5 };

export const CLIMBS = [
  {
    low: [top.x, FUERTH.y, HALL.z + 14.6],
    high: [top.x, FUERTH.y + 18, top.z + 3.1],
    name: "the tower",
  },
  {
    low: [CASTLE.x - 2.8, 67, CASTLE.z - 2.5],
    high: [CASTLE.x - 4.2, 86, CASTLE.z - 2.5],
    name: "the Sinwell Tower",
  },
] as Array<{
  low: [number, number, number];
  high: [number, number, number];
  name: string;
}>;

export function fuerth(cells: Uint8Array, high: Uint8Array) {
  const { ground, set, put } = builder(cells, high);
  const { y } = FUERTH;
  const pave = (x0: number, z0: number, w: number, d: number, m = ROAD) => {
    for (let z = z0; z < z0 + d; z++)
      for (let x = x0; x < x0 + w; x++) {
        const g = ground(x, z);
        set(x, g - 1, z, m);
        for (let j = g; j < g + 9 && z < FUERTH.z0; j++)
          if (cells[x + 576 * (j + NY * z)] === LEAF) set(x, j, z, AIR);
      }
  };
  // The way from the south gate, and the rails next to it.
  pave(WAY.x, WAY.z, 4, 362 - WAY.z);
  for (let z = WAY.z + 6; z < 344; z++)
    for (const x of [480, 482]) set(x, ground(x, z) - 1, z, STEEL);
  put(train, 479, y, 326);
  pave(458, 361, 90, 4);
  pave(484, 360, 45, 12);
  pave(470, 372, 78, 1);
  put(turned(turned(rathaus)), HALL.x, y, HALL.z);

  // Sandstone along the square, with the long side to the street.
  const coats = [OCHRE, CREAM, ROSE, OCHRE, SAGE, CREAM];
  coats.forEach((c, i) =>
    put(turned(house(9, 12, 3 - (i % 2), c)), 470 + i * 13, y, 374),
  );
  [328, 342].forEach((z, i) =>
    put(turned(house(9, 12, 2 + i, coats[i + 1])), 460, y, z),
  );
  put(west(house(9, 11, 2, CREAM)), 534, y, 348);

  // The park: a pond, roses, benches, and as many trees as there is room for.
  const pond = { x: 516, z: 332 };
  for (let z = FUERTH.z0; z < 345; z++)
    for (let x = 488; x < 548; x++) {
      const r = round((x - pond.x) / 11, (z - pond.z) / 6);
      if (r < 1) {
        set(x, y - 1, z, WATER);
        set(x, y - 2, z, WATER);
        set(x, y - 3, z, SOIL);
      } else if (r < 1.18) set(x, y - 1, z, STONE);
      else if (r < 1.55) set(x, y - 1, z, ROAD);
      else if (
        Math.abs(x - 516) > 20 &&
        Math.abs(x - 516) < 27 &&
        Math.abs(z - 332) < 7
      )
        set(
          x,
          y - 1,
          z,
          (z & 1) + (x % 7 === 0 ? 2 : 0)
            ? GRASS
            : [ROSE, CREAM, ROSE, OCHRE][x & 3],
        );
    }
  for (let j = 0; j < 4; j++) set(pond.x, y - 2 + j, pond.z, STONE);
  pave(514, 342, 4, 4);
  for (const [x, z] of [
    [505, 341],
    [525, 341],
    [505, 322],
    [525, 322],
  ])
    for (let i = 0; i < 3; i++) set(x + i, y, z, TIMBER);
  for (const [x, z] of [
    [489, 323],
    [497, 326],
    [499, 338],
    [532, 338],
    [534, 325],
    [545, 323],
    [545, 340],
    [540, 332],
    [488, 336],
    [462, 366],
    [462, 380],
    [544, 368],
    [544, 382],
  ])
    put(tree(6 + (x % 3)), x - 2, y, z - 2);
}
