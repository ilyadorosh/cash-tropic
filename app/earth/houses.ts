import type { Building, BuildingType } from "../game/types";
import {
  AIR,
  BLUE,
  BRICK,
  CONCRETE,
  COPPER,
  CREAM,
  GLASS,
  LAMP,
  OCHRE,
  PANES,
  type Piece,
  piece,
  ROOF,
  ROSE,
  SAGE,
  SHEET,
  STEEL,
  STONE,
  TIMBER,
  turned,
  WINDOW,
} from "../engine/matter";
import { house, tree } from "./town";

/** How many cells one step on the map of the editor is. */
export const SCALE = 0.2;

/**
 * A building as the editor and the 3D city know it, and what the blocks need
 * on top of that. The others ignore what they don't know.
 */
export interface Place extends Omit<Building, "type"> {
  type: BuildingType | "tree" | "piece";
  /** Quarter turns. */
  turn?: number;
  floors?: number;
  /** How many cells above the ground. */
  up?: number;
  /** Cell by cell, if somebody changed it by hand: size, and what is there. */
  size?: [number, number, number];
  cells?: string;
}

/** The kinds of the editor, with their presets, in the order of the editor. */
export const KINDS: Array<{
  id: string;
  type: Place["type"];
  icon: string;
  name: string;
  width: number;
  height: number;
  floors: number;
  color: string;
  description?: string;
}> = [
  { id: "house", type: "house", icon: "🏠", name: "House" },
  { id: "historical", type: "historical", icon: "🏰", name: "Historical" },
  { id: "shop", type: "shop", icon: "🏪", name: "Shop" },
  { id: "restaurant", type: "restaurant", icon: "🍽️", name: "Restaurant" },
  { id: "church", type: "church", icon: "⛪", name: "Church" },
  { id: "museum", type: "museum", icon: "🏛️", name: "Museum" },
  { id: "school", type: "school", icon: "🏫", name: "School" },
  { id: "hospital", type: "hospital", icon: "🏥", name: "Hospital" },
  { id: "office", type: "office", icon: "🏢", name: "Office" },
  { id: "factory", type: "factory", icon: "🏭", name: "Factory" },
  {
    id: "siemens-energy",
    type: "factory",
    icon: "⚡",
    name: "Siemens Energy Transformer Factory",
    description:
      "Transformer factory landmark for power and logistics missions.",
  },
  {
    id: "man",
    type: "factory",
    icon: "🚚",
    name: "MAN Factory",
    description: "Industrial landmark for vehicle and logistics missions.",
  },
  { id: "tree", type: "tree", icon: "🌳", name: "Tree" },
].map((k) => ({ ...k, ...SIZES(k.id) }) as (typeof KINDS)[number]);
function SIZES(id: string) {
  const all: Record<string, [number, number, number, string]> = {
    house: [45, 50, 2, "#efe3c8"],
    historical: [50, 60, 3, "#dd6b20"],
    shop: [60, 45, 1, "#68d391"],
    restaurant: [55, 60, 1, "#d69e2e"],
    church: [75, 120, 1, "#718096"],
    museum: [100, 80, 2, "#718096"],
    school: [120, 60, 3, "#c05640"],
    hospital: [110, 80, 4, "#f7f2e8"],
    office: [65, 65, 9, "#4a5568"],
    factory: [120, 80, 1, "#718096"],
    "siemens-energy": [150, 100, 1, "#2d3748"],
    man: [160, 110, 1, "#4a5568"],
    tree: [25, 25, 1, "#48bb78"],
  };
  const [width, height, floors, color] = all[id];
  return { width, height, floors, color };
}
export const iconOf = (b: Pick<Place, "type" | "name">) =>
  KINDS.find((k) => k.type === b.type && k.name === b.name)?.icon ??
  KINDS.find((k) => k.type === b.type)?.icon ??
  "🧩";

/** What a wall can be made of, and roughly which colour that is. */
const WALLS: Array<[number, number, number, number]> = [
  [CREAM, 239, 227, 200],
  [OCHRE, 221, 160, 70],
  [ROSE, 214, 140, 125],
  [SAGE, 120, 190, 140],
  [STONE, 140, 135, 130],
  [BRICK, 176, 86, 60],
];
/** The colours a click goes through. */
export const COLOURS = [
  "#efe3c8",
  "#dda046",
  "#d68c7d",
  "#78be8c",
  "#8c8782",
  "#b0563c",
];
export function wallOf(color = "#efe3c8") {
  const n = parseInt(color.replace("#", "").slice(0, 6), 16) || 0;
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255];
  let best = CREAM;
  let near = Infinity;
  for (const [m, x, y, z] of WALLS) {
    const d = (r - x) ** 2 + (g - y) ** 2 + (b - z) ** 2;
    if (d < near) [best, near] = [m, d];
  }
  return best;
}

type Look = (x: number, y: number, z: number, edge: boolean) => number | null;
/** Storeys on top of each other, a flat roof, and columns that carry it. */
function block(w: number, d: number, floors: number, wall: number, look: Look) {
  const top = floors * 2 + 1;
  return piece(w, top + 2, d, (x, y, z) => {
    const edge = x === 0 || z === 0 || x === w - 1 || z === d - 1;
    const own = look(x, y, z, edge);
    if (own !== null) return own;
    if (y > top) return edge ? wall : AIR;
    if (y === top) return CONCRETE;
    if (z === 0 && x === w >> 1 && y < 2) return AIR;
    if (!edge) {
      if (x % 9 === 4 && z % 9 === 4) return CONCRETE;
      return y > 0 && y % 2 === 0 ? TIMBER : AIR;
    }
    const corner = x % (w - 1) === 0 && z % (d - 1) === 0;
    const along = z % (d - 1) ? z : x;
    return y % 2 === 1 && !corner && along % 2 ? wall + WINDOW : wall;
  });
}

function factory(w: number, d: number, floors: number, wall: number) {
  const h = 5 + floors * 2;
  // The chimney stands in the back corner, the light falls in from above.
  const [cx, cz] = [w - 3, d - 3];
  const high = h + 5 + Math.round(Math.sqrt(w * d) / 3);
  return piece(w, high, d, (x, y, z) => {
    const far = Math.max(Math.abs(x - cx), Math.abs(z - cz));
    if (far <= 1 && (far === 1 || y < h)) return BRICK;
    const edge = x === 0 || z === 0 || x === w - 1 || z === d - 1;
    const saw = h + 2 - ((z % 6) >> 1);
    if (y >= h && y <= saw) {
      if (y === saw) return SHEET;
      return z % 6 === 0 ? PANES : x === 0 || x === w - 1 ? SHEET : AIR;
    }
    if (y > saw) return AIR;
    if (y === h - 1 && z % 6 === 0) return STEEL;
    if (!edge) return x % 8 === 4 && z % 6 === 0 ? STEEL : AIR;
    // A gate that a truck fits through.
    if (z === 0 && Math.abs(x - (w >> 1)) < 3 && y < 4) return AIR;
    if (y === 0) return CONCRETE;
    return y >= h - 3 && y < h - 1 && (x % 4) + (z % 4) !== 0 ? PANES : wall;
  });
}

/** One tower in front, a nave behind it, for any size. */
function church(w: number, d: number, wall: number) {
  const t = Math.max(5, Math.min(9, Math.round(w * 0.42) | 1));
  const long = Math.max(d, t + 6);
  const left = (w - t) >> 1;
  const walls = 4 + Math.round(w / 3);
  const high = walls + Math.round(w * 0.75) + 4;
  return piece(w, high + t + 2, long, (x, y, z) => {
    const u = x - left;
    if (z < t && u >= 0 && u < t) {
      const edge = u === 0 || z === 0 || u === t - 1 || z === t - 1;
      const mid = u === t >> 1 || z === t >> 1;
      if (y < high) {
        if (!edge) return y % 6 === 5 ? TIMBER : AIR;
        if (z === 0 && u === t >> 1 && y < 3) return AIR;
        return mid && y > 6 && y % 6 > 2 ? GLASS : wall;
      }
      const far = Math.max(Math.abs(u - (t >> 1)), Math.abs(z - (t >> 1)));
      return far <= (t >> 1) - (y - high) / 2.2 ? COPPER : AIR;
    }
    if (z < t - 1) return AIR;
    const side = Math.min(x, w - 1 - x);
    if (y < walls) {
      if (side && z !== long - 1 && z !== t - 1) return AIR;
      const slot = z === long - 1 ? x % 3 === 1 : z % 4 === 1;
      return slot && y > 1 && y < walls - 1 ? GLASS : wall;
    }
    const up = y - walls;
    if (side < up) return AIR;
    if (side <= up + 1) return ROOF;
    return z === long - 1 || z === t - 1 ? wall : AIR;
  });
}

const museum = (w: number, d: number, floors: number, wall: number) =>
  block(w, d, floors + 1, wall, (x, y, z) => {
    const h = floors * 2 + 3;
    // Columns in front, a hall behind them, and light from above.
    if (y === 0) return z < 3 ? STONE : null;
    if (z < 3 && y < h) return z === 0 && x % 3 === 0 ? STONE : AIR;
    if (z === 3 && y < h)
      return Math.abs(x - (w >> 1)) < 2 && y < 4 ? AIR : wall;
    const inner = x > 3 && x < w - 4 && z > 6 && z < d - 4;
    if (y === h && inner && (x + z) % 5) return GLASS;
    return null;
  });

/** What one of the buildings looks like, before anybody touched it. */
function plain(b: Place): Piece {
  const kind = KINDS.find((k) => k.type === b.type);
  const cell = (v: number, least: number, most: number) =>
    Math.max(least, Math.min(most, Math.round((v || 60) * SCALE)));
  const w = cell(b.width, 5, 64);
  const d = cell(b.height, 5, 64);
  const floors = Math.max(
    1,
    Math.min(24, Number(b.floors) || kind?.floors || 2),
  );
  const wall = wallOf(b.color);
  switch (b.type) {
    case "tree":
      return tree(6 + (floors % 6));
    case "factory":
      return factory(Math.max(w, 9), Math.max(d, 9), floors, wall);
    case "church":
      return church(Math.max(w, 9), d, wall);
    case "museum":
      return museum(Math.max(w, 9), Math.max(d, 9), floors, wall);
    case "historical":
      return house(w | 1, d, floors, STONE, TIMBER);
    case "house":
      return house(w | 1, d, floors, wall);
    case "restaurant": {
      const p = house(w | 1, d, floors, wall, TIMBER);
      // A light over the door, so you find it in the evening.
      p.cells[(p.w >> 1) + p.w * 2] = LAMP;
      return p;
    }
    case "shop":
      return block(w, d, floors, wall, (x, y, z) => {
        if (z === 0 && y === 1 && x > 0 && x < w - 1 && x !== w >> 1)
          return GLASS;
        return z === 0 && y === 2 ? ROOF : null;
      });
    case "office":
      return block(w, d, floors, CONCRETE, (x, y, _z, edge) => {
        if (!edge || y > floors * 2 || y === 0) return null;
        return y % 2 ? GLASS : null;
      });
    case "hospital":
      return block(w, d, floors, wall, (_x, y, _z, edge) =>
        edge && y === floors * 2 ? BLUE : null,
      );
    case "school":
      return block(w, d, floors, wall, (x, y, z) => {
        const far = Math.max(Math.abs(x - (w >> 1)), Math.abs(z - 2));
        return y >= floors * 2 + 1 && far < 2 ? COPPER : null;
      });
    default:
      return block(w, d, floors, wall, () => null);
  }
}

/** Drawn once, and again only when something about it has changed. */
const drawn = new WeakMap<Place, { of: unknown[]; p: Piece }>();
/** How a building stands there. */
export function pieceOf(b: Place): Piece {
  const of = [b.type, b.width, b.height, b.floors, b.color, b.turn, b.cells];
  const old = drawn.get(b);
  if (old && old.of.every((v, i) => v === of[i])) return old.p;
  let p = (b.cells && b.size && unpack(b.cells, b.size)) || plain(b);
  for (let i = 0; i < ((b.turn ?? 0) & 3); i++) p = turned(p);
  drawn.set(b, { of, p });
  return p;
}

/** Runs of the same thing, so that a house fits into a postcard. */
export function pack(cells: Uint8Array) {
  let text = "";
  for (let i = 0; i < cells.length; ) {
    let n = 1;
    while (n < 255 && cells[i + n] === cells[i]) n++;
    text += String.fromCharCode(cells[i], n);
    i += n;
  }
  return btoa(text);
}
export function unpack(text: string, [w, h, d]: number[]): Piece | null {
  const cells = new Uint8Array(w * h * d);
  if (!(w > 0 && h > 0 && d > 0 && w * h * d <= 2_000_000)) return null;
  let at = 0;
  let cost = 0;
  try {
    const runs = atob(text);
    for (let i = 0; i + 1 < runs.length; i += 2) {
      const m = runs.charCodeAt(i);
      const n = runs.charCodeAt(i + 1);
      cells.fill(m, at, at + n);
      if (m) cost += n;
      at += n;
    }
  } catch {
    return null;
  }
  return at === cells.length ? { w, h, d, cells, cost } : null;
}
