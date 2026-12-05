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
  /** Index into DISTRICTS / StyleDef.districts, so styles can recolor it. */
  district: number;
  shade: number;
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
  district: number;
  shade: number;
  /** The vault: a closed building whose ring is only reachable by phasing. */
  gate?: boolean;
}

export type RingTier = "tutorial" | "w" | "bonus" | "vault";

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
  district: number;
  shade: number;
}

export interface HypersphereSpec {
  x: number;
  y: number;
  z: number;
  w: number;
  radius: number;
  wExtent: number;
  color: number;
  district: number;
  shade: number;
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
    spread: 20,
    palette: [0xaa8800, 0xccaa00, 0xffcc33, 0x8844ff],
  },
];

// ========== WORLD GENERATOR (v2) ==========
// v2 places every objective first (rings, portals, the vault) and then
// rejection-samples scenery away from them, so no seed can wall in the
// spawn, swallow a ring or block a portal. Worlds from v1 seeds differ.

/** Scenery must stay out of these discs so it never hides an objective. */
interface KeepOut {
  x: number;
  z: number;
  /** Radius for solid scenery (buildings, platforms, ramps). */
  r: number;
  /** Smaller radius for see-through scenery (tesseracts, spheres). */
  rs: number;
}

function boxHitsDisc(
  x: number,
  z: number,
  hw: number,
  hd: number,
  cx: number,
  cz: number,
  r: number,
): boolean {
  const qx = Math.max(x - hw, Math.min(cx, x + hw));
  const qz = Math.max(z - hd, Math.min(cz, z + hd));
  const dx = cx - qx;
  const dz = cz - qz;
  return dx * dx + dz * dz < r * r;
}

function tryPlace<T>(
  attempts: number,
  make: () => T,
  ok: (candidate: T) => boolean,
): T | null {
  for (let i = 0; i < attempts; i++) {
    const candidate = make();
    if (ok(candidate)) return candidate;
  }
  return null;
}

export function generateWorld(seed: string): WorldSpec {
  const rng = new Rng(seed);

  const platforms: PlatformSpec[] = [];
  const buildings: BuildingSpec[] = [];
  const rings: RingSpec[] = [];
  const hypercubes: HypercubeSpec[] = [];
  const hyperspheres: HypersphereSpec[] = [];
  const portals: PortalSpec[] = [];
  const keepOuts: KeepOut[] = [];

  const keep = (x: number, z: number, r: number, rs = r * 0.55) =>
    keepOuts.push({ x, z, r, rs });
  // Keeps the straight line from the plaza to an objective free of scenery.
  const corridor = (x: number, z: number) => {
    const steps = Math.max(1, Math.round(Math.hypot(x, z) / 8));
    for (let i = 1; i < steps; i++) {
      keep((x * i) / steps, (z * i) / steps, 5, 3);
    }
  };
  const solidBlocked = (x: number, z: number, hw: number, hd: number) =>
    keepOuts.some((k) => boxHitsDisc(x, z, hw, hd, k.x, k.z, k.r));
  const softBlocked = (x: number, z: number, half: number) =>
    keepOuts.some((k) => boxHitsDisc(x, z, half, half, k.x, k.z, k.rs));
  const addRing = (
    x: number,
    y: number,
    z: number,
    w: number,
    tier: RingTier,
  ) => {
    rings.push({ x, y, z, w, tier });
    keep(x, z, tier === "tutorial" ? 7 : 8);
    corridor(x, z);
  };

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
    district: 0,
    shade: 2,
  });
  keep(0, 0, 16, 12);

  // --- Rings (anchors) ---
  // Tutorial rings: all at W=0, reachable by driving alone. The first one is
  // dead ahead of the spawn (the car starts facing -Z).
  const tutorialSpots: Array<[number, number, number]> = [
    [0, 3, -18],
    [18, 3, -2],
    [-18, 3, -2],
    [0, 3, 20],
    [12, 3, 14],
  ];
  for (const [x, y, z] of tutorialSpots) {
    addRing(x + rng.float(-2, 2), y, z + rng.float(-2, 2), 0, "tutorial");
  }
  // W rings: parked deep in Azure/Rose W so you MUST steer into W. Low enough
  // to collect from the ground.
  addRing(46 + rng.float(-4, 4), 3, -6 + rng.float(-4, 4), 10, "w");
  addRing(40 + rng.float(-4, 4), 3, 14 + rng.float(-3, 3), 10, "w");
  addRing(-46 + rng.float(-4, 4), 3, 6 + rng.float(-4, 4), -10, "w");
  addRing(-40 + rng.float(-4, 4), 3, -14 + rng.float(-3, 3), -10, "w");
  // Bonus rings on the Antipode seam: the reward for wrapping around.
  addRing(rng.float(-8, 8), 4, -52 + rng.float(-6, 6), 16, "bonus");
  addRing(rng.float(-8, 8), 5, -46 + rng.float(-4, 4), 16, "bonus");

  // --- The vault: "walls are local" ---
  // A closed gold building at W=0 whose ring sits at W=6.5. The walls are
  // solid near W=0 and dissolve once you slide far enough along W.
  buildings.push({
    x: 26,
    z: -26,
    w: 0,
    width: 14,
    height: 12,
    depth: 14,
    wExtent: 4.5,
    color: 0xffcc33,
    district: 3,
    shade: 2,
    gate: true,
  });
  rings.push({ x: 26, y: 3, z: -26, w: 6.5, tier: "vault" });
  keep(26, -26, 12);
  corridor(26, -26);

  // --- Portals: shortcuts across the ring ---
  // The first is straight ahead of the spawn so it is hard to miss.
  portals.push(
    {
      id: "plaza-azure",
      x: 0,
      y: 0.5,
      z: -28,
      w: 0,
      tx: 45,
      ty: 2,
      tz: 12,
      tw: 10,
      radius: 5,
      color: 0x00aaff,
    },
    {
      id: "plaza-rose",
      x: 0,
      y: 0.5,
      z: 28,
      w: 0,
      tx: -45,
      ty: 2,
      tz: -12,
      tw: -10,
      radius: 5,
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
      radius: 5,
      color: 0xffcc33,
    },
  );
  for (const p of portals) {
    keep(p.x, p.z, 9);
    keep(p.tx, p.tz, 9);
    corridor(p.x, p.z);
  }

  // --- District scenery, kept clear of every anchor above ---
  for (let di = 0; di < DISTRICTS.length; di++) {
    const d = DISTRICTS[di];
    const isPlaza = di === 0;
    const isAntipode = di === 3;
    const shadeOf = () => rng.int(0, 3);

    // Stepping stones around the district center (the plaza's own is placed)
    const platCount = isPlaza || isAntipode ? 4 : 5;
    for (let i = 0; i < platCount; i++) {
      const px = Math.round(d.cx + rng.float(-d.spread, d.spread));
      const pz = Math.round(d.cz + rng.float(-d.spread, d.spread));
      const py = isPlaza ? rng.pick([0, 0, 3]) : rng.pick([0, 0, 3, 6]);
      const size = rng.float(9, 15);
      const shade = shadeOf();
      if (solidBlocked(px, pz, size / 2, size / 2)) continue;
      platforms.push({
        x: px,
        y: py,
        z: pz,
        w: d.w,
        width: size,
        height: 1,
        depth: size,
        wExtent: 3.5,
        color: d.palette[shade],
        district: di,
        shade,
      });
    }

    // One ramp per district for air time. The plaza's sits outside the spawn.
    const ramp = tryPlace(
      24,
      () => {
        let x: number;
        let z: number;
        if (isPlaza) {
          const side = rng.sign();
          const along = rng.float(-30, 30);
          const out = side * rng.float(26, 34);
          const flip = rng.chance(0.5);
          x = flip ? out : along;
          z = flip ? along : out;
        } else {
          x = d.cx + rng.float(-d.spread, d.spread);
          z = d.cz + rng.float(-d.spread, d.spread);
        }
        return {
          x,
          z,
          dir: rng.pick([0, 1, 2, 3] as const),
          shade: shadeOf(),
        };
      },
      (c) => !solidBlocked(c.x, c.z, 5, 8),
    );
    if (ramp) {
      platforms.push({
        x: ramp.x,
        y: 0,
        z: ramp.z,
        w: d.w,
        width: 10,
        height: 6,
        depth: 16,
        wExtent: 3.5,
        color: d.palette[ramp.shade],
        district: di,
        shade: ramp.shade,
        isRamp: true,
        rampDir: ramp.dir,
      });
    }

    // Buildings (they span W slices, so districts feel thick)
    const bCount = isPlaza ? 3 : isAntipode ? 2 : 3;
    for (let i = 0; i < bCount; i++) {
      const b = tryPlace(
        24,
        (): BuildingSpec => {
          const shade = shadeOf();
          return {
            x: d.cx + rng.float(-d.spread, d.spread),
            z: d.cz + rng.float(-d.spread, d.spread),
            w: d.w + rng.float(-2, 2),
            width: rng.float(10, 16),
            height: rng.float(12, 26),
            depth: rng.float(10, 16),
            wExtent: rng.float(5, 8),
            color: d.palette[shade],
            district: di,
            shade,
          };
        },
        (c) =>
          !solidBlocked(c.x, c.z, c.width / 2, c.depth / 2) &&
          // Leave a lane between neighbours wide enough to drive through
          !buildings.some(
            (o) =>
              Math.abs(c.x - o.x) < (c.width + o.width) / 2 + 6 &&
              Math.abs(c.z - o.z) < (c.depth + o.depth) / 2 + 6,
          ),
      );
      if (b) buildings.push(b);
    }

    // A tesseract and a hypersphere per district
    const cube = tryPlace(
      10,
      (): HypercubeSpec => {
        const shade = shadeOf();
        return {
          x: d.cx + rng.float(-d.spread * 0.8, d.spread * 0.8),
          y: rng.float(2, 8),
          z: d.cz + rng.float(-d.spread * 0.8, d.spread * 0.8),
          w: d.w,
          size: rng.float(7, 11),
          wExtent: rng.float(5, 8),
          color: d.palette[shade],
          district: di,
          shade,
        };
      },
      (c) => !softBlocked(c.x, c.z, c.size / 2),
    );
    if (cube) hypercubes.push(cube);

    const sphere = tryPlace(
      10,
      (): HypersphereSpec => {
        const shade = shadeOf();
        return {
          x: d.cx + rng.float(-d.spread * 0.8, d.spread * 0.8),
          y: rng.float(0, 4),
          z: d.cz + rng.float(-d.spread * 0.8, d.spread * 0.8),
          w: d.w + rng.sign() * rng.float(0, 3),
          radius: rng.float(4, 6),
          wExtent: rng.float(6, 10),
          color: d.palette[shade],
          district: di,
          shade,
        };
      },
      (c) => !softBlocked(c.x, c.z, c.radius),
    );
    if (sphere) hyperspheres.push(sphere);
  }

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

export interface BlueprintBlock {
  x: number;
  y: number;
  z: number;
  w: number;
  size: number;
  color: number;
  tier: number;
}

export interface BlueprintSpec {
  v: 1;
  heading: number;
  createdAt: number;
  blocks: BlueprintBlock[];
}

export interface BlueprintAnchor {
  x: number;
  y: number;
  z: number;
  w: number;
}

const shortestW = (from: number, to: number, period: number) => {
  const half = period / 2;
  const wrapped = wrapPeriodic(to - from, period);
  return wrapped === -half ? half : wrapped;
};

const wrapPeriodic = (value: number, period: number) => {
  const half = period / 2;
  return (((value + half) % period) + period) % period - half;
};

const blueprintConnected = (
  a: BlockSpec,
  b: BlockSpec,
  period: number,
): boolean => {
  const maxSize = Math.max(a.size, b.size);
  return (
    Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) <= maxSize + 0.75 &&
    Math.abs(shortestW(a.w, b.w, period)) <= 3
  );
};

export function captureBlueprint(
  blocks: readonly BlockSpec[],
  target: BlueprintAnchor,
  heading: number,
  period: number,
  maxBlocks = 96,
): BlueprintSpec | null {
  if (!blocks.length) return null;
  const nearest = blocks.reduce<BlockSpec | null>((best, block) => {
    if (!best) return block;
    const score = (candidate: BlockSpec) =>
      Math.hypot(
        candidate.x - target.x,
        candidate.y - target.y,
        candidate.z - target.z,
        shortestW(target.w, candidate.w, period) * 2,
      );
    return score(block) < score(best) ? block : best;
  }, null);
  if (!nearest) return null;
  if (
    Math.hypot(
      nearest.x - target.x,
      nearest.y - target.y,
      nearest.z - target.z,
    ) > 24 ||
    Math.abs(shortestW(target.w, nearest.w, period)) > 4
  ) {
    return null;
  }

  const connected = new Map([[nearest.id, nearest]]);
  const queue = [nearest];
  while (queue.length && connected.size < maxBlocks) {
    const current = queue.shift()!;
    for (const block of blocks) {
      if (connected.has(block.id) || !blueprintConnected(current, block, period))
        continue;
      connected.set(block.id, block);
      queue.push(block);
      if (connected.size >= maxBlocks) break;
    }
  }

  return {
    v: 1,
    heading,
    createdAt: Date.now(),
    blocks: Array.from(connected.values()).map((block) => ({
      x: block.x - nearest.x,
      y: block.y - nearest.y,
      z: block.z - nearest.z,
      w: shortestW(nearest.w, block.w, period),
      size: block.size,
      color: block.color,
      tier: block.tier,
    })),
  };
}

export function placeBlueprint(
  blueprint: BlueprintSpec,
  anchor: BlueprintAnchor,
  heading: number,
  period: number,
): Omit<BlockSpec, "id">[] {
  const rotation = heading - blueprint.heading;
  const cosine = Math.cos(rotation);
  const sine = Math.sin(rotation);
  const turn = (block: BlueprintBlock) => {
    const rawW = anchor.w + block.w;
    const half = period / 2;
    const candidate = wrapPeriodic(rawW, period);
    const wrappedW = candidate === -half ? half : candidate;
    const seamTwist = Math.abs(rawW - wrappedW) > half;
    const localX = seamTwist ? -block.x : block.x;
    return {
      x: anchor.x + localX * cosine + block.z * sine,
      y: anchor.y + block.y,
      z: anchor.z - localX * sine + block.z * cosine,
      w: wrappedW,
      size: block.size,
      color: block.color,
      tier: block.tier,
    };
  };
  return blueprint.blocks.map(turn);
}

export class BlueprintStore {
  static readonly storageKey = "kaivos-blueprint:v1";

  static deserialize(json: string): BlueprintSpec | null {
    try {
      const blueprint = JSON.parse(json) as Partial<BlueprintSpec>;
      if (
        blueprint.v === 1 &&
        typeof blueprint.heading === "number" &&
        Number.isFinite(blueprint.heading) &&
        typeof blueprint.createdAt === "number" &&
        Array.isArray(blueprint.blocks) &&
        blueprint.blocks.length <= 96 &&
        blueprint.blocks.every(
          (block) =>
            block &&
            typeof block.x === "number" &&
            Number.isFinite(block.x) &&
            Math.abs(block.x) <= 256 &&
            typeof block.y === "number" &&
            Number.isFinite(block.y) &&
            Math.abs(block.y) <= 128 &&
            typeof block.z === "number" &&
            Number.isFinite(block.z) &&
            Math.abs(block.z) <= 256 &&
            typeof block.w === "number" &&
            Number.isFinite(block.w) &&
            Math.abs(block.w) <= 64 &&
            typeof block.size === "number" &&
            Number.isFinite(block.size) &&
            block.size > 0 &&
            block.size <= 12 &&
            typeof block.color === "number" &&
            Number.isFinite(block.color) &&
            typeof block.tier === "number" &&
            Number.isInteger(block.tier) &&
            block.tier >= 0 &&
            block.tier <= 4,
        )
      ) {
        return blueprint as BlueprintSpec;
      }
    } catch (error) {
      console.warn("Could not decode Kaivos blueprint", error);
    }
    return null;
  }

  static load(): BlueprintSpec | null {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(this.storageKey);
      return raw ? this.deserialize(raw) : null;
    } catch (error) {
      console.warn("Could not read Kaivos blueprint", error);
      return null;
    }
  }

  static save(blueprint: BlueprintSpec): boolean {
    if (typeof window === "undefined") return false;
    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify(blueprint));
      return true;
    } catch (error) {
      console.warn("Could not save Kaivos blueprint", error);
      return false;
    }
  }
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
