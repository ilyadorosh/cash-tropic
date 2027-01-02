import type { Road } from "../game/types";
import { boxOf, city, loose, pave, strangers, toMap } from "./city";
import {
  COLOURS,
  iconOf,
  KINDS,
  type Place,
  pieceOf,
  pack,
  SCALE,
} from "./houses";
import {
  AIR,
  ASPHALT,
  at,
  CONCRETE,
  type Earth,
  GRASS,
  isBuilt,
  keyOf,
  LAMP,
  LANE,
  LEAF,
  NY,
  type Piece,
  placeOf,
  STEEL,
  turned,
  WATER,
  WOOD,
} from "../engine/matter";
import type { Thing } from "./ours";
import { G } from "./works";

/** What the buttons need to know. */
export interface Grip {
  on: boolean;
  /** What you hold: its name, or nothing. */
  name: string;
  icon: string;
  text: string;
  /** From the map, so it has a size, storeys and a colour. */
  own: boolean;
  /** It was changed cell by cell. Its size is what it is. */
  worn: boolean;
  road: boolean;
  cells: number;
  back: number;
  clip: boolean;
  drawing: boolean;
}
export const NOTHING: Grip = {
  on: false,
  name: "",
  icon: "",
  text: "",
  own: false,
  worn: false,
  road: false,
  cells: 0,
  back: 0,
  clip: false,
  drawing: false,
};
type Point = [number, number, number];
interface Held {
  p: Piece;
  /** Which columns stand on something, and with which cell. One more is it. */
  feet: Piece;
  x: number;
  y: number;
  z: number;
  /** The building on the map, if it is one. */
  place?: Place;
  /** How far around your finger you took hold. */
  reach: number;
  from: Point;
}
/** A house that was built, not cut out, stands on all of its walls. */
function flat(p: Piece): Piece {
  const cells = new Uint8Array(p.w * p.d);
  for (let k = 0; k < p.d; k++)
    for (let i = 0; i < p.w; i++)
      cells[i + p.w * k] = Number(p.cells[i + p.w * p.h * k] !== AIR);
  return { w: p.w, h: 1, d: p.d, cells, cost: 0 };
}
/** How deep a foundation goes, if the ground isn't even. */
const DEEP = 12;
/** From a brick to a whole block of houses. */
const REACHES = [1, 3, 6, 12, 26];
interface Touch {
  x: number;
  y: number;
  x0: number;
  y0: number;
  /** Which part of what you hold is under the finger, and how high that is. */
  grab?: Point;
}

/**
 * Building with your hands: tap something and you hold it, pull and it comes
 * along, let go and it stands. It works on whatever stands in the world. What
 * comes from the map also goes back to the map.
 */
export function createBuild(
  e: Earth,
  hooks: {
    /** From the eye through a point on the screen. */
    ray(x: number, y: number): { eye: number[]; to: number[] } | null;
    look: { yaw: number; tilt: number; zoom: number };
    /** Is this the city whose map is in the database? */
    mapped(): boolean;
    tell(g: Grip): void;
    say(text: string): void;
    happened(what: string): void;
    /** Something changed, and wants to be kept. */
    changed(): void;
    buzz(): void;
  },
) {
  const focus = { x: 0, y: 0, z: 0 };
  let on = false;
  let held: Held | null = null;
  /** What was in the air where the held piece stands now. */
  let under = new Map<number, number>();
  let road: Road | null = null;
  let drawing = false;
  let line: { a: Point; b: Point } | null = null;
  let clip: { p: Piece; feet: Piece; place?: Place } | null = null;
  let past: Array<{ log: Map<number, number>; map: string }> = [];
  const touches = new Map<number, Touch>();
  let doing: "" | "pan" | "move" | "view" | "road" | "turn" = "";
  let moved = false;
  /** A whole turn of two fingers, or of the phone, in quarters. */
  let twist = 0;
  let count = 0;

  const { look } = hooks;
  const clamp = (v: number, a: number, b: number) =>
    Math.max(a, Math.min(b, v));

  function tell() {
    const b = held?.place;
    hooks.tell({
      on,
      name: held ? b?.name || "This part" : road ? (road.name ?? "Road") : "",
      icon: held ? (b ? iconOf(b) : "✋") : road ? "🛣️" : "",
      text: b?.description ?? "",
      own: !!b,
      worn: !!b?.cells || b?.type === "tree",
      road: !!road,
      cells: held?.p.cost ?? 0,
      back: past.length,
      clip: !!clip,
      drawing,
    });
  }

  // ── Taking hold ───────────────────────────────────────────────────────────

  /** The first thing on the way from your eye through your finger. */
  function hit(sx: number, sy: number): Point | null {
    const r = hooks.ray(sx, sy);
    if (!r) return null;
    for (let t = 1; t < 420; t += 0.2) {
      const [x, y, z] = r.eye.map((v, i) => Math.floor(v + r.to[i] * t));
      if (y >= NY) continue;
      if (!e.holds(x, y, z)) return null;
      const m = e.get(x, y, z);
      if (m !== AIR && m !== WATER) return [x, y, z];
    }
    return null;
  }
  /** Where your finger is at this height. */
  function plane(sx: number, sy: number, y: number): Point | null {
    const r = hooks.ray(sx, sy);
    if (!r || r.to[1] > -0.02) return null;
    const t = Math.min(400, (y - r.eye[1]) / r.to[1]);
    if (t < 0) return null;
    return [r.eye[0] + r.to[0] * t, y, r.eye[2] + r.to[2] * t];
  }

  /** Where the ground carried it, on a slope at every height. */
  function feet(p: Piece, x: number, y: number, z: number): Piece {
    const cells = new Uint8Array(p.w * p.d);
    for (let k = 0; k < p.d; k++)
      for (let i = 0; i < p.w; i++) {
        let j = 0;
        while (j < p.h && !p.cells[i + p.w * (j + p.h * k)]) j++;
        if (j < p.h && e.get(x + i, y + j - 1, z + k) !== AIR)
          cells[i + p.w * k] = j + 1;
      }
    return { w: p.w, h: 1, d: p.d, cells, cost: 0 };
  }
  function cut(list: Point[]): Pick<Held, "p" | "feet" | "x" | "y" | "z"> {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (const c of list)
      for (let i = 0; i < 3; i++) {
        lo[i] = Math.min(lo[i], c[i]);
        hi[i] = Math.max(hi[i], c[i]);
      }
    const [w, h, d] = hi.map((v, i) => v - lo[i] + 1);
    const cells = new Uint8Array(w * h * d);
    for (const [x, y, z] of list)
      cells[x - lo[0] + w * (y - lo[1] + h * (z - lo[2]))] = e.get(x, y, z);
    const p = { w, h, d, cells, cost: list.length };
    const [x, y, z] = lo;
    return { p, feet: feet(p, x, y, z), x, y, z };
  }
  /** All that hangs together here, but not further than this. */
  function part([x0, y0, z0]: Point, reach: number) {
    // A branch that touches a roof doesn't belong to the house.
    const wall = isBuilt(e.get(x0, y0, z0));
    const list: Point[] = [[x0, y0, z0]];
    const seen = new Set([keyOf(x0, y0, z0)]);
    for (let i = 0; i < list.length && list.length < 60_000; i++) {
      const [x, y, z] = list[i];
      for (const [a, b, c] of [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1],
      ]) {
        const [u, v, w] = [x + a, y + b, z + c];
        const far = Math.max(Math.abs(u - x0), Math.abs(w - z0));
        if (far > reach || (reach < 12 && Math.abs(v - y0) > reach)) continue;
        if (!e.holds(u, v, w) || seen.has(keyOf(u, v, w))) continue;
        const m = e.get(u, v, w);
        if (!loose(m) || isBuilt(m) !== wall) continue;
        seen.add(keyOf(u, v, w));
        list.push([u, v, w]);
      }
    }
    return list;
  }
  /** Whatever stands there right now of a building from the map. */
  function whole(b: Place) {
    const { p, x: x0, y: y0, z: z0 } = boxOf(b);
    const strange = strangers(b);
    const cells = new Uint8Array(p.cells.length);
    let cost = 0;
    for (let k = 0; k < p.d; k++)
      for (let j = 0; j < p.h; j++)
        for (let i = 0; i < p.w; i++) {
          const m = e.get(x0 + i, y0 + j, z0 + k);
          if (!loose(m)) continue;
          if (
            !p.cells[i + p.w * (j + p.h * k)] &&
            strange(x0 + i, y0 + j, z0 + k)
          )
            continue;
          cells[i + p.w * (j + p.h * k)] = m;
          cost++;
        }
    const now = { ...p, cells, cost };
    return { p: now, feet: feet(now, x0, y0, z0), x: x0, y: y0, z: z0 };
  }
  function grab(from: Point | null) {
    held = null;
    road = null;
    under = new Map();
    if (!from) return tell();
    const [x, y, z] = from;
    const m = e.get(x, y, z);
    if (hooks.mapped()) {
      /** Is it a part of this one, or at least within its walls? */
      const own = (b: Place, exactly: boolean) => {
        const { p, ...o } = boxOf(b);
        const [i, j, k] = [x - o.x, y - o.y, z - o.z];
        if (i < 0 || j < 0 || k < 0 || i >= p.w || j >= p.h || k >= p.d)
          return false;
        return !exactly || !!p.cells[i + p.w * (j + p.h * k)];
      };
      const { buildings } = city();
      const place = loose(m)
        ? (buildings.find((b) => own(b, true)) ??
          buildings.find((b) => own(b, false)))
        : undefined;
      if (place) {
        const what = whole(place);
        if (what.p.cost) held = { ...what, place, reach: 4, from };
        return tell();
      }
      if (m === ASPHALT || m === LANE) {
        const q = toMap(x + 0.5, z + 0.5);
        road =
          city().map.roads.find((r) =>
            r.points.some((b, i) => {
              const a = r.points[i - 1];
              if (!a) return false;
              const [dx, dy] = [b.x - a.x, b.y - a.y];
              const t = clamp(
                ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy),
                0,
                1,
              );
              const far = Math.hypot(q.x - a.x - dx * t, q.y - a.y - dy * t);
              return far < r.width / 2 + 3;
            }),
          ) ?? null;
        return tell();
      }
    }
    if (loose(m)) {
      // Something that stands alone comes as a whole. Out of a row of houses
      // you get as much as one house, and more if you ask for it.
      const most = REACHES.length - 1;
      const all = part(from, REACHES[most]);
      const alone = all.every(
        ([u, , w]) =>
          Math.max(Math.abs(u - x), Math.abs(w - z)) < REACHES[most],
      );
      const [list, reach] = alone
        ? [all, most]
        : [part(from, REACHES[most - 1]), most - 1];
      held = { ...cut(list), reach, from };
    }
    tell();
  }

  // ── Putting down ──────────────────────────────────────────────────────────

  const plan = () => JSON.stringify([city().buildings, city().map.roads]);
  function begin() {
    past.push({ log: (e.log = new Map()), map: hooks.mapped() ? plan() : "" });
    if (past.length > 40) past.shift();
  }
  const write = (x: number, y: number, z: number, m: number) => {
    if (!e.holds(x, y, z)) return;
    const i = at(x, y, z);
    const was = e.cells[i];
    if (was === m) return;
    e.onPut?.(i, was, m);
    e.paint(i, m);
  };
  function each(
    h: Pick<Held, "p" | "x" | "y" | "z">,
    f: (x: number, y: number, z: number, m: number) => void,
  ) {
    const { p } = h;
    for (let k = 0; k < p.d; k++)
      for (let j = 0; j < p.h; j++)
        for (let i = 0; i < p.w; i++) {
          const m = p.cells[i + p.w * (j + p.h * k)];
          if (m) f(h.x + i, h.y + j, h.z + k, m);
        }
  }
  const back = (k: number, m: number) => write(...placeOf(k), m);
  const off = (h: Held) => {
    each(h, (x, y, z) => {
      if (!under.has(keyOf(x, y, z))) write(x, y, z, AIR);
    });
    under.forEach((m, i) => back(i, m));
    under = new Map();
  };
  function show(h: Omit<Held, "reach" | "from">) {
    const { p } = h;
    for (let k = 0; k < p.d; k++)
      for (let i = 0; i < p.w; i++) {
        // Lamps and trees below the roof make room, and come back later.
        let high = p.h - 1;
        while (high >= 0 && !p.cells[i + p.w * (high + p.h * k)]) high--;
        for (let j = 0; j <= high; j++) {
          const [x, y, z] = [h.x + i, h.y + j, h.z + k];
          if (!e.holds(x, y, z)) continue;
          const m = p.cells[i + p.w * (j + p.h * k)];
          if (!m && !soft(x, y, z)) continue;
          under.set(keyOf(x, y, z), e.get(x, y, z));
          write(x, y, z, m);
        }
        // Where the ground is lower, a foundation closes the gap.
        const foot = h.feet.cells[i + p.w * k] - 1;
        if (foot < 0) continue;
        const m = p.cells[i + p.w * (foot + p.h * k)];
        const [x, z] = [h.x + i, h.z + k];
        let y = h.y + foot - 1;
        while (y > 0 && (e.get(x, y, z) === AIR || soft(x, y, z))) y--;
        if (!m || h.y + foot - y > DEEP) continue;
        for (y++; y < h.y + foot; y++) {
          under.set(keyOf(x, y, z), e.get(x, y, z));
          write(x, y, z, m);
        }
      }
  }
  /** A tree or a lamp post. No house ever stood on one of those. */
  function soft(x: number, y: number, z: number) {
    const m = e.get(x, y, z);
    if (m === WOOD || m === LEAF || m === LAMP) return true;
    return (
      (m === STEEL || m === CONCRETE) &&
      e.get(x - 1, y, z) === AIR &&
      e.get(x + 1, y, z) === AIR &&
      e.get(x, y, z - 1) === AIR &&
      e.get(x, y, z + 1) === AIR
    );
  }
  /** How high it stands there: on the ground, or on whatever carries it. */
  function bed(p: Piece, x: number, z: number) {
    let y = 0;
    for (let k = 0; k < p.d; k++)
      for (let i = 0; i < p.w; i++) {
        let foot = 0;
        while (foot < p.h && !p.cells[i + p.w * (foot + p.h * k)]) foot++;
        if (foot === p.h) continue;
        const [u, w] = [x + i, z + k];
        let top = e.top(u, w, NY);
        while (top > 0 && (e.get(u, top - 1, w) === AIR || soft(u, top - 1, w)))
          top--;
        y = Math.max(y, top - foot);
      }
    return y;
  }
  const stir = (h: Pick<Held, "p" | "x" | "y" | "z">) =>
    e.stir(h.x, h.y, h.z, h.x + h.p.w, h.y + h.p.h, h.z + h.p.d);
  /** Down onto whatever is there, a roof as well. */
  function drop(h: Held, x: number, z: number) {
    h.x = clamp(Math.round(x), e.x0 + 1, e.x1 - h.p.w - 1);
    h.z = clamp(Math.round(z), e.z0 + 1, e.z1 - h.p.d - 1);
    h.y = Math.min(bed(h.p, h.x, h.z), NY - h.p.h);
  }
  /** Writes down where it stands now. */
  function note(h: Held) {
    // A piece of something is a thing of its own, once it was moved.
    if (!h.place && hooks.mapped())
      city().buildings.push(
        (h.place = { ...custom(h.p), id: name(), name: "" }),
      );
    const b = h.place;
    if (!b) return;
    b.position = toMap(h.x + h.p.w / 2, h.z + h.p.d / 2);
    b.up = h.y - G || undefined;
  }
  /** Takes it up, does something to it, and puts it down again. */
  function rework(f: (h: Held) => void) {
    if (!held) return;
    const was = { ...held };
    begin();
    off(held);
    stir(was);
    const mid = [held.x + held.p.w / 2, held.z + held.p.d / 2];
    f(held);
    drop(held, mid[0] - held.p.w / 2, mid[1] - held.p.d / 2);
    show(held);
    note(held);
    stir(held);
    done();
  }
  function done() {
    hooks.changed();
    tell();
  }

  /** A free piece of ground, as close to the middle of the picture as it goes. */
  function room(p: Piece): [number, number] {
    const flat = (x0: number, z0: number) => {
      if (x0 < e.x0 + 2 || z0 < e.z0 + 2) return false;
      if (x0 + p.w > e.x1 - 2 || z0 + p.d > e.z1 - 2) return false;
      const y = e.top(x0, z0);
      for (let z = z0 - 1; z <= z0 + p.d; z++)
        for (let x = x0 - 1; x <= x0 + p.w; x++) {
          if (Math.abs(e.top(x, z) - y) > 1) return false;
          const m = e.get(x, e.top(x, z) - 1, z);
          if (m === ASPHALT || m === LANE || m === WATER || loose(m))
            return false;
        }
      return true;
    };
    const [x, z] = [
      Math.round(focus.x - p.w / 2),
      Math.round(focus.z - p.d / 2),
    ];
    for (let r = 0; r < 60; r += 3)
      for (let k = 0; k < Math.max(1, r); k++) {
        const a = (k / Math.max(1, r)) * Math.PI * 2;
        const [u, v] = [
          Math.round(x + Math.cos(a) * r),
          Math.round(z + Math.sin(a) * r),
        ];
        if (flat(u, v)) return [u, v];
      }
    return [x, z];
  }
  function put(p: Piece, place?: Place, stands = flat(p)) {
    begin();
    under = new Map();
    road = null;
    drawing = false;
    const h: Held = {
      p,
      feet: stands,
      x: 0,
      y: 0,
      z: 0,
      place,
      reach: 4,
      from: [0, 0, 0],
    };
    drop(h, ...room(p));
    show(h);
    if (place) city().buildings.push(place);
    if (place || hooks.mapped()) note(h);
    held = h;
    h.from = [h.x + (p.w >> 1), h.y, h.z + (p.d >> 1)];
    stir(h);
    hooks.happened("placed");
    hooks.buzz();
    done();
  }
  // Two people may build something in the very same moment.
  const some = () => Math.random().toString(36).slice(2, 8);
  const name = () => `building-${Date.now()}-${++count}${some()}`;
  const custom = (p: Piece, from?: Place): Place => ({
    ...(from ?? { type: "piece", name: "", color: "#8c8782" }),
    id: name(),
    position: { x: 0, y: 0 },
    width: Math.round(p.w / SCALE),
    height: Math.round(p.d / SCALE),
    turn: 0,
    size: [p.w, p.h, p.d],
    cells: pack(p.cells),
  });

  const self = {
    get on() {
      return on;
    },
    focus,
    open(x: number, y: number, z: number) {
      on = true;
      Object.assign(focus, { x, y, z });
      look.tilt = 0.78;
      look.zoom = 1;
      tell();
    },
    close() {
      if (!on) return;
      on = drawing = false;
      held = road = line = null;
      touches.clear();
      doing = "";
      past = [];
      e.log = null;
      tell();
    },

    /** What fell down after you put it there is no longer in your hand. */
    check() {
      if (!held || self.lifting) return;
      const { x, z, p } = held;
      // You went on, and it is out of reach by now.
      if (!e.holds(x, 0, z) || !e.holds(x + p.w, 0, z + p.d)) {
        held = null;
        under = new Map();
        return tell();
      }
      let left = 0;
      each(held, (x, y, z, m) => {
        if (e.get(x, y, z) === m) left++;
      });
      if (left > held.p.cost * 0.6) return;
      held = null;
      under = new Map();
      hooks.say("It fell down. ↩ Undo puts it back together.");
      tell();
    },
    /** Walks over the land with keys. */
    pan(ahead: number, side: number, dt: number) {
      if (!ahead && !side) return;
      const v = 62 * look.zoom * dt;
      const [s, c] = [Math.sin(look.yaw), Math.cos(look.yaw)];
      self.shift((s * ahead - c * side) * v, (c * ahead + s * side) * v);
    },
    shift(dx: number, dz: number) {
      focus.x = e.reachX(focus.x + dx, 4);
      focus.z = e.reachZ(focus.z + dz, 4);
    },

    // ── What your fingers do ────────────────────────────────────────────────

    down(id: number, x: number, y: number, second: boolean) {
      touches.set(id, { x, y, x0: x, y0: y });
      moved = false;
      if (touches.size === 1) {
        const t = touches.get(id)!;
        doing = second ? "view" : "pan";
        if (second) return;
        const h = hit(x, y);
        if (drawing) {
          const a = h && plane(x, y, h[1] + 1);
          if (!a) return;
          doing = "road";
          line = { a, b: a };
        } else if (h && held) {
          // The box around it is part of it, so thin things can be caught too.
          const { p } = held;
          const near =
            h[0] >= held.x - 1 &&
            h[0] <= held.x + p.w &&
            h[2] >= held.z - 1 &&
            h[2] <= held.z + p.d &&
            h[1] >= held.y - 1;
          const q = near ? plane(x, y, h[1]) : null;
          if (q) {
            doing = "move";
            t.grab = [q[0] - held.x, h[1], q[2] - held.z];
          }
        }
        return;
      }
      // A second finger while you hold something: now you turn it.
      twist = 0;
      doing = doing === "move" ? "turn" : "view";
      line = null;
    },
    move(id: number, x: number, y: number) {
      const t = touches.get(id);
      if (!t) return;
      const was = { ...t };
      Object.assign(t, { x, y });
      if (!moved && Math.hypot(x - t.x0, y - t.y0) < 7) {
        Object.assign(t, { x: was.x, y: was.y });
        return;
      }
      const first = !moved;
      moved = true;
      if (doing === "road" && line) {
        const b = plane(x, y, line.a[1]);
        if (b) line.b = straight(line.a, b);
        return;
      }
      if (doing === "move" && held && t.grab) {
        const q = plane(x, y, t.grab[1]);
        if (!q) return;
        if (first) {
          begin();
          const old = { ...held };
          off(held);
          stir(old);
        } else off(held);
        drop(held, q[0] - t.grab[0], q[2] - t.grab[2]);
        show(held);
        return;
      }
      if (doing === "pan") {
        const [a, b] = [plane(was.x, was.y, focus.y), plane(x, y, focus.y)];
        if (a && b)
          self.shift(clamp(a[0] - b[0], -40, 40), clamp(a[2] - b[2], -40, 40));
        return;
      }
      const other = Array.from(touches).find(([k]) => k !== id)?.[1];
      if (!other) {
        // The other button of the mouse.
        look.yaw -= (x - was.x) * 0.006;
        look.tilt = clamp(look.tilt + (y - was.y) * 0.005, 0.12, 1.5);
        return;
      }
      const angle = (p: { x: number; y: number }) =>
        Math.atan2(p.y - other.y, p.x - other.x);
      const far = (p: { x: number; y: number }) =>
        Math.max(20, Math.hypot(p.x - other.x, p.y - other.y));
      let by = angle(t) - angle(was);
      by = Math.atan2(Math.sin(by), Math.cos(by));
      if (doing === "turn") return self.twist(by);
      look.zoom = clamp((look.zoom * far(was)) / far(t), 0.18, 3.2);
      look.yaw += by;
      look.tilt = clamp(look.tilt + (y - was.y) * 0.0022, 0.12, 1.5);
    },
    up(id: number, x: number, y: number, tap: boolean) {
      const t = touches.get(id);
      if (!t) return;
      touches.delete(id);
      if (doing === "road" && line) {
        const { a, b } = line;
        line = null;
        if (Math.hypot(a[0] - b[0], a[2] - b[2]) > 4) lay(a, b);
      } else if (doing === "move" && held) {
        if (moved) {
          note(held);
          stir(held);
          held.from = [
            held.x + (held.p.w >> 1),
            held.y,
            held.z + (held.p.d >> 1),
          ];
          hooks.happened("moved");
          hooks.buzz();
          done();
        }
      } else if (doing === "turn" && held) {
        note(held);
        stir(held);
        done();
      } else if (tap && !moved && !touches.size && doing === "pan") {
        const h = hit(x, y);
        grab(h);
        if (held || road) hooks.buzz();
      }
      // Whatever is still on the screen starts over, or it would jump.
      doing = "";
      touches.forEach((o) => Object.assign(o, { x0: o.x, y0: o.y }));
      if (touches.size) doing = "pan";
    },
    /** Two fingers or the phone itself: every eighth of a turn, one quarter. */
    twist(by: number) {
      twist += by;
      const step = Math.PI / 4.5;
      while (Math.abs(twist) > step) {
        const way = Math.sign(twist);
        twist -= way * step;
        // The other way round is three times this way round.
        self.turn(way > 0 ? 1 : 3);
      }
    },
    /** Is there something in your hand right now that could be turned? */
    get lifting() {
      return !!held && (doing === "move" || doing === "turn");
    },

    // ── What the buttons do ─────────────────────────────────────────────────

    turn(times = 1) {
      hooks.buzz();
      const spin = (h: Held) => {
        for (let i = 0; i < times; i++) {
          h.p = turned(h.p);
          h.feet = turned(h.feet);
        }
        if (h.place) h.place.turn = ((h.place.turn ?? 0) + times) & 3;
      };
      if (!self.lifting) return rework(spin);
      // In the air already, so it only turns.
      if (!moved) begin();
      moved = true;
      const h = held!;
      const mid = [h.x + h.p.w / 2, h.z + h.p.d / 2];
      off(h);
      spin(h);
      drop(h, mid[0] - h.p.w / 2, mid[1] - h.p.d / 2);
      show(h);
      touches.forEach((t) => {
        if (t.grab) t.grab = [h.p.w / 2, t.grab[1], h.p.d / 2];
      });
    },
    add(id: string) {
      const kind = KINDS.find((k) => k.id === id);
      if (!kind) return;
      const { type, width, height, floors, color, description } = kind;
      const place: Place = {
        id: name(),
        type,
        name: kind.name,
        description,
        position: { x: 0, y: 0 },
        width,
        height,
        floors,
        color,
        interactable: true,
      };
      put(pieceOf(place), hooks.mapped() ? place : undefined);
    },
    /** Larger, smaller, higher, lower: from the map, so it is drawn anew. */
    size(by: number) {
      const b = held?.place;
      if (!b || b.cells) return;
      rework((h) => {
        b.width = clamp(b.width + by * 10, 25, 300);
        b.height = clamp(b.height + by * 10, 25, 300);
        h.p = pieceOf(b);
        h.feet = flat(h.p);
      });
    },
    floors(by: number) {
      const b = held?.place;
      if (!b || b.cells) return;
      rework((h) => {
        b.floors = clamp((b.floors ?? 2) + by, 1, 20);
        h.p = pieceOf(b);
        h.feet = flat(h.p);
      });
    },
    colour() {
      const b = held?.place;
      if (!b || b.cells) return;
      rework((h) => {
        b.color =
          COLOURS[(COLOURS.indexOf(b.color ?? "") + 1) % COLOURS.length];
        h.p = pieceOf(b);
        h.feet = flat(h.p);
      });
    },
    call(title: string, text: string) {
      if (held?.place) {
        held.place.name = title;
        held.place.description = text || undefined;
      } else if (road) road.name = title;
      done();
    },
    /** Takes hold of more, or of less, down to a single brick. */
    grip(by: number) {
      if (!held) return;
      const { from, p, place } = held;
      const start = loose(e.get(...from)) ? from : closest(held);
      if (!start) return;
      // On until it really is more, or less. A button always does something.
      let reach = place ? REACHES.length - 1 : held.reach;
      let list: Point[] = [];
      do {
        reach += by;
        if (!REACHES[reach]) return;
        list = part(start, REACHES[reach]);
      } while (by < 0 ? list.length >= p.cost : list.length <= p.cost);
      under = new Map();
      held = { ...cut(list), reach, from: start };
      tell();
    },
    copy() {
      if (!held) return;
      clip = {
        p: { ...held.p, cells: held.p.cells.slice() },
        feet: held.feet,
        place: held.place && structuredClone(held.place),
      };
      self.paste();
    },
    paste() {
      if (!clip) return;
      const { p, feet, place } = clip;
      if (!hooks.mapped()) return put(p, undefined, feet);
      // Something of the map stays what it is. Anything else goes there as it
      // was, cell by cell.
      const same = place && !place.cells && pieceOf(place);
      const whole = same && same.cells.every((m, i) => m === p.cells[i]);
      put(p, whole ? { ...place!, id: name() } : custom(p, place), feet);
    },
    remove() {
      if (held) {
        begin();
        off(held);
        stir(held);
        const { place } = held;
        if (place)
          city().buildings = city().buildings.filter((b) => b.id !== place.id);
        held = null;
      } else if (road) {
        begin();
        const gone = road;
        city().map.roads = city().map.roads.filter((r) => r !== gone);
        pave(gone, (x, z) => ground(x, z, GRASS));
        // Those that crossed it are laid again.
        city().map.roads.forEach((r) => pave(r, ground, surface));
        road = null;
      } else return;
      done();
    },
    /** One step back, with everything that followed from it. */
    undo() {
      const last = past.pop();
      if (!last) return;
      e.log = null;
      last.log.forEach((m, k) => back(k, m));
      if (last.map) {
        const [buildings, roads] = JSON.parse(last.map);
        Object.assign(city(), { buildings });
        city().map.roads = roads;
      }
      e.log = past[past.length - 1]?.log ?? null;
      held = road = null;
      under = new Map();
      done();
    },
    /** Somebody else took this away, or put that there. */
    swap(was: Thing | undefined, is: Thing | undefined, isRoad: boolean) {
      const mine = held?.place?.id ?? road?.id;
      if (mine && (mine === was?.id || mine === is?.id)) {
        held = road = null;
        under = new Map();
        tell();
      }
      const log = e.log;
      e.log = null;
      if (isRoad) {
        if (was) pave(was as Road, (x, z) => ground(x, z, GRASS));
        city().map.roads.forEach((r) => pave(r, ground, surface));
      } else {
        if (was) {
          const old = whole(was as Place);
          each(old, (x, y, z) => write(x, y, z, AIR));
          stir(old);
        }
        if (is) {
          const o = boxOf(is as Place);
          const h = { ...o, feet: flat(o.p) };
          const mine = under;
          under = new Map();
          show(h);
          under = mine;
          stir(h);
        }
      }
      e.log = log;
      // Your steps back must not take away what somebody else did.
      const thing = is ?? was;
      if (thing)
        past.forEach((p) => {
          if (!p.map) return;
          const both: Thing[][] = JSON.parse(p.map);
          const k = isRoad ? 1 : 0;
          both[k] = both[k].filter((o) => o.id !== thing.id);
          if (is) both[k].push(is);
          p.map = JSON.stringify(both);
        });
    },
    draw(yes: boolean) {
      drawing = yes;
      held = road = null;
      tell();
    },

    /** What is drawn on top: the box you hold, and the road to be. */
    marks() {
      return { held, line, road, lifted: self.lifting };
    },
  };

  /** Roads like to run straight, or exactly slanted. */
  function straight(a: Point, b: Point): Point {
    const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
    const long = Math.hypot(dx, dz);
    const way = Math.atan2(dz, dx);
    const near = (Math.round(way / (Math.PI / 4)) * Math.PI) / 4;
    if (Math.abs(way - near) > 0.16) return b;
    return [a[0] + Math.cos(near) * long, a[1], a[2] + Math.sin(near) * long];
  }
  const surface = (x: number, z: number) => {
    const y = e.top(x, z);
    return y > 0 ? e.get(x, y - 1, z) : AIR;
  };
  function ground(x: number, z: number, m: number) {
    if (!e.holds(x, 0, z)) return;
    const y = e.top(x, z) - 1;
    const was = e.get(x, y, z);
    // Only the ground itself. Houses, trees and lamps stay where they are.
    if (y > 0 && was !== WATER && !loose(was)) write(x, y, z, m);
  }
  function lay(a: Point, b: Point) {
    begin();
    const r: Road = {
      id: `road-${Date.now()}-${some()}`,
      type: "nebenstrasse",
      name: "New road",
      width: 25,
      points: [toMap(a[0], a[2]), toMap(b[0], b[2])],
    };
    pave(r, ground, surface);
    if (hooks.mapped()) city().map.roads.push(r);
    hooks.happened("road");
    hooks.buzz();
    done();
  }
  /** Some cell of it that is really there. */
  function closest(h: Held): Point | null {
    let best: Point | null = null;
    let near = Infinity;
    each(h, (x, y, z) => {
      if (!loose(e.get(x, y, z))) return;
      const d = Math.hypot(x - h.from[0], y - h.from[1], z - h.from[2]);
      if (d < near) [best, near] = [[x, y, z], d];
    });
    return best;
  }
  return self;
}
export type Build = ReturnType<typeof createBuild>;
