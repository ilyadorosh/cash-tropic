import type { GameMap, NPC, Road } from "../game/types";
import { iconOf, pack, type Place, pieceOf, SCALE } from "./houses";
import {
  AIR,
  ASPHALT,
  at,
  CONCRETE,
  type Earth,
  GRASS,
  inside,
  isBuilt,
  LAMP,
  LANE,
  LEAF,
  NX,
  NY,
  NZ,
  ROAD,
  ROCK,
  SOIL,
  WOOD,
} from "./matter";
import { field, G } from "./works";

/**
 * Your own city: what was placed in /editor, out of the database, on a plain
 * where every wall is made of cells. What you build here goes back there.
 */
export interface City {
  /** Changes with every change, so two devices know who is behind. */
  stamp: string;
  map: GameMap;
  buildings: Place[];
  npcs: NPC[];
}
/** Where the map of the editor lies on the land. */
export const OX = 88;
export const OZ = 32;
export const toX = (x: number) => x * SCALE + OX;
export const toZ = (y: number) => y * SCALE + OZ;
export const toMap = (x: number, z: number) => ({
  x: Math.round(((x - OX) / SCALE) * 10) / 10,
  y: Math.round(((z - OZ) / SCALE) * 10) / 10,
});
export const STATION = { x: 300, z: 440 };

const EMPTY: City = {
  stamp: "",
  map: {
    id: "city",
    name: "City",
    width: 2000,
    height: 2000,
    zones: [],
    roads: [],
    spawnPosition: { x: 1000, y: 1000 },
    createdAt: 0,
    updatedAt: 0,
  },
  buildings: [],
  npcs: [],
};
let now: City = EMPTY;
export const city = () => now;

// ── Loading and saving ──────────────────────────────────────────────────────

const MINE = "earth-city";
const COPY = "earth-city-plan";
const SEEN = "earth-city-stamp";
/** The copy on this device is newer than what the database has. */
let owed = false;
export const behind = () => owed;
/** Whose city this is. A link can lead into somebody else's. */
let who = "";
const read = (name: string) => {
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
};
const write = (name: string, text: string) => {
  try {
    localStorage.setItem(name, text);
  } catch {
    // Then the database is all there is.
  }
};
const fresh = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
const proper = (id: string | null) =>
  /^[0-9a-f]{24}$/.test(id ?? "") ? id : null;
export function key() {
  if (!who) {
    who = proper(read(MINE)) ?? fresh();
    write(MINE, who);
  }
  return who;
}
/** Through a link. On a new device it becomes yours, too. */
export function visit(id: string) {
  if (!proper(id)) return false;
  if (!read(MINE)) write(MINE, id);
  who = id;
  return true;
}
/** Under this name the cells are kept on this device. */
export const slot = () => `city-${key().slice(0, 8)}`;

async function ask(url: string) {
  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}
const list = <T>(v: unknown) => (Array.isArray(v) ? (v as T[]) : []);
function trusted(v: any): City | null {
  if (!v || typeof v !== "object" || !v.map) return null;
  const spot = (p: any) => Number.isFinite(p?.x) && Number.isFinite(p?.y);
  return {
    stamp: String(v.stamp ?? ""),
    map: {
      ...EMPTY.map,
      ...v.map,
      zones: list<any>(v.map.zones).filter((z) =>
        ["minX", "maxX", "minY", "maxY"].every((k) =>
          Number.isFinite(z?.bounds?.[k]),
        ),
      ),
      roads: list<any>(v.map.roads).filter(
        (r) => list(r?.points).length > 1 && r.points.every(spot),
      ),
    },
    buildings: list<any>(v.buildings).filter((b) => spot(b?.position)),
    npcs: list<any>(v.npcs).filter((n) => spot(n?.position)),
  };
}
/** What stands in the editor right now. */
async function drawn(): Promise<City | null> {
  const [map, buildings, npcs] = await Promise.all([
    ask("/api/game/map"),
    ask("/api/game/buildings"),
    ask("/api/game/npcs"),
  ]);
  const c = trusted({ stamp: "", map, buildings, npcs });
  c?.buildings.forEach((b) => {
    b.position = beside(b, c.map.roads);
  });
  return c;
}

/**
 * Your version, or the one from the editor if you have none. Says whether what
 * is kept on this device still belongs to it.
 */
export async function open(from: "mine" | "editor" = "mine") {
  let found: City | null = null;
  // What never reached the database is newer than whatever is there.
  let copy: any = null;
  try {
    copy = JSON.parse(read(COPY) ?? "null");
  } catch {
    // A damaged copy is no copy.
  }
  if (copy?.who !== key()) copy = null;
  owed = from === "mine" && !!copy && !copy.sent;
  if (owed) found = trusted(copy.city);
  if (!found && from === "mine")
    try {
      const { city } = await ask(`/api/game/city?userId=earth-${key()}`);
      found = trusted(typeof city === "string" ? JSON.parse(city) : city);
    } catch {
      // Without a line there is still the copy on this device.
    }
  if (!found && from === "mine" && copy) found = trusted(copy.city);
  if (!found) found = await drawn().catch(() => null);
  now = found ?? structuredClone(EMPTY);
  now.stamp ||= fresh();
  return { same: from === "mine" && read(SEEN) === `${key()} ${now.stamp}` };
}
/** Too much for the database at once. */
const MOST = 190_000;
export async function save(e: Earth) {
  survey(e);
  now.stamp = fresh();
  now.map.updatedAt = Date.now();
  let cityData: City = now;
  // Rather a house as it was drawn than a city that isn't kept at all.
  const heavy = [...now.buildings]
    .filter((b) => b.type !== "piece" && b.cells)
    .sort((a, b) => b.cells!.length - a.cells!.length);
  while (JSON.stringify(cityData).length > MOST && heavy.length) {
    const { id } = heavy.shift()!;
    cityData = {
      ...cityData,
      buildings: cityData.buildings.map((b) =>
        b.id === id ? { ...b, cells: undefined, size: undefined } : b,
      ),
    };
  }
  const copy = (sent: boolean) =>
    write(COPY, JSON.stringify({ who: key(), city: now, sent }));
  owed = true;
  copy(false);
  try {
    const res = await fetch("/api/game/city", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: `earth-${key()}`, cityData }),
      signal: AbortSignal.timeout(8000),
    });
    owed = !res.ok;
  } catch {
    // Later, then.
  }
  if (!owed) copy(true);
  return !owed;
}
/** The cells on this device belong to this very version now. */
export const settled = () => write(SEEN, `${key()} ${now.stamp}`);

// ── From the map to the ground ──────────────────────────────────────────────

/** How far a point is from a road, and which point of the road is nearest. */
function nearest(road: Road, x: number, y: number) {
  let best = { far: Infinity, x: 0, y: 0, dx: 1, dy: 0 };
  for (let i = 0; i + 1 < road.points.length; i++) {
    const [a, b] = [road.points[i], road.points[i + 1]];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const long = dx * dx + dy * dy || 1;
    const t = Math.max(
      0,
      Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / long),
    );
    const [px, py] = [a.x + dx * t, a.y + dy * t];
    const far = Math.hypot(x - px, y - py);
    if (far < best.far) best = { far, x: px, y: py, dx, dy };
  }
  return best;
}
/**
 * Pushes a building off the road, the way the 3D city does it. In the editor
 * the position is the middle of the building.
 */
export function beside(b: Place, roads: Road[]) {
  let { x, y } = b.position;
  for (let pass = 0; pass < 6; pass++) {
    let moved = false;
    for (const r of roads) {
      const q = nearest(r, x, y);
      let [ax, ay] = [x - q.x, y - q.y];
      if (!ax && !ay) [ax, ay] = [-q.dy, q.dx];
      const long = Math.hypot(ax, ay);
      [ax, ay] = [ax / long, ay / long];
      const size = pieceOf(b);
      // How far the building reaches towards the road.
      const reach = (Math.abs(ax) * size.w + Math.abs(ay) * size.d) / 2 / SCALE;
      const need = r.width / 2 + reach + 14;
      if (q.far >= need) continue;
      x += ax * (need - q.far);
      y += ay * (need - q.far);
      moved = true;
    }
    if (!moved) break;
  }
  return { x, y };
}

/** Where it stands, in cells. */
export function boxOf(b: Place) {
  const p = pieceOf(b);
  return {
    p,
    x: Math.round(toX(b.position.x) - p.w / 2),
    y: G + (b.up ?? 0),
    z: Math.round(toZ(b.position.y) - p.d / 2),
  };
}

/** Lays one road, with a pavement on both sides. */
export function pave(
  r: Road,
  set: (x: number, z: number, m: number) => void,
  what: (x: number, z: number) => number = () => GRASS,
) {
  const half = Math.max(2, Math.round((r.width * SCALE) / 2));
  const wide = half + 2.5;
  for (let i = 0; i + 1 < r.points.length; i++) {
    const a = { x: toX(r.points[i].x), z: toZ(r.points[i].y) };
    const b = { x: toX(r.points[i + 1].x), z: toZ(r.points[i + 1].y) };
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const long = Math.hypot(dx, dz) || 1;
    const straight = Math.abs(dx) < 1 || Math.abs(dz) < 1;
    for (
      let z = Math.floor(Math.min(a.z, b.z) - wide);
      z <= Math.max(a.z, b.z) + wide;
      z++
    )
      for (
        let x = Math.floor(Math.min(a.x, b.x) - wide);
        x <= Math.max(a.x, b.x) + wide;
        x++
      ) {
        const [px, pz] = [x + 0.5 - a.x, z + 0.5 - a.z];
        const t = Math.max(0, Math.min(long, (px * dx + pz * dz) / long));
        const far = Math.hypot(px - (dx * t) / long, pz - (dz * t) / long);
        if (far > wide) continue;
        const was = what(x, z);
        const line = straight && far <= 0.51 && (dx ? pz : px) > 0;
        if (far > half) {
          if (was !== ASPHALT && was !== LANE) set(x, z, ROAD);
        } else if (was !== LANE || !line) set(x, z, line ? LANE : ASPHALT);
      }
  }
}

export function shape(e: Earth) {
  const { cells } = e;
  const { map, buildings } = now;
  const [x1, z1] = [toX(map.width), toZ(map.height)];
  for (let z = 0; z < NZ; z++)
    for (let x = 0; x < NX; x++) {
      for (let y = 0; y < G - 1; y++)
        cells[at(x, y, z)] = y < G - 9 ? ROCK : SOIL;
      const town =
        x > OX - 6 && z > OZ - 6 && x < x1 + 6 && z < NZ && z < z1 + 40;
      cells[at(x, G - 1, z)] = town ? GRASS : field(x, z);
    }
  const top = (x: number, z: number) =>
    inside(x, 0, z) ? cells[at(x, G - 1, z)] : ROCK;
  const set = (x: number, z: number, m: number) => {
    if (inside(x, 0, z)) cells[at(x, G - 1, z)] = m;
  };
  map.roads.forEach((r) => pave(r, set, top));
  // The square in front of the station, and the way into the city.
  for (let z = STATION.z - 10; z < STATION.z + 7; z++)
    for (let x = STATION.x - 24; x < STATION.x + 24; x++)
      if (top(x, z) === GRASS) set(x, z, ROAD);
  for (let z = toZ(1600); z < STATION.z - 8; z++)
    for (let x = STATION.x - 14; x < STATION.x - 6; x++)
      if (top(x, z) === GRASS) set(x, z, ROAD);
  buildings.forEach((b) => {
    const { p, x, y, z } = boxOf(b);
    for (let k = 0; k < p.d; k++)
      for (let j = 0; j < p.h; j++)
        for (let i = 0; i < p.w; i++) {
          const m = p.cells[i + p.w * (j + p.h * k)];
          if (m && y + j < NY && inside(x + i, y + j, z + k))
            cells[at(x + i, y + j, z + k)] = m;
        }
  });
  // What stands higher than its ground gets its foundations back.
  buildings.forEach((b) => {
    if (!b.up) return;
    const { p, x, y, z } = boxOf(b);
    for (let k = 0; k < p.d; k++)
      for (let i = 0; i < p.w; i++) {
        const m = p.cells[i + p.w * p.h * k];
        let low = y - 1;
        while (low > y - 12 && e.get(x + i, low, z + k) === AIR) low--;
        if (!m || e.get(x + i, low, z + k) === AIR) continue;
        for (low++; low < y; low++) cells[at(x + i, low, z + k)] = m;
      }
  });
  // Lamps along the roads, wherever there is room for one.
  map.roads.forEach((r) => {
    const half = Math.max(2, Math.round((r.width * SCALE) / 2)) + 1;
    for (let i = 0; i + 1 < r.points.length; i++) {
      const [a, b] = [r.points[i], r.points[i + 1]];
      const long = Math.hypot(b.x - a.x, b.y - a.y) * SCALE;
      const [dx, dz] = [
        ((b.x - a.x) * SCALE) / long,
        ((b.y - a.y) * SCALE) / long,
      ];
      for (let t = 12; t < long - 6; t += 38)
        for (const s of [-1, 1]) {
          const x = Math.floor(toX(a.x) + dx * t - dz * half * s);
          const z = Math.floor(toZ(a.y) + dz * t + dx * half * s);
          if (top(x, z) !== ROAD || cells[at(x, G, z)] !== AIR) continue;
          for (let y = G; y < G + 4; y++) cells[at(x, y, z)] = CONCRETE;
          cells[at(x, G + 4, z)] = LAMP;
        }
    }
  });
  e.fresh();
}

/** Can a hand take it, or does it belong to the ground? */
export const loose = (m: number) => isBuilt(m) || m === WOOD || m === LEAF;

/** Which cells in the box of one building belong to another one. */
export function strangers(b: Place) {
  const a = boxOf(b);
  const near = now.buildings
    .filter((o) => o !== b)
    .map(boxOf)
    .filter(
      (o) =>
        o.x < a.x + a.p.w &&
        a.x < o.x + o.p.w &&
        o.y < a.y + a.p.h &&
        a.y < o.y + o.p.h &&
        o.z < a.z + a.p.d &&
        a.z < o.z + o.p.d,
    );
  return (x: number, y: number, z: number) =>
    near.some(({ p, ...o }) => {
      const [i, j, k] = [x - o.x, y - o.y, z - o.z];
      if (i < 0 || j < 0 || k < 0 || i >= p.w || j >= p.h || k >= p.d)
        return false;
      return p.cells[i + p.w * (j + p.h * k)] !== AIR;
    });
}

/**
 * Looks at what is left. A building you changed is kept cell by cell, and one
 * that you flattened is gone from the map as well.
 */
export function survey(e: Earth) {
  now.buildings = now.buildings.filter((b) => {
    const { p, x, y, z } = boxOf(b);
    const cells = new Uint8Array(p.w * p.h * p.d);
    const strange = strangers(b);
    let left = 0;
    let other = 0;
    for (let k = 0; k < p.d; k++)
      for (let j = 0; j < p.h; j++)
        for (let i = 0; i < p.w; i++) {
          const n = i + p.w * (j + p.h * k);
          const is = e.get(x + i, y + j, z + k);
          const own = p.cells[n] || !strange(x + i, y + j, z + k);
          const m = own && loose(is) ? is : AIR;
          cells[n] = m;
          if (m !== p.cells[n]) other++;
          else if (m) left++;
        }
    if (!other) return true;
    if (left < p.cost * 0.12) return false;
    // In place, because somebody may be holding it right now.
    Object.assign(b, { cells: pack(cells), size: [p.w, p.h, p.d], turn: 0 });
    return true;
  });
}

/** What the map says about it: districts, and where you can get off. */
export function places() {
  const { zones, spawnPosition } = now.map;
  const mid = zones.map((q) => ({
    id: q.id,
    name: q.name,
    x: Math.round(toX((q.bounds.minX + q.bounds.maxX) / 2)),
    z: Math.round(toZ((q.bounds.minY + q.bounds.maxY) / 2)),
    r: ((q.bounds.maxX - q.bounds.minX) / 2) * SCALE,
  }));
  return {
    areas: mid.map(({ name, x, z, r }) => ({ name, x, z, r })),
    stops: [
      {
        id: "platform",
        name: "Station",
        icon: "🚉",
        x: STATION.x - 10,
        z: STATION.z - 15,
        yaw: Math.PI,
      },
      {
        id: "middle",
        name: "Middle",
        icon: "🎯",
        x: Math.round(toX(spawnPosition.x)) + 6,
        z: Math.round(toZ(spawnPosition.y)) + 7,
        yaw: Math.PI,
      },
      ...mid.slice(0, 8).map(({ id, name, x, z }) => ({
        id,
        name,
        icon: "📍",
        x,
        z,
        yaw: Math.PI,
      })),
    ],
  };
}
export const labels = () =>
  now.buildings
    .filter((b) => b.type !== "tree" && b.name)
    .map((b) => {
      const { p, x, y, z } = boxOf(b);
      return {
        text: `${iconOf(b)} ${b.name}`,
        x: x + p.w / 2,
        y: y + p.h,
        z: z + p.d / 2,
      };
    });
