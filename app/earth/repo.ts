import type { BuildingType } from "../game/types";
import { createShelf } from "../engine/keep";
import {
  AIR,
  ASPHALT,
  at,
  BLUE,
  CONCRETE,
  type Earth,
  GRASS,
  inside,
  LAMP,
  LEAF,
  NX,
  NY,
  NZ,
  type Piece,
  ROAD,
  ROCK,
  SHEET,
  SOIL,
  STEEL,
} from "../engine/matter";
import { fetchRepo, pageOf } from "./github";
import { COLOURS, pieceOf, SCALE, wallOf } from "./houses";
import type { Area, Door, Land, Tag } from "./lands";
import type { Level } from "./levels";
import type { Sign, Stop } from "./signs";
import { tree } from "./town";
import { field, G } from "./works";

/**
 * A repository as a city. Folders are districts, and every one of them stands
 * a step higher than the one around it. Files are houses: the longer the file,
 * the larger the house, and what it is for decides what kind of house it is.
 */
export interface File {
  path: string;
  bytes: number;
  /** The files that share this house, if there are several, and what most are. */
  inside?: string[];
  sort?: Sort;
  /** One of them that says which language they speak. */
  like?: string;
}
export interface Repo {
  /** owner/name */
  name: string;
  /** Which state of it this is, and where the next changes go. */
  sha: string;
  branch: string;
  /** What it is about, in the words of its owner. */
  about: string;
  files: File[];
  /** There is more than GitHub tells at once. */
  more: boolean;
  /** What changed lately: lines that came, and lines that went. */
  fresh: Record<string, [came: number, went: number]>;
  /** The latest changes, in the words of whoever made them. */
  news: Array<{ title: string; when: string }>;
}

// ── What a file is for ──────────────────────────────────────────────────────

export type Sort =
  | "start"
  | "code"
  | "door"
  | "test"
  | "look"
  | "words"
  | "rules"
  | "works"
  | "art";
export const SORTS: Record<
  Sort,
  { type: BuildingType; icon: string; name: string; why: string }
> = {
  start: { type: "church", icon: "⛪", name: "Readme", why: "Start here" },
  code: { type: "house", icon: "🏠", name: "Code", why: "Somebody lives here" },
  door: { type: "restaurant", icon: "🍽️", name: "Server", why: "It serves" },
  test: { type: "school", icon: "🏫", name: "Tests", why: "Exams, every day" },
  look: { type: "shop", icon: "🏪", name: "Styles", why: "For the eyes" },
  words: { type: "historical", icon: "📜", name: "Words", why: "To read" },
  rules: { type: "office", icon: "🏢", name: "Settings", why: "Bureaucracy" },
  works: { type: "factory", icon: "🏭", name: "Scripts", why: "They work" },
  art: { type: "museum", icon: "🏛️", name: "Pictures", why: "To look at" },
};
const ART =
  /\.(png|jpe?g|gif|webp|avif|svg|ico|icns|bmp|tiff?|psd|hdr|ktx2?|exr|mp3|wav|ogg|flac|m4a|mp4|webm|mov|glb|gltf|obj|fbx|stl|blend|vox|ttf|otf|woff2?|eot|swp|wasm|zip|gz|jar|bin|exe|dll|so|dylib)$/i;
const RULES: Array<[RegExp, Sort]> = [
  [/(^|\/)readme[^/]*$/i, "start"],
  [ART, "art"],
  [/(^|\/)(tests?|__tests__|specs?|e2e|cypress)\//i, "test"],
  [/([._-](test|spec)s?\.\w+|(^|\/)test_[^/]+)$/i, "test"],
  [/^\.github\/workflows\/|\.(sh|bash|zsh|fish|ps1|bat|cmd|mk|nix)$/i, "works"],
  [/(^|\/)(makefile|dockerfile|jenkinsfile|procfile|vagrantfile)/i, "works"],
  [/\.(css|scss|sass|less|styl)$/i, "look"],
  [/(^|\/)(api|routes?|controllers?|endpoints|handlers)\/.+\.\w+$/i, "door"],
  [/\.(mdx?|txt|rst|adoc|org|tex|pdf|docx?)$/i, "words"],
  [/(^|\/)(licen[sc]e|copying|authors|changelog|notice)[^/]*$/i, "words"],
  [
    /\.(jsonc?|ya?ml|toml|ini|cfg|conf|env|lockb?|xml|plist|csv|tsv)$/i,
    "rules",
  ],
  [/(^|\/)\.[^/]+$|(^|\/)[^/.]+$/, "rules"],
];
export const sortOf = (path: string): Sort =>
  RULES.find(([is]) => is.test(path))?.[1] ?? "code";
/** Every language has its colour. The others get one by their name. */
const PAINT: Record<string, number> = {
  ...{
    ts: 0,
    mts: 0,
    tsx: 1,
    jsx: 1,
    vue: 1,
    svelte: 1,
    js: 2,
    mjs: 2,
    cjs: 2,
  },
  ...{ html: 2, py: 3, ipynb: 3, go: 4, c: 4, h: 4, cpp: 4, rs: 5, java: 5 },
};
function paint(path: string) {
  const end = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
  let n = 0;
  for (let i = 0; i < end.length; i++) n = n * 31 + end.charCodeAt(i);
  return COLOURS[PAINT[end] ?? n % COLOURS.length];
}
export const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);
/** Roughly, because GitHub only tells how many letters there are. */
export function linesOf({ path, bytes }: File) {
  if (ART.test(path) || path.endsWith("*"))
    return Math.min(1500, Math.sqrt(bytes) * 0.9);
  return Math.max(1, Math.min(12_000, bytes / 32));
}

// ── The plan ────────────────────────────────────────────────────────────────

export interface House {
  file: File;
  sort: Sort;
  p: Piece;
  x: number;
  y: number;
  z: number;
  /** In front of the door, and which way you look from there. */
  door: { x: number; z: number; yaw: number };
}
export interface District {
  path: string;
  name: string;
  /** How deep it is nested, and with that how high it stands. */
  up: number;
  files: number;
  lines: number;
  x: number;
  z: number;
  w: number;
  d: number;
}
/** A piece of ground, and how many steps up it lies. */
interface Ground {
  x: number;
  z: number;
  w: number;
  d: number;
  up: number;
}
export interface Plan {
  houses: House[];
  districts: District[];
  /** What has streets around it. */
  blocks: Ground[];
  /** The streets that houses stand on. */
  lanes: Ground[];
  x: number;
  z: number;
  w: number;
  d: number;
  /** You arrive where the files lie that belong to no folder. */
  station: { x: number; z: number };
}
interface Folder {
  path: string;
  name: string;
  files: File[];
  dirs: Folder[];
}
/** Something with a size that can be put somewhere. */
interface Block {
  w: number;
  d: number;
  lay(x: number, z: number, to: Plan): void;
}

/** Where the city may stand, and the line of the S-Bahn south of it. */
const ROOM = { x0: 14, x1: 562, z0: 14, z1: 422 };
const LINE = 447;
const WIDE = [9, 5, 4, 3];
const wide = (up: number) => WIDE[Math.min(up, WIDE.length - 1)];

function sorted(files: File[], part: string): Folder {
  const top: Folder = { path: "", name: "", files: [], dirs: [] };
  const known = new Map([["", top]]);
  const folder = (path: string): Folder => {
    const old = known.get(path);
    if (old) return old;
    const cut = path.lastIndexOf("/");
    const f = { path, name: path.slice(cut + 1), files: [], dirs: [] };
    known.set(path, f);
    folder(cut < 0 ? "" : path.slice(0, cut)).dirs.push(f);
    return f;
  };
  for (const f of files) {
    const cut = f.path.lastIndexOf("/");
    folder(cut < 0 ? "" : f.path.slice(0, cut)).files.push(f);
  }
  return known.get(part) ?? top;
}
/**
 * A folder with nothing in it but another folder is only a longer name. And one
 * with a single file in it is a house in the street of its parent.
 */
function short(f: Folder): Folder {
  let g = f;
  while (g.path && !g.files.length && g.dirs.length === 1) {
    const [only] = g.dirs;
    g = { ...only, name: `${g.name}/${only.name}` };
  }
  const dirs = g.dirs.map(short);
  const alone = (q: Folder) => q.files.length === 1 && !q.dirs.length;
  return {
    ...g,
    files: [...g.files, ...dirs.filter(alone).map((q) => q.files[0])],
    dirs: dirs.filter((q) => !alone(q)),
  };
}
const count = (f: Folder): [files: number, lines: number] =>
  f.dirs
    .map(count)
    .reduce(
      ([a, b], [c, d]) => [a + c, b + d],
      [
        f.files.reduce((n, g) => n + (g.inside?.length ?? 1), 0),
        f.files.reduce((n, g) => n + linesOf(g), 0),
      ],
    );
/** Many files in one house. It looks like what most of them are. */
function together(path: string, all: File[]): File {
  const inside = all.flatMap((f) => f.inside ?? [f.path]);
  const sums = new Map<Sort, number>();
  for (const p of inside) {
    const sort = sortOf(p);
    sums.set(sort, (sums.get(sort) ?? 0) + 1);
  }
  const [[sort]] = Array.from(sums).sort((a, b) => b[1] - a[1]);
  const bytes = all.reduce((n, f) => n + f.bytes, 0);
  const like = inside.find((p) => sortOf(p) === sort);
  return { path, bytes, inside, like, sort: sort === "start" ? "words" : sort };
}
/** One museum is enough for all the pictures of a folder. */
function hang(f: Folder): Folder {
  const art = f.files.filter((g) => ART.test(g.path));
  const files =
    art.length < 3
      ? f.files
      : [
          ...f.files.filter((g) => !ART.test(g.path)),
          together(`${f.path && `${f.path}/`}*`, art),
        ];
  return { ...f, files, dirs: f.dirs.map(hang) };
}
/** Only so many folders of one folder stand on their own. */
const DOORS = 60;
/**
 * A large repository has more files than there is room. So the largest folders
 * get streets of their own, one after the other, until the city is full. What
 * is in the others lives together in one house, and so do the small files.
 */
function gather(top: Folder, lines: Map<Folder, number>, room: number): Folder {
  const under = (f: Folder): File[] => [...f.files, ...f.dirs.flatMap(under)];
  const large = (dirs: Folder[]) =>
    [...dirs].sort((a, b) => lines.get(b)! - lines.get(a)!);
  const open = new Set<Folder>();
  let next = [top];
  let used = 1;
  while (next.length) {
    const [f, ...others] = next;
    next = others;
    const cost = Math.min(f.files.length, 6) + Math.min(f.dirs.length, DOORS);
    if (open.size && used + cost > room * 0.7) continue;
    open.add(f);
    used += cost - 1;
    next = large([...next, ...large(f.dirs).slice(0, DOORS)]);
  }
  // Half of the city is given away. The rest is for the longest files.
  const all = Array.from(open).flatMap((f) => f.files);
  all.sort((a, b) => linesOf(b) - linesOf(a));
  const own = new Set(all.slice(0, Math.max(0, room - open.size)));
  const build = (f: Folder): Folder => {
    const files = [...f.files].sort((a, b) => linesOf(b) - linesOf(a));
    const alone = files.filter(
      (g, i) => i < 3 || own.has(g) || sortOf(g.path) === "start",
    );
    const shut = large(f.dirs.filter((g) => !open.has(g)));
    const small = [
      ...files.filter((g) => !alone.includes(g)),
      ...shut.slice(DOORS).flatMap(under),
    ];
    if (small.length > 1)
      alone.push(together(`${f.path && `${f.path}/`}…`, small));
    else alone.push(...small);
    for (const g of shut.slice(0, DOORS))
      alone.push(together(`${g.path}/`, under(g)));
    return {
      ...f,
      files: alone,
      dirs: f.dirs.filter((g) => open.has(g)).map(build),
    };
  };
  return build(top);
}

/**
 * How large it looks. A whole folder in one house can hold millions of lines,
 * so from here on it only grows slowly, but you still see which one holds more.
 */
function sizeOf(f: File) {
  const lines = f.inside && f.sort !== "art" ? f.bytes / 32 : linesOf(f);
  const much = 3000;
  return f.inside && lines > much
    ? much * (1 + 0.9 * Math.log2(lines / much))
    : lines;
}
/** How large a file is as a house. `k` makes the whole city smaller. */
function houseOf(file: File, k: number) {
  const lines = sizeOf(file);
  const sort = file.sort ?? sortOf(file.path);
  const side = (4.2 + Math.min(22, Math.sqrt(lines) * 0.3)) * k;
  const floors = Math.max(1, Math.round(Math.cbrt(lines) * 0.62));
  const [w, d, most] = {
    start: [Math.max(9, side * 1.2) | 1, Math.max(15, side * 2.1), 1],
    code: [side, side * 1.25, 20],
    door: [side * 1.1, side * 1.2, 3],
    test: [side * 1.5, side, 4],
    look: [side * 1.2, side, 3],
    words: [side * 1.1, side * 1.2, 5],
    rules: [side, side, 9],
    works: [side * 1.5, side * 1.2, 2],
    art: [side * 1.2, side * 1.2, 2],
  }[sort];
  const n = Math.min(most, floors);
  // A really long file is a tower of glass. You see it from everywhere.
  const type = sort === "code" && n > 5 ? "office" : SORTS[sort].type;
  const roomy = /church|museum|factory/.test(type) ? 9 : 5;
  const size = (v: number) => Math.max(roomy, Math.round(v));
  const [width, height] = [
    size(w) | Number(/house|hist|rest/.test(type)),
    size(d),
  ];
  /** How it looks. Only made for the ones that get built. */
  const look = (turn: number) =>
    pieceOf({
      ...{ id: file.path, name: "", type, floors: n, turn },
      ...{ width: width / SCALE, height: height / SCALE, interactable: true },
      ...{ position: { x: 0, y: 0 }, color: paint(file.like ?? file.path) },
    });
  return { file, sort, look, w: width, d: height };
}

/** Puts houses side by side in rows, about as wide as they are deep. */
function rows<T extends { w: number; d: number }>(all: T[], shape: number) {
  const gap = 1;
  const widest = Math.max(...all.map((b) => b.w));
  const area = all.reduce((n, b) => n + (b.w + gap) * (b.d + gap), 0);
  let best: { rows: T[][]; w: number; d: number } | null = null;
  for (let i = 0; i < 14; i++) {
    const most = Math.max(widest, Math.sqrt(area * shape) * (0.8 + i * 0.07));
    const out: T[][] = [];
    let x = Infinity;
    for (const b of all) {
      if (x + b.w > most) {
        out.push([]);
        x = 0;
      }
      out[out.length - 1].push(b);
      x += b.w + gap;
    }
    const w = Math.max(
      ...out.map((r) => r.reduce((n, b) => n + b.w + gap, -gap)),
    );
    const d = out.reduce(
      (n, r) => n + Math.max(...r.map((b) => b.d)) + gap,
      -gap,
    );
    if (!best || Math.max(w / shape, d) < Math.max(best.w / shape, best.d))
      best = { rows: out, w, d };
  }
  return best!;
}

/**
 * The files of one folder. The large ones look south, out of the district, and
 * behind them there are two rows to every street.
 */
function lane(f: Folder, up: number, k: number): Block | null {
  if (!f.files.length) return null;
  const all = f.files
    .map((g) => houseOf(g, k))
    // The readme is always in front, wherever you get off the train.
    .sort(
      (a, b) =>
        Number(b.sort === "start") - Number(a.sort === "start") ||
        b.d - a.d ||
        b.w - a.w,
    );
  const street = 4;
  const garden = 2;
  const plan = rows(all, 1.35);
  let d = 0;
  // From the south to the north. Two rows look at each other, and then two
  // turn their backs on each other.
  const stripes = plan.rows.map((row, i) => {
    const deep = Math.max(...row.map((h) => h.d));
    if (i) d += i % 2 ? garden : street;
    const from = d;
    d += deep;
    return { row, deep, from, south: i % 2 === 0 };
  });
  return {
    w: plan.w,
    d,
    lay(x, z, to) {
      for (const { row, deep, from, south } of stripes) {
        const top = z + d - from - deep;
        if (south && from)
          to.lanes.push({ x, z: top + deep, w: plan.w, d: street, up });
        let a = x;
        for (const { file, sort, look, w, d } of row) {
          const b = south ? top + deep - d : top;
          to.houses.push({
            ...{ file, sort, x: a, y: G + up, z: b },
            p: look(south ? 2 : 0),
            door: {
              x: a + (w >> 1) + 0.5,
              z: south ? b + d + 1.5 : b - 1.5,
              yaw: south ? Math.PI : 0,
            },
          });
          a += w + 1;
        }
      }
    },
  };
}
/** Puts blocks next to each other so that little ground stays empty. */
function pack(all: Block[], gap: number, shape: number) {
  const widest = Math.max(...all.map((b) => b.w)) + gap;
  const area = all.reduce((n, b) => n + (b.w + gap) * (b.d + gap), 0);
  type Spot = { b: Block; x: number; z: number };
  let best: { spots: Spot[]; w: number; d: number } | null = null;
  for (let i = 0; i < 18; i++) {
    const most = Math.max(widest, Math.sqrt(area * shape) * (0.9 + i * 0.04));
    /** How far down every column is built over. */
    const edge = new Int32Array(Math.ceil(most));
    const spots = all.map((b) => {
      const w = b.w + gap;
      let [x, z] = [0, Infinity];
      for (let a = 0; a + w <= edge.length; a++) {
        if (a && edge[a] === edge[a - 1]) continue;
        const low = Math.max(...Array.from(edge.subarray(a, a + w)));
        if (low < z) [x, z] = [a, low];
      }
      edge.fill(z + b.d + gap, x, x + w);
      return { b, x, z };
    });
    const w = Math.max(...spots.map((s) => s.x + s.b.w));
    const d = Math.max(...spots.map((s) => s.z + s.b.d));
    if (!best || Math.max(w / shape, d) < Math.max(best.w / shape, best.d))
      best = { spots, w, d };
  }
  return best!;
}
/** A district: its own street, and the districts inside of it. */
function district(
  f: Folder,
  up: number,
  k: number,
  shape: number,
  inner = 1.25,
): Block {
  const own = lane(f, up, k);
  const dirs = f.dirs.map((g) => district(g, up + 1, k, inner));
  const all = [...(own ? [own] : []), ...dirs.sort((a, b) => b.d - a.d)];
  const gap = wide(up);
  const edge = up ? 2 : gap;
  const plan = pack(all, gap, shape);
  const [w, d] = [plan.w + edge * 2, plan.d + edge * 2];
  return {
    w,
    d,
    lay(x, z, to) {
      const [files, lines] = count(f);
      const { path, name } = f;
      to.districts.push({ path, name, up, files, lines, x, z, w, d });
      // It grows away from the station, so the first ones are close to it.
      for (const q of plan.spots) {
        const [a, b] = [x + edge + q.x, z + d - edge - q.z - q.b.d];
        to.blocks.push({ x: a, z: b, w: q.b.w, d: q.b.d, up });
        q.b.lay(a, b, to);
      }
    },
  };
}

/** Where everything stands. The same repository always gives the same city. */
export function plan(files: File[], part = ""): Plan {
  // GitHub sorts them already. Nothing should depend on that.
  const ordered = [...files].sort((a, b) => (a.path < b.path ? -1 : 1));
  const all = hang(short(sorted(ordered, part)));
  const [w, d] = [ROOM.x1 - ROOM.x0, ROOM.z1 - ROOM.z0];
  const to: Plan = {
    ...{ houses: [], districts: [], blocks: [], lanes: [] },
    ...{ x: ROOM.x0, z: ROOM.z0, w, d, station: { x: 300, z: LINE } },
  };
  if (!files.length) return to;
  const lines = new Map<Folder, number>();
  const weigh = (f: Folder): number => {
    let n = f.files.reduce((n, g) => n + linesOf(g), 0);
    for (const g of f.dirs) n += weigh(g);
    lines.set(f, n);
    return n;
  };
  weigh(all);
  for (const room of [1000, 760, 580, 440, 330, 240, 160, 90, 40]) {
    const some = gather(all, lines, room);
    const fit = (k: number) =>
      [1.3, 1.6, 2]
        .map((shape) => () => district(some, 0, k, 1.34, shape))
        .reduce<Block | null>((found, make) => {
          if (found) return found;
          const b = make();
          return b.w <= w && b.d <= d ? b : null;
        }, null);
    let [low, high] = [0.62, 1.3];
    let best = fit(low);
    if (!best) continue;
    // As large as they can be. Four guesses are close enough.
    for (let i = 0; i < 4; i++) {
      const k = (low + high) / 2;
      const b = fit(k);
      if (b) [best, low] = [b, k];
      else high = k;
    }
    to.w = best.w;
    to.d = best.d;
    to.x = Math.round(ROOM.x0 + (w - best.w) / 2);
    to.z = ROOM.z1 - best.d;
    best.lay(to.x, to.z, to);
    const first = to.houses.find((h) => h.sort === "start") ?? to.houses[0];
    const x = first.x + (first.p.w >> 1) + 14;
    to.station.x = Math.max(44, Math.min(NX - 44, x));
    return to;
  }
  return to;
}

// ── The city itself ─────────────────────────────────────────────────────────

let now: Repo = {
  ...{ name: "", sha: "", branch: "HEAD", about: "" },
  files: [],
  more: false,
  fresh: {},
  news: [],
};
/** The folder this city is made of, if it isn't the whole repository. */
let only = "";
let here: Plan = plan([]);
export const repo = () => now;
export const city = () => here;
export const part = () => only;
export function show(next: Repo, part = "") {
  now = next;
  // Folders can be gone tomorrow.
  only = next.files.some((f) => f.path.startsWith(`${part}/`)) ? part : "";
  here = plan(next.files, only);
  Object.assign(land, places());
}

const dice = (x: number, z: number) => {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
export function shape(e: Earth) {
  const { cells } = e;
  for (let z = 0; z < NZ; z++)
    for (let x = 0; x < NX; x++) {
      for (let y = 0; y < G - 1; y++)
        cells[at(x, y, z)] = y < G - 9 ? ROCK : SOIL;
      cells[at(x, G - 1, z)] = field(x, z);
    }
  const { x, z, w, d, station } = here;
  const set = (x: number, y: number, z: number, m: number) => {
    if (inside(x, y, z)) cells[at(x, y, z)] = m;
  };
  const fill = (s: Omit<Ground, "up">, y: number, m: number) => {
    for (let b = s.z; b < s.z + s.d; b++)
      for (let a = s.x; a < s.x + s.w; a++) set(a, y, b, m);
  };
  const wider = ({ x, z, w, d, up }: Ground, n: number) => ({
    ...{ x: x - n, z: z - n, w: w + 2 * n, d: d + 2 * n, up },
  });
  const { houses, districts, blocks, lanes } = here;
  // The green around the city, and a step up for every folder in a folder.
  fill(wider({ x, z, w, d, up: 0 }, 4), G - 1, GRASS);
  const high = Math.max(0, ...districts.map((q) => q.up));
  for (let up = 0; up <= high; up++) {
    const y = G - 1 + up;
    const here = (s: Ground) => s.up === up;
    for (const q of districts.filter(here)) {
      if (up) fill(q, y - 1, SOIL);
      fill(q, y, up ? ROAD : GRASS);
      if (up) fill(wider(q, -1), y, GRASS);
    }
    // First all the streets, then the pavements, so they join where they meet.
    const gap = wide(up);
    const mine = blocks.filter(here);
    const clip = (s: Ground) => {
      for (let b = s.z; b < s.z + s.d; b++)
        for (let a = s.x; a < s.x + s.w; a++)
          if (inside(a, y, b) && cells[at(a, y, b)] === GRASS)
            cells[at(a, y, b)] = gap > 4 ? ASPHALT : ROAD;
    };
    mine.forEach((s) => clip(wider(s, gap)));
    if (gap > 4) mine.forEach((s) => fill(wider(s, gap > 6 ? 2 : 1), y, ROAD));
    mine.forEach((s) => fill(s, y, GRASS));
    lanes.filter(here).forEach((s) => fill(s, y, ROAD));
  }
  // The way from the station into the city, and the square in front of it.
  const mid = station.x - 14;
  fill({ x: mid - 2, z: z + d - 4, w: 9, d: station.z - z - d }, G - 1, ROAD);
  fill({ x: mid, z: z + d - 6, w: 5, d: station.z - z - d }, G - 1, ASPHALT);
  fill({ x: station.x - 24, z: station.z - 10, w: 48, d: 17 }, G - 1, ROAD);

  for (const h of houses) {
    const { p } = h;
    for (let c = 0; c < p.d; c++)
      for (let j = 0; j < p.h; j++)
        for (let a = 0; a < p.w; a++) {
          const m = p.cells[a + p.w * (j + p.h * c)];
          if (m && h.y + j < NY) set(h.x + a, h.y + j, h.z + c, m);
        }
    crown(h, set);
    if (now.fresh[h.file.path]) flag(h, set, e);
  }
  // A park, wherever nobody builds.
  for (let b = z; b < z + d - 5; b += 6)
    for (let a = x; a < x + w - 5; a += 6) {
      const n = dice(a, b);
      if (n > 0.55) continue;
      const y = e.top(a + 2.5, b + 2.5);
      const free = [0, 2, 4].every((i) =>
        [0, 2, 4].every(
          (k) =>
            e.get(a + i, y - 1, b + k) === GRASS &&
            e.get(a + i, y, b + k) === AIR &&
            e.get(a + i, y + 5, b + k) === AIR,
        ),
      );
      if (!free) continue;
      const p = tree(6 + Math.floor(n * 8));
      for (let c = 0; c < p.d; c++)
        for (let j = 0; j < p.h; j++)
          for (let i = 0; i < p.w; i++) {
            const m = p.cells[i + p.w * (j + p.h * c)];
            if (m) set(a + i, y + j, b + c, m);
          }
    }
  // Lamps around every block, where the pavement is.
  for (const s of blocks) {
    if (s.up > 1) continue;
    const y = G + s.up;
    for (let t = 6; t < s.w + s.d; t += 26)
      for (const [a, b] of [
        [s.x + t, s.z - 1],
        [s.x + s.w - t, s.z + s.d],
        [s.x - 1, s.z + t],
        [s.x + s.w, s.z + s.d - t],
      ]) {
        if (a < s.x - 1 || a > s.x + s.w || b < s.z - 1 || b > s.z + s.d)
          continue;
        if (e.get(a, y - 1, b) !== ROAD || e.get(a, y, b) !== AIR) continue;
        for (let j = 0; j < 4; j++) set(a, y + j, b, CONCRETE);
        set(a, y + 4, b, LAMP);
      }
  }
  e.fresh();
}
/**
 * Towers get ribs in the colour of their language, so you can tell them apart.
 * And a flat roof is a place, too: a garden, or power for the lift.
 */
function crown(
  { file, sort, x, y, z, p }: House,
  set: (x: number, y: number, z: number, m: number) => void,
) {
  const [w, d, top] = [p.w, p.d, p.h - 2];
  const cell = (a: number, j: number, c: number) =>
    p.cells[a + w * (j + p.h * c)];
  const flat = cell(w >> 1, top, d >> 1) === CONCRETE;
  if (!flat || cell(w >> 1, top + 1, d >> 1) !== AIR) return;
  if (sort === "code") {
    const rib = wallOf(paint(file.like ?? file.path));
    for (let j = 2; j <= top + 1; j++)
      for (let c = 0; c < d; c++)
        for (let a = 0; a < w; a++) {
          const side = c % (d - 1) ? a % (w - 1) === 0 : true;
          if (side && (c % (d - 1) ? c : a) % 4 === 0)
            set(x + a, y + j, z + c, rib);
        }
  }
  if (w < 8 || d < 8) return;
  const n = dice(x, z);
  // The lift, in one corner.
  const lift = (a: number, c: number) =>
    a > w - 5 && a < w - 1 && c > d - 5 && c < d - 1;
  for (let c = 1; c < d - 1; c++)
    for (let a = 1; a < w - 1; a++) {
      const at = [x + a, y + top, z + c] as const;
      if (lift(a, c)) {
        for (const j of [1, 2]) set(at[0], at[1] + j, at[2], CONCRETE);
        set(at[0], at[1] + 3, at[2], SHEET);
      } else if (n < 0.62 ? c < d * 0.62 || n < 0.35 : c < d * 0.3) {
        set(...at, a % 7 === 3 && n < 0.2 ? ROAD : GRASS);
        const grows = dice(at[0] * 3, at[2] * 7);
        if (grows > 0.86) set(at[0], at[1] + 1, at[2], LEAF);
        if (grows > 0.96) set(at[0], at[1] + 2, at[2], LEAF);
      } else if (c % 3 && a > 1 && a < w - 2)
        set(at[0], at[1] + 1, at[2], BLUE);
    }
}
/** Something changed in there lately: a flag on the roof, with a light. */
function flag(
  h: House,
  set: (x: number, y: number, z: number, m: number) => void,
  e: Earth,
) {
  const [a, b] = [h.x + (h.p.w >> 1), h.z + (h.p.d >> 1)];
  let y = Math.min(NY - 8, h.y + h.p.h + 2);
  while (y > G && e.get(a, y - 1, b) === AIR) y--;
  for (let j = 0; j < 5; j++) set(a, y + j, b, STEEL);
  for (const i of [1, 2]) for (const j of [3, 4]) set(a + i, y + j, b, BLUE);
  set(a, y + 5, b, LAMP);
}

// ── As a land in the game ───────────────────────────────────────────────────

const shelf = createShelf("earthworks", "town");
/** This game itself. Whoever wants to know how it is made can walk through. */
export const OURS = "ilyadorosh/cash-tropic";
let asked = { name: OURS, part: "" };
/** The next city that gets built. It can also be a single folder. */
export const ask = (name: string, part = "") => void (asked = { name, part });
export const wanted = () => titled(asked.name, asked.part);
/** What is written on the sign when you arrive. */
export const signed = () => now.name && titled(now.name, only);
const titled = (name: string, part: string) =>
  part ? `${name.split("/")[1]} / ${part}` : name;
/** The last one that couldn't be fetched, and why. */
let missed: { name: string; why: string } | null = null;
export const trouble = () => missed;
export const calm = () => void (missed = null);
const YOUNG = 10 * 60_000;

async function open() {
  // Somebody may ask for the next one while this one is still on its way.
  const want = asked;
  type Kept = { repo: Repo; when: number; part: string };
  const kept = await shelf.get<Kept>("repo", "about").catch(() => undefined);
  const mine = kept?.repo.name === want.name ? kept : undefined;
  let next = mine && Date.now() - mine.when < YOUNG ? mine.repo : null;
  let when = mine?.when ?? 0;
  calm();
  if (!next)
    try {
      next = await fetchRepo(want.name);
      when = Date.now();
    } catch (why) {
      // Better the city from yesterday than none.
      if (!mine) {
        const text =
          why instanceof Error ? why.message : "It can't be fetched.";
        missed = { name: want.name, why: text };
        asked = { name: now.name || OURS, part: only };
        throw why;
      }
      next = mine.repo;
    }
  show(next, want.part);
  const about: Kept = { repo: next, when, part: only };
  if (when !== mine?.when || only !== mine.part)
    await shelf.put("repo", "about", about).catch(() => {});
  return { same: mine?.repo.sha === next.sha && mine.part === only };
}

export const few = (n: number) => Math.round(n).toLocaleString("en");
/** Lines are only guessed, so nobody should think they were counted. */
export const about = (n: number) =>
  few(Number(n.toPrecision(n < 1000 ? 1 : 2)));
const iconOf = (h: House) => SORTS[h.sort].icon;
/** What it says at the door. If several share it, how many they are. */
export const titleOf = ({ path, inside }: File) => {
  const n = few(inside?.length ?? 0);
  if (path.endsWith("*")) return `${n} pictures`;
  if (path.endsWith("…")) return `${n} small files`;
  if (path.endsWith("/")) return `${path} · ${n} files`;
  // Half of all files are called index or route. The folder says which one.
  const short = nameOf(path);
  const common = /^(index|route|page|layout|mod|main|__init__|styles?)\./i;
  return common.test(short) ? path.split("/").slice(-2).join("/") : short;
};
const find = (path: string) =>
  here.houses.find(
    ({ file }) => file.path === path || file.inside?.includes(path),
  );
const most = (all: House[], by: (h: House) => number) =>
  all.reduce<House | null>((a, b) => (!a || by(b) > by(a) ? b : a), null);
/** The three houses that tell the most about a repository. */
export function sights() {
  const own = here.houses.filter((h) => !h.file.inside);
  const lines = (h: House) =>
    h.sort === "art" || h.sort === "rules" ? 0 : linesOf(h.file);
  const hot = (h: House) => {
    const [came, went] = now.fresh[h.file.path] ?? [0, 0];
    return h.sort === "rules" ? 0 : came + went;
  };
  const news = most(own, hot);
  return {
    start: own.find((h) => h.sort === "start") ?? null,
    big: most(own, lines),
    news: news && hot(news) ? news : null,
  };
}
const stopAt = (h: House, icon: string, name = titleOf(h.file)): Stop => ({
  ...{ id: h.file.path, name, icon, x: h.door.x - 0.5, z: h.door.z - 0.5 },
  yaw: h.door.yaw,
});

let tags: Tag[] = [];
let doors: Door[] = [];
function places() {
  const { station, houses, districts, x, z, w, d } = here;
  const { start, big, news } = sights();
  const inner = districts.filter((q) => q.up);
  const main = inner.filter((q) => q.up === 1);
  tags = [
    ...houses.map((h) => ({
      text: `${iconOf(h)} ${titleOf(h.file)}`,
      ...{ x: h.x + h.p.w / 2, y: h.y + h.p.h, z: h.z + h.p.d / 2 },
      far: 80,
    })),
    ...inner.map((q) => ({
      text: `📁 ${q.up > 1 ? q.name : q.path}`,
      ...{ x: q.x + q.w / 2, y: G + 26, z: q.z + q.d / 2 },
      far: [0, 480, 210][q.up] ?? 120,
    })),
  ];
  doors = houses.map((h) => ({
    id: h.file.path,
    label: `${h.file.inside ? "Look at" : "Read"} ${titleOf(h.file)}`,
    ...{ x: h.door.x, y: h.y, z: h.door.z },
  }));
  const signs: Sign[] = inner
    .filter((q) => q.files > 2)
    .map((q) => ({
      ...{ x: q.x + 4.5, y: G + q.up, z: q.z + q.d + 0.5 },
      title: q.path,
      de: `Hier wohnen ${few(q.files)} Dateien.`,
      en: `${few(q.files)} files live here, with about ${about(q.lines)} lines.`,
      links: [["This folder on GitHub", pageOf(now, q.path, "tree")]],
    }));
  if (start)
    signs.push({
      ...{ x: start.door.x + 3, y: start.y, z: start.door.z },
      title: "Lies mich!",
      de: "Lies mich! Hier fängt alles an.",
      en: "Read me! Everything starts here.",
      more: "Go up to the church and knock. Every house in this city is a file.",
    });
  const areas: Area[] = [...inner]
    .sort((a, b) => b.up - a.up)
    .map((q) => ({
      name: q.path,
      ...{ x: q.x + q.w / 2, z: q.z + q.d / 2, r: q.w / 2, d: q.d / 2 },
    }));
  const stops: Stop[] = [
    {
      ...{ id: "platform", name: "Station", icon: "🚉" },
      ...{ x: station.x - 14, z: station.z - 12, yaw: Math.PI },
    },
    ...(start ? [stopAt(start, "⛪")] : []),
    ...(big ? [stopAt(big, "🐘", `The biggest: ${titleOf(big.file)}`)] : []),
    ...(news ? [stopAt(news, "🚩", `The newest: ${titleOf(news.file)}`)] : []),
    ...main.slice(0, 14).map((q) => ({
      ...{ id: q.path, name: q.path, icon: "📁", yaw: Math.PI },
      ...{ x: Math.round(q.x + q.w / 2), z: q.z + q.d + 3 },
      pin: [q.x + q.w / 2, q.z + q.d / 2] as [number, number],
    })),
  ];
  // Whatever you can drive stands along the line, where there is still room.
  const side = station.x < NX / 2 ? 1 : -1;
  const park = (n: number) => station.x + side * n;
  const at = { x: station.x - 13.5, z: station.z - 12, yaw: Math.PI };
  return {
    ...{ signs, areas, stops, station, begin: at, arrive: at },
    fleet: [
      ["car", station.x - 4, station.z - 9, Math.PI / 2],
      ["drone", station.x + 8, station.z - 9, Math.PI],
      ["wheel", park(120), station.z, 2.6],
      ["dozer", park(80), station.z - 2, Math.PI],
      ["borer", park(160), station.z, 2.6],
      ["lifter", park(40), station.z - 4, 0.4],
    ],
    homes: [
      {
        ...{ x: x + w / 2, z: z + d / 2, y: G + 2 },
        ...{ many: 16, wide: Math.max(w, d) / 2 },
      },
    ],
  } satisfies Partial<Land>;
}
/** What there is to find out, about any repository. */
function levels(): Level[] {
  const { start, big, news } = sights();
  const level = (h: House, id: string, l: Partial<Level>): Level => ({
    ...{ id: `${now.name}/${only}:${id}`, icon: iconOf(h), place: signed() },
    ...{ title: `Read ${titleOf(h.file)}`, de: "", how: "", after: "" },
    ...{ at: [h.door.x, h.door.z], when: h.file.path, start: "platform" },
    ...l,
  });
  return [
    start &&
      level(start, "start", {
        de: "Geh zur Kirche und lies!",
        how: "The church is the README. It says what all of this is about.",
        after: "Now you know what it is about.",
      }),
    news &&
      level(news, "news", {
        icon: "🚩",
        title: `See what's new in ${titleOf(news.file)}`,
        de: "Was ist neu?",
        how: "A flag on the roof: something changed there lately.",
        after: "The houses with a flag are where the work is.",
      }),
    big &&
      level(big, "big", {
        icon: "🐘",
        title: `Find the biggest house: ${titleOf(big.file)}`,
        de: "Welches Haus ist das größte?",
        how: `About ${about(linesOf(big.file))} lines in one file.`,
        after:
          "Large houses are worth a look. Maybe two smaller ones would do.",
      }),
  ].filter((l): l is Level => !!l);
}

export const land: Land = {
  id: "repo",
  shape,
  open,
  levels,
  tags: () => tags,
  doors: () => doors,
  wall(x, y, z) {
    const h = here.houses.find(
      ({ p, ...h }) =>
        x >= h.x && x < h.x + p.w && z >= h.z && z < h.z + p.d && y >= h.y,
    );
    return h?.file.path ?? null;
  },
  way(id) {
    const h = find(id);
    return h ? stopAt(h, "") : null;
  },
  ways: [],
  voices: {
    any: [
      ["Ich wohne in Zeile 42.", "I live in line 42."],
      ["Das ist kein Fehler. Das ist neu.", "It's not a bug. It's new."],
      ["Wer hat das geschrieben? Ich!", "Who wrote this? I did!"],
      ["Mein Nachbar ist ein Test.", "My neighbour is a test."],
      ["Bei mir funktioniert es.", "It works at my place."],
      ["Wir ziehen nächste Woche um.", "We are moving next week."],
      ["Lies zuerst die Datei an der Kirche.", "Read the file at the church."],
      ["Hier war gestern noch nichts.", "Yesterday there was nothing here."],
    ],
    near: [],
    ouch: [
      ["Merge-Konflikt!", "Merge conflict!"],
      ["Ich glaube, das war ein Bug.", "I think that was a bug."],
      ["Erst fragen, dann schieben.", "Ask first, then push."],
    ],
  },
  far: G,
  ...places(),
};
