import { type Chart, develop } from "../engine/map";
import { type Earth, NX, NZ } from "../engine/matter";
import type { Globe } from "./globe";
import type { Net, Path } from "./streets";
import {
  CANALS,
  DISTRICTS,
  type Home,
  HOMES,
  LAKES,
  RIVERS,
  VILLAGES,
  WAYS,
} from "./world";

/**
 * The whole country on one sheet. Where you have been it is a photo from the
 * air, and everywhere else a map that somebody has drawn. Everything in here
 * counts from the corner of the world.
 */
export interface Sight {
  x: number;
  z: number;
  /** So many pixels for one cell. */
  k: number;
}

const xs = [...WAYS, ...RIVERS].flatMap((w) => w.pts.map((p) => p[0]));
const zs = WAYS.flatMap((w) => w.pts.map((p) => p[1]));
/** You can't lose yourself further out than this. */
export const EDGE = {
  x0: Math.min(...xs) - 200,
  x1: Math.max(...xs) + 200,
  z0: Math.min(...zs, ...DISTRICTS.map((d) => d.at[1])) - 420,
  z1: Math.max(...zs) + 420,
};

const PAPER = "#a8bb8a";
const WATER = "#7fb0cf";
const BUILT = "#cdc4ae";
const INK = { dark: "rgba(18,24,16,.82)", light: "#fff" };
/** How a road looks on a map: its edge, its middle, and how wide at least. */
const LOOK: Record<Path["kind"], readonly [string, string, number]> = {
  bahn: ["#fff", "#2f6fbd", 4.2],
  road: ["#8a6a1c", "#f4cf5b", 3],
  main: ["#8f8672", "#fffdf4", 2],
  side: ["#a39a86", "#f6f1e4", 1.1],
  alley: ["#b6ad98", "#ebe4d3", 0.6],
  gap: ["", "", 0],
};
const ORDER = ["alley", "side", "main", "road", "bahn"] as const;

/** What the two lands are called that somebody made by hand. */
const NAMES: Record<Home, string> = { town: "Nuremberg", works: "Industry" };
/** Everything you could want to see that may be far away. */
export const SIGHTS = [
  ...(Object.keys(HOMES) as Home[]).map((h) => ({
    id: h as string,
    name: NAMES[h],
    x: (HOMES[h].c + 0.5) * NX,
    z: (HOMES[h].r + 0.5) * NZ,
  })),
  ...DISTRICTS.map((d) => ({
    id: d.id,
    // There is one Nuremberg already, and this is the real one.
    name: d.name.replace("Nuremberg, old town", "Old town"),
    x: d.at[0],
    z: d.at[1],
  })),
];
const round = (pen: CanvasRenderingContext2D, all: number[], r: number) => {
  const [x, y, w, h] = all;
  pen.beginPath();
  pen.moveTo(x + r, y);
  pen.arcTo(x + w, y, x + w, y + h, r);
  pen.arcTo(x + w, y + h, x, y + h, r);
  pen.arcTo(x, y + h, x, y, r);
  pen.arcTo(x, y, x + w, y, r);
  pen.closePath();
};

export function createRegion(e: Earth, chart: Chart, globe: Globe, net: Net) {
  /** The photos, ready to be drawn. */
  const ready = new Map<string, [of: Uint8Array, as: HTMLCanvasElement]>();
  let roads: Partial<Record<Path["kind"], Path2D>> = {};
  let asOf = -1;
  const water = new Path2D();
  for (const r of RIVERS)
    r.pts.forEach(([x, z], i) => (i ? water.lineTo(x, z) : water.moveTo(x, z)));

  function streets() {
    if (asOf === globe.news) return;
    asOf = globe.news;
    roads = {};
    for (const p of net.all()) {
      const to = (roads[p.kind] ??= new Path2D());
      for (let i = 0; i < p.x.length; i++)
        if (i) to.lineTo(p.x[i], p.z[i]);
        else to.moveTo(p.x[i], p.z[i]);
    }
  }

  /** One sheet of it, as wide and as high as that. */
  function draw(
    pen: CanvasRenderingContext2D,
    w: number,
    h: number,
    { x, z, k }: Sight,
    way: {
      pts: ReadonlyArray<{ x: number; z: number; gap?: boolean }>;
      ink: string;
    } | null,
    dpr = 1,
    plain = false,
  ) {
    const o = globe.corner();
    const [x0, z0] = [x - w / 2 / k, z - h / 2 / k];
    const [x1, z1] = [x + w / 2 / k, z + h / 2 / k];
    const world = () =>
      pen.setTransform(dpr * k, 0, 0, dpr * k, -x0 * k * dpr, -z0 * k * dpr);
    pen.globalAlpha = 1;
    pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    pen.fillStyle = globe.on ? PAPER : "#1b1f22";
    pen.fillRect(0, 0, w, h);
    world();
    pen.lineJoin = pen.lineCap = "round";
    if (globe.on) country(pen, k, [x0, z0, x1, z1]);

    // Around you it is as sharp as the land itself, and always up to date.
    const live = globe.on
      ? [o.x + e.x0, o.z + e.z0, e.x1 - e.x0, e.z1 - e.z0]
      : [0, 0, NX, NZ];
    pen.imageSmoothingEnabled = k < 1;
    pen.fillStyle = pen.createPattern(chart.canvas, "repeat")!;
    pen.fillRect(live[0], live[1], live[2], live[3]);
    if (globe.on) lines(pen, k);

    if (way?.pts.length) {
      for (const [wide, ink] of [
        [6.5, "rgba(20,16,14,.55)"],
        [3.6, way.ink],
      ] as const) {
        pen.beginPath();
        way.pts.forEach((p, i) =>
          i ? pen.lineTo(p.x, p.z) : pen.moveTo(p.x, p.z),
        );
        pen.lineWidth = wide / k;
        pen.strokeStyle = ink;
        pen.stroke();
      }
    }
    pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (globe.on && !plain) names(pen, w, h, { x, z, k });
  }

  /** What somebody has drawn, and over it the photos. */
  function country(pen: CanvasRenderingContext2D, k: number, view: number[]) {
    streets();
    for (const d of DISTRICTS) {
      const [a, b, c, e2] = d.reach;
      round(pen, [d.at[0] + a, d.at[1] + b, c - a, e2 - b], 60);
      pen.fillStyle = BUILT;
      pen.fill();
    }
    pen.strokeStyle = pen.fillStyle = WATER;
    pen.lineWidth = Math.max(12, 2.4 / k);
    pen.stroke(water);
    for (const l of LAKES) {
      pen.beginPath();
      pen.ellipse(l.x, l.z, l.rx, l.rz, 0, 0, 7);
      pen.fill();
    }
    for (const c of CANALS)
      pen.fillRect(c.x0, c.z0, Math.max(c.x1 - c.x0, 2.4 / k), c.z1 - c.z0);
    for (const kind of ORDER) {
      const path = roads[kind];
      if (
        !path ||
        (kind === "alley" && k < 0.9) ||
        (kind === "side" && k < 0.3)
      )
        continue;
      const [edge, ink, least] = LOOK[kind];
      const half = { bahn: 7, road: 3.5, main: 3.6, side: 2.3, alley: 1.4 }[
        kind
      ];
      const wide = Math.max(half * 2, least / k);
      pen.lineWidth = wide + 1.6 / k;
      pen.strokeStyle = edge;
      pen.stroke(path);
      pen.lineWidth = wide;
      pen.strokeStyle = ink;
      pen.stroke(path);
    }
    pen.imageSmoothingEnabled = k < 2;
    globe.photos().forEach((photo, name) => {
      const [c, r] = name.split(",").map(Number);
      const [x, z] = [c * NX, r * NZ];
      if (x > view[2] || z > view[3] || x + NX < view[0] || z + NZ < view[1])
        return;
      let one = ready.get(name);
      if (one?.[0] !== photo) ready.set(name, (one = [photo, develop(photo)]));
      // A hair larger, so that nothing shines through between two of them.
      pen.drawImage(one[1], x, z, NX + 0.7 / k, NZ + 0.7 / k);
    });
  }
  /** From far away you would lose the big roads on a photo. */
  function lines(pen: CanvasRenderingContext2D, k: number) {
    pen.globalAlpha = Math.max(0, Math.min(1, 1.5 - k * 1.6));
    if (!pen.globalAlpha) return void (pen.globalAlpha = 1);
    for (const kind of ["road", "bahn"] as const) {
      const path = roads[kind];
      if (!path) continue;
      const [edge, ink, least] = LOOK[kind];
      pen.lineWidth = (least + 1.4) / k;
      pen.strokeStyle = edge;
      pen.stroke(path);
      pen.lineWidth = least / k;
      pen.strokeStyle = ink;
      pen.stroke(path);
    }
    pen.globalAlpha = 1;
  }

  function names(
    pen: CanvasRenderingContext2D,
    w: number,
    h: number,
    { x, z, k }: Sight,
  ) {
    const taken: Array<[number, number, number, number]> = [];
    const face = getComputedStyle(pen.canvas).fontFamily;
    const px = (a: number) => (a - x) * k + w / 2;
    const py = (b: number) => (b - z) * k + h / 2;
    /** If there is room for it. */
    const room = (a: number, b: number, wide: number, high: number) => {
      const box: (typeof taken)[0] = [
        a - wide / 2,
        b - high / 2,
        a + wide / 2,
        b + high / 2,
      ];
      if (box[0] < 2 || box[1] < 2 || box[2] > w - 2 || box[3] > h - 2)
        return false;
      const hit = taken.some(
        (t) => box[0] < t[2] && t[0] < box[2] && box[1] < t[3] && t[1] < box[3],
      );
      if (!hit) taken.push(box);
      return !hit;
    };
    const write = (
      text: string,
      a: number,
      b: number,
      font: string,
      ink = INK.light,
      around = INK.dark,
      turn = 0,
    ) => {
      pen.font = `${font} ${face}`;
      const wide = pen.measureText(text).width;
      const [c, s] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
      if (!room(a, b, wide * c + 12 * s + 4, wide * s + 12 * c + 3)) return;
      pen.save();
      pen.translate(a, b);
      pen.rotate(turn);
      pen.lineWidth = 3;
      pen.strokeStyle = around;
      pen.strokeText(text, 0, 0);
      pen.fillStyle = ink;
      pen.fillText(text, 0, 0);
      pen.restore();
    };
    taken.push([0, h - 16, NOTICE, h]);
    pen.textAlign = "left";
    pen.textBaseline = "alphabetic";
    pen.lineJoin = "round";
    pen.font = `500 8.5px ${face}`;
    pen.lineWidth = 2;
    pen.strokeStyle = "rgba(18,24,16,.5)";
    pen.strokeText("© OpenStreetMap", 7, h - 6);
    pen.fillStyle = "rgba(255,255,255,.92)";
    pen.fillText("© OpenStreetMap", 7, h - 6);
    // At the edge are the names of everything further away.
    for (const s of beyond({ x, z, k }, w, h)) {
      const wide = wideOf(s.name);
      taken.push([s.x - wide / 2, s.y - 11, s.x + wide / 2, s.y + 11]);
    }
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.lineJoin = "round";
    if (k < 1.3)
      for (const s of SIGHTS)
        if (!(s.id in HOMES) || k < 0.5)
          write(
            s.name,
            px(s.x),
            // You may be right there, and then your arrow is in the middle.
            py(s.z) - 15,
            `700 ${k < 0.35 ? 13 : 16}px`,
          );
    for (const p of net.all()) {
      const road = /^[AB] \d+$/.test(p.name);
      const named = !road && p.name && k > (p.kind === "road" ? 0.5 : 1.6);
      if (!road && (!named || p.kind === "alley")) continue;
      // Where on it there is room: every so often, and where it is straight.
      const every = (road ? 190 : 260) / k;
      for (let at = Math.min(every / 2, p.long / 2); at < p.long; at += every) {
        let i = 0;
        while (i < p.s.length - 2 && p.s[i + 1] < at) i++;
        const [a, b] = [
          px((p.x[i] + p.x[i + 1]) / 2),
          py((p.z[i] + p.z[i + 1]) / 2),
        ];
        if (a < 0 || b < 0 || a > w || b > h) continue;
        if (road) shield(p.name, a, b);
        else {
          const turn = Math.atan2(p.z[i + 1] - p.z[i], p.x[i + 1] - p.x[i]);
          const up = Math.abs(turn) > Math.PI / 2 ? turn + Math.PI : turn;
          if (p.long * k > p.name.length * 5)
            write(p.name, a, b, "600 10px", "#3a3424", "#fffdf4", up);
        }
      }
    }
    if (k > 0.2)
      for (const v of VILLAGES) {
        const p = [...net.all()].find((q) => q.name === v.way);
        if (!p) continue;
        const at = v.from + v.long / 2;
        let i = 0;
        while (i < p.s.length - 2 && p.s[i + 1] < at) i++;
        write(v.name, px(p.x[i]), py(p.z[i]) - 11, "600 11px");
      }
    if (k > 0.24)
      for (const l of LAKES)
        write(
          l.name,
          px(l.x),
          py(l.z),
          "italic 600 11px",
          "#e9f6ff",
          "#3f6f8e",
        );

    /** The signs that stand next to these roads: blue, or yellow. */
    function shield(text: string, a: number, b: number) {
      pen.font = `700 10px ${face}`;
      const wide = pen.measureText(text).width + 9;
      if (!room(a, b, wide + 6, 20)) return;
      const blue = text[0] === "A";
      round(pen, [a - wide / 2, b - 7.5, wide, 15], 3.5);
      pen.fillStyle = blue ? "#1f5fb4" : "#f6cb3c";
      pen.fill();
      pen.lineWidth = 1.2;
      pen.strokeStyle = blue ? "#fff" : "#2a2410";
      pen.stroke();
      pen.fillStyle = blue ? "#fff" : "#2a2410";
      pen.fillText(text, a, b + 0.5);
    }
  }

  return { draw };
}
export type Region = ReturnType<typeof createRegion>;

/** Keeps it over the country, and no closer than you can still read it. */
export function within(s: Sight, w: number): Sight {
  const k = Math.max(w / (EDGE.x1 - EDGE.x0), Math.min(5, s.k));
  return {
    k,
    x: Math.max(EDGE.x0, Math.min(EDGE.x1, s.x)),
    z: Math.max(EDGE.z0, Math.min(EDGE.z1, s.z)),
  };
}
/** So much room is for the people who have drawn all these streets. */
const NOTICE = 84;
/** So much room such a name takes, with its arrow. */
export const wideOf = (name: string) => name.length * 6.3 + 20;
/** What lies outside of the picture, and where its edge is on the way there. */
export function beyond(s: Sight, w: number, h: number, edge = 30) {
  const out: Array<{
    id: string;
    name: string;
    x: number;
    y: number;
    turn: number;
  }> = [];
  const far = (q: (typeof SIGHTS)[0]) => Math.hypot(q.x - s.x, q.z - s.z);
  for (const q of [...SIGHTS].sort((a, b) => far(a) - far(b))) {
    const [dx, dy] = [(q.x - s.x) * s.k, (q.z - s.z) * s.k];
    if (Math.abs(dx) < w / 2 && Math.abs(dy) < h / 2) continue;
    const t = Math.min(
      (w / 2 - edge) / Math.abs(dx || 1),
      (h / 2 - 12) / Math.abs(dy || 1),
    );
    const side = wideOf(q.name) / 2;
    const at = {
      x: Math.max(side, Math.min(w - side, w / 2 + dx * t)),
      y: h / 2 + dy * t,
    };
    // In that corner it says who has drawn the streets.
    if (at.y > h - 24) at.x = Math.max(at.x, NOTICE + side);
    // One word must not lie on another.
    const hit = out.some(
      (o) =>
        Math.abs(o.x - at.x) < side + wideOf(o.name) / 2 &&
        Math.abs(o.y - at.y) < 18,
    );
    if (hit) continue;
    out.push({ id: q.id, name: q.name, ...at, turn: Math.atan2(dy, dx) });
  }
  return out;
}
