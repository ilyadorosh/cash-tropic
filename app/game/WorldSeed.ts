// Seed-based world generation + diff layers (UGC persistence)
//
// The world is stored as: seed -> procedural base, plus player edits as
// diffs on top. Same seed = same world. Players only ever persist the
// diff layer, which is tiny and shareable.

// ========== SEEDED RANDOMNESS ==========

export function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Rng {
  private nextFn: () => number;

  constructor(seed: string | number) {
    this.nextFn = mulberry32(typeof seed === "string" ? hashSeed(seed) : seed);
  }

  float(min = 0, max = 1): number {
    return min + this.nextFn() * (max - min);
  }

  int(min: number, max: number): number {
    return Math.floor(this.float(min, max + 1));
  }

  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.nextFn() * arr.length)];
  }

  chance(p: number): boolean {
    return this.nextFn() < p;
  }

  sign(): 1 | -1 {
    return this.nextFn() < 0.5 ? -1 : 1;
  }
}

export function randomSeedString(): string {
  const words = [
    "kaivos",
    "tropic",
    "hyper",
    "teserakt",
    "portal",
    "garden",
    "loop",
    "slice",
    "blob",
    "nexus",
    "orbit",
    "prism",
    "void",
    "echo",
    "flux",
  ];
  const rng = new Rng(Date.now() ^ Math.floor(Math.random() * 1e9));
  return `${rng.pick(words)}-${rng.pick(words)}-${rng.int(100, 999)}`;
}

// ========== WORLD SPEC TYPES ==========

export interface PlatformSpec {
  x: number;
  y: number;
  z: number;
  w: number;
  width: number;
  height: number;
  depth: number;
  wExtent: number;
  color: number;
  isRamp?: boolean;
  rampDir?: 0 | 1 | 2 | 3; // 0:+X 1:-X 2:+Z 3:-Z
}

export interface BuildingSpec {
  x: number;
  z: number;
  w: number;
  width: number;
  height: number;
  depth: number;
  wExtent: number;
  color: number;
}

export type RingTier = "tutorial" | "w" | "bonus";

export interface RingSpec {
  x: number;
  y: number;
  z: number;
  w: number;
  tier: RingTier;
}

export interface HypercubeSpec {
  x: number;
  y: number;
  z: number;
  w: number;
  size: number;
  wExtent: number;
  color: number;
}

export interface HypersphereSpec {
  x: number;
  y: number;
  z: number;
  w: number;
  radius: number;
  wExtent: number;
  color: number;
}

export interface PortalSpec {
  id: string;
  // Entrance
  x: number;
  y: number;
  z: number;
  w: number;
  // Exit
  tx: number;
  ty: number;
  tz: number;
  tw: number;
  radius: number;
  color: number;
}

export interface WorldSpec {
  seed: string;
  wPeriod: number; // W lives on a ring of this circumference
  wClamp: number; // Hard bound while wrap is still locked
  spawn: { x: number; y: number; z: number; w: number };
  platforms: PlatformSpec[];
  buildings: BuildingSpec[];
  rings: RingSpec[];
  hypercubes: HypercubeSpec[];
  hyperspheres: HypersphereSpec[];
  portals: PortalSpec[];
}

// ========== DISTRICTS ==========
// W is a ring (period 32). Districts sit at fixed W longitudes:
// Plaza 0, Azure +10, Rose -10, and Antipode on the seam (+16 == -16).
// The seam district is the topology payoff: reachable from BOTH W directions
// only once the ring unlocks.

interface District {
  name: string;
  w: number;
  cx: number; // XZ cluster center
  cz: number;
  spread: number;
  palette: number[];
}

const DISTRICTS: District[] = [
  {
    name: "Plaza",
    w: 0,
    cx: 0,
    cz: 0,
    spread: 28,
    palette: [0x226644, 0x228855, 0x00aa44, 0x00cc66],
  },
  {
    name: "Azure Reach",
    w: 10,
    cx: 45,
    cz: 0,
    spread: 22,
    palette: [0x2244aa, 0x2255bb, 0x0066ff, 0x0088ff],
  },
  {
    name: "Rose Ward",
    w: -10,
    cx: -45,
    cz: 0,
    spread: 22,
    palette: [0xaa2244, 0xbb2255, 0xff0066, 0xff0088],
  },
  {
    name: "Antipode",
    w: 16, // == -16 on the ring; the far side that is also the near side
    cx: 0,
    cz: -52,
    spread: 16,
    palette: [0xaa8800, 0xccaa00, 0xffcc33, 0x8844ff],
  },
];

// ========== WORLD GENERATOR ==========

export function generateWorld(seed: string): WorldSpec {
  const rng = new Rng(seed);

  const platforms: PlatformSpec[] = [];
  const buildings: BuildingSpec[] = [];
  const rings: RingSpec[] = [];
  const hypercubes: HypercubeSpec[] = [];
  const hyperspheres: HypersphereSpec[] = [];
  const portals: PortalSpec[] = [];

  // --- Spawn plaza (fixed anchor: every seed starts somewhere sane) ---
  platforms.push({
    x: 0,
    y: 0,
    z: 0,
    w: 0,
    width: 26,
    height: 1,
    depth: 26,
    wExtent: 4,
    color: 0x00aa44,
  });

  // --- District clusters ---
  for (const d of DISTRICTS) {
    const isPlaza = d.name === "Plaza";
    const isAntipode = d.name === "Antipode";

    // Platforms: stepping stones around the district center
    const platCount = isPlaza ? 5 : isAntipode ? 4 : 5;
    for (let i = 0; i < platCount; i++) {
      if (isPlaza && i === 0) continue; // spawn plaza already placed
      const px = d.cx + rng.float(-d.spread, d.spread);
      const pz = d.cz + rng.float(-d.spread, d.spread);
      const py = isPlaza ? rng.pick([0, 0, 3]) : rng.pick([0, 0, 3, 6]);
      const size = rng.float(9, 15);
      platforms.push({
        x: Math.round(px),
        y: py,
        z: Math.round(pz),
        w: d.w,
        width: size,
        height: 1,
        depth: size,
        wExtent: 3.5,
        color: rng.pick(d.palette),
      });
    }

    // One ramp per district for air time
    platforms.push({
      x: d.cx + rng.float(-12, 12),
      y: 0,
      z: d.cz + rng.float(-12, 12),
      w: d.w,
      width: 10,
      height: 6,
      depth: 16,
      wExtent: 3.5,
      color: rng.pick(d.palette),
      isRamp: true,
      rampDir: rng.pick([0, 1, 2, 3] as const),
    });

    // Buildings (they span W slices, so districts feel thick)
    const bCount = isPlaza ? 3 : isAntipode ? 2 : 3;
    for (let i = 0; i < bCount; i++) {
      let bx = d.cx + rng.float(-d.spread, d.spread);
      let bz = d.cz + rng.float(-d.spread, d.spread);
      if (isPlaza && Math.abs(bx) < 14 && Math.abs(bz) < 14) {
        // Never trap the spawn plaza
        bx = Math.sign(bx || 1) * 16;
        bz = Math.sign(bz || 1) * 16;
      }
      buildings.push({
        x: bx,
        z: bz,
        w: d.w + rng.float(-2, 2),
        width: rng.float(10, 16),
        height: rng.float(12, 26),
        depth: rng.float(10, 16),
        wExtent: rng.float(5, 8),
        color: rng.pick(d.palette),
      });
    }

    // A tesseract and a hypersphere per district
    hypercubes.push({
      x: d.cx + rng.float(-10, 10),
      y: rng.float(2, 8),
      z: d.cz + rng.float(-10, 10),
      w: d.w,
      size: rng.float(7, 11),
      wExtent: rng.float(5, 8),
      color: rng.pick(d.palette),
    });
    hyperspheres.push({
      x: d.cx + rng.float(-14, 14),
      y: rng.float(0, 4),
      z: d.cz + rng.float(-14, 14),
      w: d.w + rng.sign() * rng.float(0, 3),
      radius: rng.float(4, 6),
      wExtent: rng.float(6, 10),
      color: rng.pick(d.palette),
    });
  }

  // --- Rings ---
  // Tutorial rings: all at W=0, reachable with pure driving.
  const tutorialSpots: Array<[number, number, number]> = [
    [0, 3, 20],
    [18, 3, 0],
    [-18, 3, 0],
    [0, 3, -20],
    [12, 5, 14],
  ];
  for (const [x, y, z] of tutorialSpots) {
    rings.push({
      x: x + rng.float(-2, 2),
      y,
      z: z + rng.float(-2, 2),
      w: 0,
      tier: "tutorial",
    });
  }
  // W rings: parked deep in Azure/Rose W so you MUST steer into W.
  rings.push(
    { x: 45 + rng.float(-6, 6), y: 4, z: rng.float(-8, 8), w: 10, tier: "w" },
    { x: 40 + rng.float(-4, 4), y: 8, z: 18, w: 10, tier: "w" },
    { x: -45 + rng.float(-6, 6), y: 4, z: rng.float(-8, 8), w: -10, tier: "w" },
    { x: -40 + rng.float(-4, 4), y: 8, z: -18, w: -10, tier: "w" },
  );
  // Bonus rings on the Antipode seam — the reward for wrapping around.
  rings.push(
    {
      x: rng.float(-8, 8),
      y: 5,
      z: -52 + rng.float(-6, 6),
      w: 16,
      tier: "bonus",
    },
    {
      x: rng.float(-8, 8),
      y: 9,
      z: -46 + rng.float(-4, 4),
      w: 16,
      tier: "bonus",
    },
  );

  // --- Portals: shortcuts across the ring ---
  // Beating the ring on wheels is possible; portals are the elegant way.
  portals.push(
    {
      id: "plaza-azure",
      x: 0,
      y: 0.5,
      z: 30,
      w: 0,
      tx: 45,
      ty: 2,
      tz: 12,
      tw: 10,
      radius: 4,
      color: 0x00aaff,
    },
    {
      id: "plaza-rose",
      x: 0,
      y: 0.5,
      z: -30,
      w: 0,
      tx: -45,
      ty: 2,
      tz: -12,
      tw: -10,
      radius: 4,
      color: 0xff44aa,
    },
    {
      id: "azure-antipode",
      x: 52,
      y: 0.5,
      z: -18,
      w: 10,
      tx: 0,
      ty: 2,
      tz: -44,
      tw: 16,
      radius: 4,
      color: 0xffcc33,
    },
  );

  return {
    seed,
    wPeriod: 32,
    wClamp: 15,
    spawn: { x: 0, y: 2, z: 6, w: 0 },
    platforms,
    buildings,
    rings,
    hypercubes,
    hyperspheres,
    portals,
  };
}

// ========== MATERIAL TIERS (aesthetic progression) ==========

export interface MaterialTier {
  tier: number;
  name: string;
  colors: number[];
  emissive: number;
  unlockedAtLevel: number;
}

export const MATERIAL_TIERS: MaterialTier[] = [
  {
    tier: 0,
    name: "Scrap",
    colors: [0x8a8a7a, 0x9a8a6a, 0x6a7a8a, 0x7a6a5a],
    emissive: 0x000000,
    unlockedAtLevel: 0,
  },
  {
    tier: 1,
    name: "Neon",
    colors: [0x00ffaa, 0xff00aa, 0x00aaff, 0xffff00],
    emissive: 0x112211,
    unlockedAtLevel: 2,
  },
  {
    tier: 2,
    name: "Crystal",
    colors: [0x66eeff, 0xffaaff, 0xaaffaa, 0xaaaaff],
    emissive: 0x223344,
    unlockedAtLevel: 3,
  },
  {
    tier: 3,
    name: "Hyperchrome",
    colors: [0xffd700, 0xff6ec7, 0x7bf1a8, 0x54c8ff],
    emissive: 0x444433,
    unlockedAtLevel: 4,
  },
  {
    // Anomaly blocks take their hue from their W coordinate —
    // the block IS its position in the fourth dimension.
    tier: 4,
    name: "Anomaly",
    colors: [0xffffff], // placeholder; W-derived at placement time
    emissive: 0x444444,
    unlockedAtLevel: 5,
  },
];

export function anomalyColorForW(w: number, wPeriod: number): number {
  const hue = (((w / wPeriod) % 1) + 1) % 1;
  // HSL -> hex without pulling in three.js here
  const c = hslToHex(hue, 0.9, 0.6);
  return c;
}

function hslToHex(h: number, s: number, l: number): number {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)));
  };
  const r = Math.round(f(0) * 255);
  const g = Math.round(f(8) * 255);
  const b = Math.round(f(4) * 255);
  return (r << 16) | (g << 8) | b;
}

// ========== DIFF LAYER (player edits / UGC) ==========
//
// The server (or localStorage) never stores the world — it stores the seed
// once, then append-only edits. A beautiful structure someone spent hours on
// is a few hundred bytes. Players' taste is the compression codec.

export interface BlockSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  w: number;
  size: number;
  color: number;
  tier: number;
  author?: string;
}

export type WorldEdit =
  | { id: string; kind: "place"; block: BlockSpec; t: number }
  | { id: string; kind: "remove"; targetId: string; t: number };

export class DiffLayer {
  private edits: WorldEdit[] = [];

  apply(edit: WorldEdit): void {
    this.edits.push(edit);
  }

  get count(): number {
    return this.edits.length;
  }

  /** Fold the edit log into the current set of placed blocks. */
  materialize(): BlockSpec[] {
    const blocks = new Map<string, BlockSpec>();
    for (const edit of this.edits) {
      if (edit.kind === "place") {
        blocks.set(edit.block.id, edit.block);
      } else {
        blocks.delete(edit.targetId);
      }
    }
    return Array.from(blocks.values());
  }

  serialize(): string {
    return JSON.stringify({ v: 1, edits: this.edits });
  }

  static deserialize(json: string): DiffLayer {
    const layer = new DiffLayer();
    try {
      const data = JSON.parse(json);
      if (data && data.v === 1 && Array.isArray(data.edits)) {
        for (const edit of data.edits) {
          if (
            edit &&
            typeof edit.id === "string" &&
            (edit.kind === "place" || edit.kind === "remove")
          ) {
            layer.edits.push(edit as WorldEdit);
          }
        }
      }
    } catch {
      // Corrupt save -> start with an empty layer rather than crash.
    }
    return layer;
  }

  static storageKey(seed: string): string {
    return `kaivos-diffs:${seed}`;
  }

  static loadFromStorage(seed: string): DiffLayer {
    if (typeof window === "undefined") return new DiffLayer();
    const raw = window.localStorage.getItem(DiffLayer.storageKey(seed));
    return raw ? DiffLayer.deserialize(raw) : new DiffLayer();
  }

  saveToStorage(seed: string): void {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(DiffLayer.storageKey(seed), this.serialize());
    } catch {
      // Storage full or blocked; the session layer still works in memory.
    }
  }
}
