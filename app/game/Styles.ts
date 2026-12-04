// Visual styles for Kaivos. A style is pure data: the engine recolors the
// live scene from it, so switching never reloads the world or loses progress.
//
// Districts index into `districts`: 0 Plaza, 1 Azure Reach, 2 Rose Ward,
// 3 Antipode. Each has four shades; world objects store (district, shade).

export interface StyleDef {
  id: string;
  name: string;
  blurb: string;
  /** Vertical gradient; `bottom` doubles as the fog color so the horizon blends. */
  sky: { top: number; bottom: number };
  fogDensity: number;
  ground: number;
  gridMajor: number;
  gridMinor: number;
  ambient: { color: number; intensity: number };
  sun: { color: number; intensity: number };
  wall: number;
  /** null = no stars. */
  stars: number | null;
  edge: { color: number; opacity: number };
  /** Solid opacity multiplier. Low values give the blueprint look. */
  fill: number;
  districts: [number[], number[], number[], number[]];
  car: { body: number; cab: number };
  /** Objective beacon color (must read against the sky). */
  beacon: number;
  /** HUD accent (CSS). Panels stay dark so text is readable on every sky. */
  accent: string;
}

export const DEFAULT_STYLE_ID = "night";
export const STYLE_STORAGE_KEY = "kaivos-style";

export const STYLES: StyleDef[] = [
  {
    id: "night",
    name: "Kaivos Night",
    blurb: "Neon on deep navy. The original.",
    sky: { top: 0x02040c, bottom: 0x0a1230 },
    fogDensity: 0.004,
    ground: 0x0a1428,
    gridMajor: 0x1a3a5a,
    gridMinor: 0x0f2440,
    ambient: { color: 0x8899bb, intensity: 0.7 },
    sun: { color: 0xffffff, intensity: 1.1 },
    wall: 0x112244,
    stars: 0xaaccff,
    edge: { color: 0xffffff, opacity: 0.25 },
    fill: 1,
    districts: [
      [0x226644, 0x228855, 0x00aa44, 0x00cc66],
      [0x2244aa, 0x2255bb, 0x0066ff, 0x0088ff],
      [0xaa2244, 0xbb2255, 0xff0066, 0xff0088],
      [0xaa8800, 0xccaa00, 0xffcc33, 0x8844ff],
    ],
    car: { body: 0xff3300, cab: 0xcc1100 },
    beacon: 0x66ffcc,
    accent: "#ffcc33",
  },
  {
    id: "day",
    name: "Voxel Day",
    blurb: "Sunny, chunky, Minecraft-adjacent.",
    sky: { top: 0x5bb8f5, bottom: 0xd9f0ff },
    fogDensity: 0.0028,
    ground: 0x6fbf57,
    gridMajor: 0x58a343,
    gridMinor: 0x63b14d,
    ambient: { color: 0xffffff, intensity: 0.9 },
    sun: { color: 0xfff1cc, intensity: 1.0 },
    wall: 0xbfe3ff,
    stars: null,
    edge: { color: 0x1c2a1c, opacity: 0.55 },
    fill: 1,
    districts: [
      [0xb9b9b0, 0xa8a89c, 0xcfc8ac, 0x9b8f7a],
      [0x5f9fe0, 0x4f8fd0, 0x7ab6ee, 0x3f78bd],
      [0xe0707f, 0xd0586c, 0xf09aa8, 0xb8465c],
      [0xe6c15a, 0xd8b04a, 0xf2d675, 0xb58a30],
    ],
    car: { body: 0xe83a2a, cab: 0xb82a1c },
    beacon: 0xff7a00,
    accent: "#ff9a1f",
  },
  {
    id: "synthwave",
    name: "Neon Sunset",
    blurb: "Hot pink horizon, cyan grid.",
    sky: { top: 0x12002e, bottom: 0xc2399a },
    fogDensity: 0.0042,
    ground: 0x180030,
    gridMajor: 0xff2bd6,
    gridMinor: 0x6a1b9a,
    ambient: { color: 0xb080ff, intensity: 0.65 },
    sun: { color: 0xff9ae0, intensity: 0.95 },
    wall: 0xff2bd6,
    stars: 0xffffff,
    edge: { color: 0x00f0ff, opacity: 0.6 },
    fill: 0.92,
    districts: [
      [0x00f0ff, 0x00c8e0, 0x40ffe0, 0x00a0d0],
      [0x7a5cff, 0x6a4cf0, 0x9a7cff, 0x5a3cd0],
      [0xff2bd6, 0xff4fa3, 0xff71c8, 0xd01fa0],
      [0xffb300, 0xff9a3c, 0xffd23c, 0xff7a1c],
    ],
    car: { body: 0xffee33, cab: 0xcfb800 },
    beacon: 0x00f0ff,
    accent: "#00f0ff",
  },
  {
    id: "blueprint",
    name: "Blueprint",
    blurb: "Ghostly fills, bright linework.",
    sky: { top: 0x0b2a5b, bottom: 0x14407f },
    fogDensity: 0.0034,
    ground: 0x0e3470,
    gridMajor: 0xcfe6ff,
    gridMinor: 0x4f86c6,
    ambient: { color: 0xffffff, intensity: 0.9 },
    sun: { color: 0xffffff, intensity: 0.4 },
    wall: 0x88bbff,
    stars: null,
    edge: { color: 0xffffff, opacity: 0.9 },
    fill: 0.3,
    districts: [
      [0xbfe0ff, 0xa6d1ff, 0xd8ecff, 0x8cc2ff],
      [0x6fb1ff, 0x5aa0f5, 0x8cc4ff, 0x4a90e8],
      [0xffc2d9, 0xffaacb, 0xffd6e6, 0xf590b4],
      [0xffe9a8, 0xffdc80, 0xfff2c8, 0xf5cc5a],
    ],
    car: { body: 0xffd24a, cab: 0xd9a520 },
    beacon: 0xffe066,
    accent: "#ffe066",
  },
  {
    id: "ink",
    name: "Ink & Paper",
    blurb: "Technical illustration. Calm and clear.",
    sky: { top: 0xf4efe4, bottom: 0xf4efe4 },
    fogDensity: 0.003,
    ground: 0xece6d8,
    gridMajor: 0xc9bfa8,
    gridMinor: 0xddd5c2,
    ambient: { color: 0xffffff, intensity: 1.0 },
    sun: { color: 0xffffff, intensity: 0.35 },
    wall: 0x222222,
    stars: null,
    edge: { color: 0x111111, opacity: 0.95 },
    fill: 1,
    districts: [
      [0xe9e2cf, 0xdad2bb, 0xf3eddc, 0xcfc6ac],
      [0xa7c4e5, 0x8fb0d8, 0xbdd3ee, 0x7c9fcb],
      [0xe5a9a9, 0xd89494, 0xf0c0c0, 0xc88080],
      [0xe8d08a, 0xdcc070, 0xf0dc9e, 0xcdb25a],
    ],
    car: { body: 0xd62d20, cab: 0xa82217 },
    beacon: 0xd62d20,
    accent: "#ff8a5c",
  },
];

export function getStyle(id: string | null | undefined): StyleDef {
  return STYLES.find((s) => s.id === id) ?? STYLES[0];
}

export function isStyleId(id: string | null | undefined): id is string {
  return !!id && STYLES.some((s) => s.id === id);
}

/** Color of a world object: its district palette, picked by shade. */
export function districtColor(
  style: StyleDef,
  district: number,
  shade: number,
): number {
  const palette = style.districts[district % style.districts.length];
  return palette[shade % palette.length];
}
