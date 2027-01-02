import { NX, NZ } from "../engine/matter";
import { noise, valley } from "./land";

/**
 * The whole world in one place: where every land and every city lies, and the
 * rivers and roads between them. All of it counts in cells from the corner of
 * the town, with z to the south. Nothing in here draws anything.
 *
 * The cities lie where they lay in the first city of this game. Their distances
 * there, divided by the size of one land, fall on this grid.
 */

/** Count on when anything in here or in tile.ts looks different than before. */
export const WORLD = 1;
/** As high as the country lies: the first free cell. */
export const FLAT = 40;
/** So high stands the water of rivers, and of canals. */
export const LEVEL = 39;
export const CANAL = 37;
export const BED = 34;

export type Spot = [x: number, z: number];

/** Where the corner of a tile lies. */
export const corner = (c: number, r: number): Spot => [c * NX, r * NZ];
const middle = (c: number, r: number): Spot => [
  c * NX + NX / 2,
  r * NZ + NZ / 2,
];

/** Lands that somebody made by hand. Each fills one tile. */
export const HOMES = {
  town: { c: 0, r: 0 },
  works: { c: 0, r: 2 },
} as const;
export type Home = keyof typeof HOMES;
export const homeAt = (c: number, r: number) =>
  (Object.keys(HOMES) as Home[]).find(
    (k) => HOMES[k].c === c && HOMES[k].r === r,
  );

export type Style = "old" | "stone" | "garden" | "blocks" | "brick";
export interface District {
  /** The file in public/maps. */
  id: string;
  name: string;
  at: Spot;
  style: Style;
  /** As far as it reaches, seen from its middle. */
  reach: [west: number, north: number, east: number, south: number];
}
export const DISTRICTS: District[] = [
  {
    id: "fuerth",
    name: "Fürth",
    at: middle(-1, -1),
    style: "stone",
    reach: [-228, -268, 298, 296],
  },
  {
    id: "nuernberg",
    name: "Nuremberg, old town",
    at: middle(1, -1),
    style: "old",
    reach: [-418, -263, 324, 262],
  },
  {
    id: "aufsessplatz",
    name: "Aufseßplatz",
    at: middle(1, 0),
    style: "brick",
    reach: [-143, -119, 190, 145],
  },
  {
    id: "erlangen",
    name: "Erlangen",
    at: middle(0, -3),
    style: "garden",
    reach: [-274, -269, 257, 345],
  },
  {
    id: "berlin",
    name: "Berlin",
    at: middle(2, -4),
    style: "blocks",
    reach: [-282, -279, 343, 281],
  },
];

/** Squares of real cities, in cells from the middle of their map. */
export const SQUARES: Record<
  string,
  Array<[number, number, number, number]>
> = {
  nuernberg: [
    [-19, -31, 22, 9],
    [-52, 104, -30, 122],
  ],
  fuerth: [
    [-92, -146, -74, -124],
    [-14, -40, 12, -22],
  ],
  aufsessplatz: [[-8, -30, 24, 24]],
  berlin: [
    [-68, 196, -40, 246],
    [14, 62, 40, 100],
  ],
};

export interface River {
  name: string;
  half: number;
  pts: Spot[];
}
export const RIVERS: River[] = [
  {
    // From the hills through the old town, past Fürth, and north to Erlangen.
    name: "Pegnitz",
    half: 6,
    pts: [
      [1500, -60],
      [1320, -120],
      [1200, -130],
      [1100, -152],
      [984, -177],
      [929, -172],
      [894, -170],
      [839, -177],
      [759, -177],
      [724, -202],
      [692, -207],
      [639, -212],
      [560, -262],
      [430, -330],
      [280, -372],
      [110, -440],
      [-50, -478],
      [-200, -494],
      [-400, -522],
      [-500, -566],
      [-520, -700],
      [-420, -880],
      [-190, -1040],
      [-90, -1180],
      [-70, -1400],
      [-130, -1640],
      [-60, -1900],
      [-120, -2300],
    ],
  },
  {
    name: "Spree",
    half: 9,
    pts: [
      [2300, -1250],
      [2060, -1340],
      [1880, -1380],
      [1775, -1470],
      [1778, -1570],
      [1735, -1684],
      [1650, -1789],
      [1500, -1859],
      [1371, -1878],
      [1200, -1838],
      [1120, -1822],
      [980, -1800],
      [850, -1850],
      [760, -1990],
      [700, -2300],
    ],
  },
  {
    name: "Kupfergraben",
    half: 5,
    pts: [
      [1515, -1850],
      [1542, -1754],
      [1566, -1705],
      [1590, -1654],
      [1604, -1608],
      [1630, -1549],
      [1646, -1510],
      [1690, -1459],
      [1775, -1440],
    ],
  },
  {
    // What leaves the town in the south, on its way to the harbour.
    name: "Rednitz",
    half: 15,
    pts: [
      [30, 462],
      [34, 500],
      [52, 580],
      [84, 680],
      [107, 770],
      [107, 866],
    ],
  },
  {
    name: "Pegnitz",
    half: 9,
    pts: [
      [386, 462],
      [378, 540],
      [330, 620],
      [230, 690],
      [150, 730],
      [107, 790],
    ],
  },
  {
    name: "Danube",
    half: 34,
    pts: [
      [-2600, 2210],
      [-1500, 2130],
      [-700, 2190],
      [100, 2090],
      [900, 2160],
      [1800, 2080],
      [3000, 2180],
    ],
  },
];
/** Straight, between two walls, as deep as the harbour. */
export const CANALS: Array<{ x0: number; x1: number; z0: number; z1: number }> =
  [
    { x0: 96, x1: 118, z0: 866, z1: 2 * NZ },
    { x0: 96, x1: 118, z0: 3 * NZ, z1: 2092 },
  ];
/** Two gates, and the water between them goes up or down. */
export const LOCKS: Array<{ x0: number; x1: number; z: number; long: number }> =
  [{ x0: 96, x1: 118, z: 866, long: 26 }];

export interface Lake {
  name: string;
  x: number;
  z: number;
  rx: number;
  rz: number;
}
export const LAKES: Lake[] = [
  { name: "Dutzendteich", x: 644, z: 240, rx: 42, rz: 30 },
  { name: "Wöhrder See", x: 1150, z: -140, rx: 62, rz: 17 },
  { name: "Wannsee", x: 800, z: -1905, rx: 70, rz: 90 },
  { name: "Müggelsee", x: 2040, z: -1330, rx: 110, rz: 60 },
  { name: "Brombachsee", x: -420, z: 1180, rx: 150, rz: 74 },
];

export type Kind = "bahn" | "road" | "main" | "side" | "alley";
export interface Way {
  name: string;
  kind: Kind;
  /** Half of the asphalt, in cells. */
  half: number;
  pts: Spot[];
}
const way = (name: string, kind: "bahn" | "road", ...pts: Spot[]): Way => ({
  name,
  kind,
  half: kind === "bahn" ? 7 : 3.5,
  pts,
});
/** Where a road crosses one of these it gets a way across, not a lower speed. */
export const WAYS: Way[] = [
  way(
    "Fürther Straße",
    "road",
    [214, 222],
    [170, 222],
    [110, 224],
    [40, 222],
    [0, 221],
    [-46, 210],
    [-88, 172],
    [-112, 110],
    [-125, 13],
  ),
  way(
    "Bogenstraße",
    "road",
    [562, 188],
    [590, 188],
    [640, 186],
    [690, 186],
    [723, 183],
  ),
  way(
    "Bahnhofstraße",
    "road",
    [914, 124],
    [926, 84],
    [980, 50],
    [1040, 28],
    [1070, -3],
  ),
  way(
    "Münchener Straße",
    "road",
    [458, 365],
    [462, 384],
    [463, 430],
    [463, 520],
    [470, 620],
    [466, 720],
    [462, 840],
    [462, 948],
  ),
  way(
    "A 73",
    "bahn",
    [20, 1148],
    [-40, 1146],
    [-104, 1118],
    [-130, 1040],
    [-126, 900],
    [-150, 760],
    [-176, 620],
    [-180, 480],
    [-166, 340],
    [-130, 240],
    [-80, 120],
    [-58, 0],
    [-52, -140],
    [-50, -300],
    [-48, -440],
    [-20, -580],
    [60, -690],
    [180, -760],
    [330, -796],
    [448, -818],
  ),
  way("Erlanger Straße", "road", [4, -404], [-16, -406], [-46, -407]),
  way(
    "B 4",
    "road",
    [706, -486],
    [700, -540],
    [668, -610],
    [610, -690],
    [540, -760],
    [486, -806],
    [448, -818],
  ),
  way(
    "A 9",
    "bahn",
    [1083, -492],
    [1092, -540],
    [1130, -640],
    [1190, -760],
    [1210, -900],
    [1250, -1040],
    [1300, -1160],
    [1306, -1270],
    [1297, -1356],
  ),
  way(
    "B 2",
    "road",
    [542, -1396],
    [556, -1460],
    [620, -1540],
    [740, -1580],
    [880, -1560],
    [1010, -1580],
    [1100, -1572],
    [1172, -1563],
  ),
  way(
    "Regensburger Straße",
    "road",
    [819, 319],
    [806, 360],
    [786, 470],
    [800, 620],
    [770, 780],
    [722, 940],
    [690, 1060],
    [640, 1130],
    [590, 1148],
    [555, 1148],
  ),
];

export interface Village {
  name: string;
  /** Along this road, from so many cells on, so long. */
  way: string;
  from: number;
  long: number;
  style: Style;
  church?: boolean;
}
export const VILLAGES: Village[] = [
  {
    name: "Gostenhof",
    way: "Fürther Straße",
    from: 268,
    long: 92,
    style: "stone",
  },
  {
    name: "Kraftshof",
    way: "B 4",
    from: 128,
    long: 96,
    style: "old",
    church: true,
  },
  { name: "Tennenlohe", way: "B 4", from: 292, long: 70, style: "garden" },
  {
    name: "Eibach",
    way: "Münchener Straße",
    from: 236,
    long: 110,
    style: "garden",
    church: true,
  },
  {
    name: "Fischbach",
    way: "Regensburger Straße",
    from: 250,
    long: 96,
    style: "garden",
    church: true,
  },
  {
    name: "Bayreuth",
    way: "B 2",
    from: 120,
    long: 110,
    style: "stone",
    church: true,
  },
  {
    name: "Leipzig",
    way: "B 2",
    from: 372,
    long: 120,
    style: "blocks",
    church: true,
  },
];

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** From 0 to 1 between two values, without a corner. */
export const ease = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

/** What the country looks like there. Every number goes from 0 to 1. */
export const lowlands = (x: number, z: number) =>
  ease(430, 520, z) * ease(1700, 1500, z) * ease(1500, 1300, x);
export const pines = (x: number, z: number) =>
  Math.max(
    ease(-1180, -1320, z) * ease(560, 700, x),
    ease(1120, 1260, x) * ease(900, 760, z),
  );
/** The hills in the east. The road to Berlin goes over them. */
const jura = (x: number, z: number) =>
  ease(1120, 1340, x) * ease(-1330, -1120, z) * ease(300, -80, z);

/** How far outside of the town's own tile. */
const outside = (x: number, z: number) =>
  Math.hypot(Math.max(-x, 0, x - NX + 1), Math.max(-z, 0, z - NZ + 1));

/** How high the ground lies, before there were rivers or roads in it. */
export function height(x: number, z: number) {
  const out = outside(x, z);
  let h = FLAT;
  // The rock under the emperor's castle.
  const rock = (x - 786) ** 2 + (z + 446) ** 2;
  if (rock < 200 ** 2) h += 11 * Math.exp(-rock / (2 * 62 ** 2));
  const hilly = jura(x, z);
  if (hilly > 0)
    h +=
      hilly *
      (noise(x / 96, z / 96, 51) * 15 + noise(x / 34, z / 34, 52) * 5 - 3);
  if (out < 96) h += (valley(x, z) - h) * (1 - ease(0, 96, out));
  return h;
}

/** A line as smooth as if somebody had drawn it, a point every few cells. */
export function curve(pts: Spot[], step = 3): Spot[] {
  const all: Spot[] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [b, c] = [pts[i], pts[i + 1]];
    const a = pts[i - 1] ?? [2 * b[0] - c[0], 2 * b[1] - c[1]];
    const d = pts[i + 2] ?? [2 * c[0] - b[0], 2 * c[1] - b[1]];
    const long = Math.hypot(c[0] - b[0], c[1] - b[1]);
    // Near points pull less than far ones, or the line would make a loop.
    const pull = (p: Spot, q: Spot, r: Spot): Spot => {
      const n =
        long /
        (Math.hypot(q[0] - p[0], q[1] - p[1]) +
          Math.hypot(r[0] - q[0], r[1] - q[1]) || 1);
      return [(r[0] - p[0]) * n, (r[1] - p[1]) * n];
    };
    const [m0, m1] = [pull(a, b, c), pull(b, c, d)];
    const n = Math.max(1, Math.round(long / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const [t2, t3] = [t * t, t * t * t];
      const at = (j: 0 | 1) =>
        (2 * t3 - 3 * t2 + 1) * b[j] +
        (t3 - 2 * t2 + t) * m0[j] +
        (3 * t2 - 2 * t3) * c[j] +
        (t3 - t2) * m1[j];
      all.push([at(0), at(1)]);
    }
  }
  all.push(pts[pts.length - 1]);
  return all;
}

/** One road, step by step: where it runs, and how high. */
export interface Line {
  way: Way;
  x: Float32Array;
  z: Float32Array;
  y: Float32Array;
  /** How far it is from the start. */
  s: Float32Array;
  long: number;
  box: [x0: number, z0: number, x1: number, z1: number];
}
const boxOf = (pts: Spot[]): Line["box"] => {
  const b: Line["box"] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, z] of pts) {
    b[0] = Math.min(b[0], x);
    b[1] = Math.min(b[1], z);
    b[2] = Math.max(b[2], x);
    b[3] = Math.max(b[3], z);
  }
  return b;
};

const streams = RIVERS.map((r) => {
  const pts = curve(r.pts, 6);
  return { ...r, pts, box: boxOf(pts) };
});
/** How far it is to a piece of line, and how far along it. */
function beside(px: number, pz: number, a: Spot, b: Spot) {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const t = clamp(
    ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz || 1),
    0,
    1,
  );
  return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
}
/** So far from a river anybody still asks how far it is. */
const SHORE = 48;
/** All the water that can be anywhere near this box. */
export function waters(x0: number, z0: number, x1: number, z1: number) {
  // Sorted into squares, so that most places know at once there is none.
  const G = 32;
  const wide = Math.ceil((x1 - x0) / G) + 1;
  const deep = Math.ceil((z1 - z0) / G) + 1;
  interface Run {
    a: Spot;
    b: Spot;
    half: number;
  }
  const runs = new Map<number, Run[]>();
  const lakes = new Map<number, Lake[]>();
  const sort = <T>(
    into: Map<number, T[]>,
    what: T,
    [ax, az, bx, bz]: Line["box"],
    more: number,
  ) => {
    const m = more + SHORE;
    const from = (v: number) => Math.max(0, Math.floor(v / G));
    for (
      let j = from(az - m - z0);
      j <= Math.min(deep - 1, Math.floor((bz + m - z0) / G));
      j++
    )
      for (
        let i = from(ax - m - x0);
        i <= Math.min(wide - 1, Math.floor((bx + m - x0) / G));
        i++
      ) {
        const list = into.get(i + wide * j);
        if (list) list.push(what);
        else into.set(i + wide * j, [what]);
      }
  };
  for (const s of streams)
    for (let i = 0; i + 1 < s.pts.length; i++) {
      const [a, b] = [s.pts[i], s.pts[i + 1]];
      sort(runs, { a, b, half: s.half }, boxOf([a, b]), s.half);
    }
  for (const l of LAKES)
    sort(lakes, l, [l.x - l.rx, l.z - l.rz, l.x + l.rx, l.z + l.rz], 0);
  /** How far from the bank. Below 0 it is water. */
  return (x: number, z: number) => {
    const k = Math.floor((x - x0) / G) + wide * Math.floor((z - z0) / G);
    const near = runs.get(k);
    const ponds = lakes.get(k);
    if (!near && !ponds) return SHORE * 2;
    let far = SHORE * 2;
    if (near)
      for (const r of near) {
        // Most of them are further away than the nearest so far.
        if (Math.abs(x - r.a[0]) - r.half - 8 > far) continue;
        if (Math.abs(z - r.a[1]) - r.half - 8 > far) continue;
        far = Math.min(far, beside(x, z, r.a, r.b) - r.half);
      }
    if (ponds)
      for (const l of ponds) {
        const u = Math.hypot((x - l.x) / l.rx, (z - l.z) / l.rz);
        far = Math.min(far, (u - 1) * Math.min(l.rx, l.rz));
      }
    if (far < 40) far += (noise(x / 15, z / 15, 61) - 0.5) * 3;
    return far;
  };
}

/** Roads rise over every river, and never faster than this. */
const RISE = 1 / 8;
const BRIDGE = 43;
function draw(w: Way): Line {
  const pts = curve(w.pts, 3);
  const n = pts.length;
  const line: Line = {
    way: w,
    x: Float32Array.from(pts, (p) => p[0]),
    z: Float32Array.from(pts, (p) => p[1]),
    y: new Float32Array(n),
    s: new Float32Array(n),
    long: 0,
    box: boxOf(pts),
  };
  for (let i = 1; i < n; i++)
    line.s[i] =
      line.s[i - 1] +
      Math.hypot(line.x[i] - line.x[i - 1], line.z[i] - line.z[i - 1]);
  line.long = line.s[n - 1];
  const wet = waters(...line.box);
  const raw = Float32Array.from(pts, ([x, z]) => {
    const inTown = x >= 0 && z >= 0 && x < NX && z < NZ;
    const h = inTown ? valley(x, z) : height(x, z);
    return wet(x, z) < 2 || h < LEVEL + 1 ? Math.max(h, BRIDGE) : h;
  });
  // First level, then no step higher than a wheel can climb.
  const wide = 7;
  for (let i = 0; i < n; i++) {
    let sum = 0;
    let of = 0;
    for (let k = -wide; k <= wide; k++) {
      const v = raw[clamp(i + k, 0, n - 1)];
      sum += v * (wide + 1 - Math.abs(k));
      of += wide + 1 - Math.abs(k);
    }
    line.y[i] = Math.max(sum / of, raw[i] === BRIDGE ? BRIDGE : 0);
  }
  for (let i = 1; i < n; i++)
    line.y[i] = Math.max(
      line.y[i],
      line.y[i - 1] - (line.s[i] - line.s[i - 1]) * RISE,
    );
  for (let i = n - 2; i >= 0; i--)
    line.y[i] = Math.max(
      line.y[i],
      line.y[i + 1] - (line.s[i + 1] - line.s[i]) * RISE,
    );
  return line;
}
let lines: Line[] | null = null;
/** Every road between the cities. Drawn once, when somebody asks. */
export const roads = () => (lines ??= WAYS.map(draw));
