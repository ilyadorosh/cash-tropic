import { horn, thud } from "../engine/bell";
import { type Box, boxes, type Machine, start, wrap } from "../engine/machines";
import { type Earth, isPaved, NX, NZ, WATER } from "../engine/matter";
import { DENTS, LENDS, voicesAt, WAITS } from "./chatter";
import { COATS, NAMES, type Person, say } from "./people";
import type { Mill } from "./tile";
import { along, type Net, type Path, within } from "./streets";
import { DISTRICTS, homeAt, roads, VILLAGES } from "./world";

/**
 * Cars, buses, tractors and bicycles on every road, and people on the
 * pavements. There are only ever a few of them, all of them around you: whoever
 * you leave behind turns up again further ahead. Like that a whole country has
 * traffic, and it costs no more than one street.
 */
type Make = "car" | "van" | "truck" | "bus" | "tractor" | "bike";
type Paint = [number, number, number];
/** Whoever follows a path, on wheels or on foot. In cells of the world. */
interface Trip {
  path: Path;
  s: number;
  dir: 1 | -1;
  /** How far to the right of the middle. */
  off: number;
  /** How far it is since the last crossing. */
  since: number;
}
export interface Driver extends Trip {
  m: Machine;
  make: Make;
  coat: Paint;
  /** Where it is in the world. */
  x: number;
  z: number;
  pace: number;
  want: number;
  /** How long it has been waiting for you, and for somebody else. */
  wait: number;
  stuck: number;
  /** It was hit: how it slides, and how long until it drives on. */
  slip: [number, number];
  stun: number;
  on: boolean;
  /** What they call out of the window. */
  shout?: readonly [string, string];
  until: number;
  said: number;
}
interface Walker extends Trip {
  p: Person;
  /** Where they were a moment ago, to see whether they get anywhere. */
  at: [number, number];
  next: number;
}

const PAINTS: Paint[] = [
  [0.72, 0.73, 0.75],
  [0.06, 0.07, 0.09],
  [0.62, 0.07, 0.05],
  [0.06, 0.2, 0.46],
  [0.82, 0.81, 0.77],
  [0.3, 0.33, 0.36],
  [0.1, 0.33, 0.25],
  [0.72, 0.42, 0.08],
];
/** Half as long as it is, and how fast it likes to go. */
const LONG: Record<Make, number> = {
  car: 1.15,
  van: 1.5,
  truck: 3.9,
  bus: 3.6,
  tractor: 1.5,
  bike: 0.8,
};
const QUICK: Record<Path["kind"], number> = {
  bahn: 44,
  road: 26,
  main: 17,
  side: 12,
  alley: 0,
  gap: 0,
};
const ERLANGEN = DISTRICTS.find((d) => d.id === "erlangen")!;
/** How many of them there are on what kind of street. */
const BUSY: Record<Path["kind"], readonly [cars: number, people: number]> = {
  bahn: [1, 0],
  road: [1, 1],
  main: [1, 1],
  side: [0.3, 0.7],
  alley: [0, 0.3],
  gap: [0, 0],
};
/** Nobody sees them come and go behind this. The faster you are, the further. */
const FAR = [128, 235] as const;
const WALK = 96;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const kindOf = (p: Path, die: number, bikes: number): Make => {
  const [van, truck, bus, tractor, bike] = {
    bahn: [0.14, 0.26, 0.03, 0, 0],
    road: [0.12, 0.08, 0.07, 0.06, 0.04],
    main: [0.1, 0.03, 0.16, 0, 0.08],
    side: [0.12, 0, 0, 0, 0.18],
    alley: [0, 0, 0, 0, 1],
    gap: [0, 0, 0, 0, 0],
  }[p.kind];
  let left = die;
  for (const [make, part] of [
    ["bike", bike * bikes],
    ["van", van],
    ["truck", truck],
    ["bus", bus],
    ["tractor", tractor],
  ] as const)
    if ((left -= part) < 0) return make;
  return "car";
};

export interface Around {
  /** Where the corner of your land is in the world. */
  corner: { x: number; z: number };
  /** Everybody who could stand in the way, as your land counts. */
  you: Machine;
  others: Machine[];
  /** Where you look. Nobody turns up out of nothing in front of your eyes. */
  look: readonly [x: number, z: number];
  time: number;
}

export function createTraffic(
  e: Earth,
  net: Net,
  many: [cars: number, people: number],
) {
  let seed = 20071007;
  const roll = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  const from = <T>(list: readonly T[]) =>
    list[Math.floor(roll() * list.length)];
  const cars: Driver[] = [];
  const walkers: Walker[] = [];
  let corner = { x: 0, z: 0 };

  /** Inside a land that somebody made by hand nobody knows the streets. */
  const wild = (x: number, z: number) =>
    !homeAt(Math.floor(x / NX), Math.floor(z / NZ));
  /** Where it is on its path, as far to the right as it likes to be. */
  const spot = (t: Trip) => {
    const { x, z, dx, dz } = along(t.path, t.s);
    return {
      x: x - dz * t.dir * t.off,
      z: z + dx * t.dir * t.off,
      dx: dx * t.dir,
      dz: dz * t.dir,
    };
  };
  const lane = (p: Path, make: Make | "foot") => {
    if (make === "foot") return p.half + (p.kind === "alley" ? -0.9 : 0.9);
    if (make === "bike") return p.half - 0.55;
    if (p.kind !== "bahn") return p.half * 0.5;
    return make === "car" && roll() < 0.45 ? 2.6 : 5.5;
  };
  const may = (p: Path, make: Make | "foot") =>
    make === "foot"
      ? p.kind === "main" || p.kind === "side" || p.kind === "alley"
      : p.kind !== "gap" && (p.kind !== "alley" || make === "bike");

  /** A little further along. At a crossing it may turn. */
  function onward(t: Trip, far: number, make: Make | "foot") {
    const was = t.s;
    t.s += t.dir * far;
    t.since += far;
    const { path: p } = t;
    const end = t.s <= 0 || t.s >= p.long;
    if (!end && t.since < 26) return;
    const here = p.turns.filter((q) =>
      end
        ? Math.abs(q.s - clamp(t.s, 0, p.long)) < 4
        : (q.s - was) * (q.s - t.s) <= 0,
    );
    if (!here.length && !end) return;
    const now = along(p, clamp(t.s, 0, p.long));
    if (!end) {
      t.since = 0;
      if (roll() > 0.3) return;
    }
    const ways: Array<{ to: Path; at: number; dir: 1 | -1; w: number }> = [];
    for (const { to, at } of here)
      for (const dir of [1, -1] as const) {
        if (!may(to, make) || (dir > 0 ? to.long - at : at) < 7) continue;
        const g = along(to, clamp(at + dir, 0, to.long));
        const cos = (g.dx * now.dx + g.dz * now.dz) * dir * t.dir;
        if (cos > -0.55) ways.push({ to, at, dir, w: 0.9 + cos });
      }
    if (!ways.length) {
      if (!end) return;
      // The end of the road. Back on the other side.
      t.dir = t.dir > 0 ? -1 : 1;
      t.s = clamp(t.s, 0.01, p.long - 0.01);
      t.since = 0;
      return;
    }
    let left = roll() * ways.reduce((sum, w) => sum + w.w, 0);
    const way = ways.find((w) => (left -= w.w) < 0) ?? ways[0];
    Object.assign(t, { path: way.to, s: way.at, dir: way.dir, since: 0 });
    t.off = lane(way.to, make);
  }

  /** Further along the street you are in, whatever way it goes. */
  function ahead(x: number, z: number, far: number): Trip | null {
    const own = net.near(x, z, 24, (p) => QUICK[p.kind] > 0);
    if (!own) return null;
    const t: Trip = {
      path: own.path,
      s: own.s,
      dir: roll() < 0.5 ? 1 : -1,
      off: 0,
      since: 0,
    };
    for (let n = 0; n < far; n += 4) onward(t, 4, "car");
    t.s = clamp(t.s, 0.5, t.path.long - 0.5);
    // Most of them come towards you.
    if (roll() < 0.6) t.dir = t.dir > 0 ? -1 : 1;
    t.since = 0;
    t.off = lane(t.path, "car");
    return t;
  }
  /**
   * Somewhere on a street where you don't see it happen: far enough away, or
   * behind your back.
   */
  function place(
    { you, look }: Around,
    near: number,
    far: number,
    make: "foot" | null,
  ): Trip | null {
    const [x, z] = [you.x + corner.x, you.z + corner.z];
    const fits = (t: Trip) => {
      const q = spot(t);
      const [dx, dz] = [q.x - x, q.z - z];
      const d = Math.hypot(dx, dz);
      const back = dx * look[0] + dz * look[1] < d * 0.45;
      if (d < near * (back ? 0.42 : 1) || d > far || !wild(q.x, q.z))
        return false;
      const [a, c] = [Math.floor(q.x - corner.x), Math.floor(q.z - corner.z)];
      return e.holds(a, 0, c) && paved(a, c) > 0;
    };
    if (!make && roll() < 0.6) {
      const t = ahead(x, z, near + roll() * (far - near));
      return t && fits(t) ? t : null;
    }
    const list = net.some(x, z, far);
    for (let n = 0; n < 14 && list.length; n++) {
      const [p, i] = from(list);
      // Long and busy streets have more of them.
      const long = Math.min(1, (p.s[i + 1] - p.s[i]) / 22);
      if (roll() > long * BUSY[p.kind][make ? 1 : 0]) continue;
      let s = p.s[i] + roll() * (p.s[i + 1] - p.s[i]);
      let off = 0;
      if (make) {
        const v = VILLAGES.find((v) => v.way === p.name);
        const lives = v && s > v.from - 4 && s < v.from + v.long + 4;
        if (!may(p, "foot") && !(p.kind === "road" && lives)) continue;
        off = lane(p, "foot") * (roll() < 0.5 ? 1 : -1);
      }
      s = clamp(s, 0.5, p.long - 0.5);
      const t: Trip = { path: p, s, dir: roll() < 0.5 ? 1 : -1, off, since: 0 };
      if (!make) t.off = lane(p, "car");
      if (fits(t)) return t;
    }
    return null;
  }
  /** The road there, under whatever hangs over it, or nothing. */
  function paved(x: number, z: number) {
    for (let y = e.top(x, z), n = 0; y > 30 && n < 5; n++) {
      if (isPaved(e.get(x, y - 1, z))) return y;
      let k = y - 1;
      while (k > 30 && e.solid(x, k - 1, z)) k--;
      y = e.top(x, z, k);
    }
    return 0;
  }

  function enter(c: Driver, t: Trip) {
    Object.assign(c, t);
    // Erlangen goes by bike.
    const here = along(t.path, t.s);
    const bikes = within(ERLANGEN, here.x, here.z) ? 3.2 : 1;
    c.make = kindOf(t.path, roll(), bikes);
    c.off = lane(t.path, c.make);
    const q = spot(c);
    [c.x, c.z] = [q.x, q.z];
    c.coat = from(PAINTS);
    if (c.make === "tractor") c.coat = [0.11, 0.32, 0.1];
    if (c.make === "bus") c.coat = [0.66, 0.06, 0.05];
    c.m.yaw = Math.atan2(q.dx, q.dz);
    c.m.x = q.x - corner.x;
    c.m.z = q.z - corner.z;
    c.m.y = paved(Math.floor(c.m.x), Math.floor(c.m.z));
    c.m.pitch = 0;
    c.want = 0.88 + roll() * 0.3;
    c.pace = QUICK[t.path.kind] * 0.8;
    c.wait = c.stuck = c.stun = c.until = 0;
    c.slip = [0, 0];
    c.on = true;
  }
  function call(c: Driver, line: readonly [string, string], time: number) {
    c.shout = line;
    c.until = time + 3;
  }
  const loud = (c: Driver, you: Machine) =>
    0.07 / (1 + Math.hypot(c.m.x - you.x, c.m.z - you.z) / 9);

  function drive(c: Driver, a: Around, dt: number) {
    const { m } = c;
    // Somebody hit it. It slides, and then they have to calm down.
    if (c.slip[0] || c.slip[1]) {
      c.x += c.slip[0] * dt;
      c.z += c.slip[1] * dt;
      const k = Math.exp(-dt / 0.22);
      c.slip = [c.slip[0] * k, c.slip[1] * k];
      if (Math.hypot(...c.slip) < 0.2) c.slip = [0, 0];
    }
    // It follows a carrot that runs along the lane in front of it.
    let q = spot(c);
    const look = 2.6 + c.pace * 0.13;
    for (let n = 0; n < 24 && Math.hypot(q.x - c.x, q.z - c.z) < look; n++) {
      onward(c, 0.5, c.make);
      q = spot(c);
    }
    const off = wrap(Math.atan2(q.x - c.x, q.z - c.z) - m.yaw);
    const [s, k] = [Math.sin(m.yaw), Math.cos(m.yaw)];

    // What is in front of it, and how much room there is.
    const view = { free: 70, who: "" };
    const sees = (
      o: Machine,
      wide: number,
      long: number,
      is: "you" | "car",
    ) => {
      if (Math.abs(o.y - m.y) > 3.5) return;
      const [dx, dz] = [o.x - m.x, o.z - m.z];
      const f = dx * s + dz * k;
      if (f < 0 || f > 36 || Math.abs(dx * k - dz * s) > wide) return;
      const room = f - LONG[c.make] - long - 0.7;
      if (room < view.free) Object.assign(view, { free: room, who: is });
    };
    if (c.stuck < 6)
      for (const o of cars) {
        if (o === c || !o.on) continue;
        const same = Math.cos(o.m.yaw - m.yaw);
        sees(o.m, same < -0.5 ? 0.95 : 1.5, LONG[o.make], "car");
      }
    for (const o of a.others) sees(o, 1.3, 1, "car");
    sees(a.you, a.you.kind === "foot" ? 1.15 : 1.5, 0.6, "you");

    const [x, z] = [Math.floor(m.x + s * 3), Math.floor(m.z + k * 3)];
    const ahead = e.top(x, z, m.y + 4);
    const gone =
      !e.holds(x, 0, z) ||
      Math.abs(ahead - m.y) > 2.4 ||
      e.solid(x, ahead + 1, z) ||
      e.get(x, ahead, z) === WATER;
    if (gone) view.free = Math.min(view.free, 0);

    const later = along(c.path, clamp(c.s + c.dir * 9, 0, c.path.long));
    const bend = Math.abs(
      wrap(Math.atan2(later.dx * c.dir, later.dz * c.dir) - m.yaw),
    );
    const most =
      (c.make === "tractor"
        ? 10
        : c.make === "bike"
          ? 8
          : QUICK[c.path.kind] * (c.make === "truck" ? 0.78 : 1)) * c.want;
    const goal =
      c.stun > 0
        ? 0
        : Math.min(
            most *
              clamp(1.15 - bend * 0.9, 0.3, 1) *
              clamp(1.2 - Math.abs(off), 0.3, 1),
            Math.max(0, view.free) * 1.9,
          );
    c.stun -= dt;
    c.pace += clamp(goal - c.pace, -60 * dt, 11 * dt);
    if (c.pace < 0.05) c.pace = 0;
    const turn = clamp(off, -0.9, 0.9) * Math.min(1, dt * (1.6 + c.pace * 0.3));
    if (c.pace > 0.3) m.yaw = wrap(m.yaw + turn);
    c.x += Math.sin(m.yaw) * c.pace * dt;
    c.z += Math.cos(m.yaw) * c.pace * dt;

    // Patience is a virtue, and has an end.
    const held = c.pace < 0.6 && c.stun <= 0;
    c.stuck =
      held && view.who === "car"
        ? c.stuck + dt
        : c.stuck > 6 && c.stuck < 9
          ? c.stuck + dt
          : 0;
    c.wait = held && view.who === "you" ? c.wait + dt : 0;
    if (c.wait > 1.7 && a.time > c.said) {
      c.said = a.time + 5 + roll() * 3;
      if (c.make !== "bike") horn(loud(c, a.you), c.make === "truck" ? 0.6 : 1);
      call(c, from(WAITS), a.time);
    }
    if (gone && held && a.time > c.said) {
      // There is no road any more. Back again.
      c.said = a.time + 2;
      c.dir = c.dir > 0 ? -1 : 1;
      c.pace = 0.5;
      m.yaw = wrap(m.yaw + 0.6);
    }

    m.x = c.x - corner.x;
    m.z = c.z - corner.z;
    const under = (f: number) => {
      const [ux, uz] = [Math.sin(m.yaw) * f, Math.cos(m.yaw) * f];
      const t = e.top(Math.floor(m.x + ux), Math.floor(m.z + uz), m.y + 3);
      return Math.abs(t - m.y) < 3 ? t : m.y;
    };
    const [front, back] = [under(0.9), under(-0.9)];
    m.y += ((front + back) / 2 - m.y) * Math.min(1, dt * 11);
    m.pitch += (Math.atan2(front - back, 2.6) - m.pitch) * Math.min(1, dt * 9);
    m.speed = c.pace;
    m.spin += c.pace * dt;
  }

  /** Somebody who just walks, and sometimes turns a corner. */
  function create(i: number): Walker {
    const p: Person = {
      m: start("foot", 0, 0, e),
      name: NAMES[(i * 5) % NAMES.length],
      coat: COATS[(i * 7 + 3) % COATS.length],
      way: 0,
      rest: 0,
      line: 0,
      until: 0,
    };
    const w: Walker = {
      p,
      at: [0, 0],
      next: 0,
      path: null as unknown as Path,
      s: 0,
      dir: 1,
      off: 0,
      since: 0,
    };
    p.stroll = (m) => {
      if (!w.path) return [0, 0];
      let q = spot(w);
      const [x, z] = [m.x + corner.x, m.z + corner.z];
      for (let n = 0; n < 8 && Math.hypot(q.x - x, q.z - z) < 1.4; n++) {
        const side = Math.sign(w.off) || 1;
        const was = w.path;
        onward(w, 0.4, "foot");
        // They cross the street only at a corner.
        if (w.path !== was) w.off = lane(w.path, "foot") * side;
        q = spot(w);
      }
      const [dx, dz] = [q.x - x, q.z - z];
      const far = Math.hypot(dx, dz) || 1;
      return [(dx / far) * 0.32, (dz / far) * 0.32];
    };
    away(w);
    return w;
  }
  const NOWHERE = -99999;
  const away = (w: Walker) => {
    w.p.m.x = w.p.m.z = NOWHERE;
    w.path = null as unknown as Path;
  };
  function appear(w: Walker, t: Trip) {
    Object.assign(w, t);
    const q = spot(w);
    const { m } = w.p;
    m.x = q.x - corner.x;
    m.z = q.z - corner.z;
    m.y = paved(Math.floor(m.x), Math.floor(m.z));
    m.fall = m.speed = 0;
    m.yaw = Math.atan2(q.dx, q.dz);
    w.at = [m.x, m.z];
    w.next = 0;
    w.p.says = voicesAt(q.x, q.z);
    w.p.line = w.p.until = w.p.rest = 0;
    w.p.shout = w.p.heard = undefined;
    w.p.bumps = 0;
  }
  for (let i = 0; i < many[1]; i++) walkers.push(create(i));
  for (let i = 0; i < many[0]; i++)
    cars.push({
      m: start("car", 0, 0, e),
      make: "car",
      coat: PAINTS[i % PAINTS.length],
      x: 0,
      z: 0,
      pace: 0,
      want: 1,
      wait: 0,
      stuck: 0,
      slip: [0, 0],
      stun: 0,
      on: false,
      until: 0,
      said: 0,
      path: null as unknown as Path,
      s: 0,
      dir: 1,
      off: 0,
      since: 0,
    });

  let turn = 0;
  return {
    /** They belong to everybody else who lives here, so you can talk to them. */
    people: walkers.map((w) => w.p),
    cars,
    tick(a: Around, dt: number) {
      // Your land counts from another corner now, and they are in the world.
      const [mx, mz] = [a.corner.x - corner.x, a.corner.z - corner.z];
      if (mx || mz) {
        corner = { ...a.corner };
        for (const { p } of walkers)
          if (p.m.x !== NOWHERE) {
            p.m.x -= mx;
            p.m.z -= mz;
          }
      }
      const [x, z] = [a.you.x + corner.x, a.you.z + corner.z];
      turn++;
      const reach = clamp(FAR[0] + Math.abs(a.you.speed) * 1.8, ...FAR);
      // One after the other looks whether it is still any use here.
      const c = cars[turn % cars.length];
      if (c) {
        const d = Math.hypot(c.x - x, c.z - z);
        if (
          c.on &&
          (d > reach + 22 || !e.holds(Math.floor(c.m.x), 0, Math.floor(c.m.z)))
        )
          c.on = false;
        if (!c.on) {
          const t = place(a, turn < 90 ? 22 : reach * 0.74, reach, null);
          const q = t && spot(t);
          const room =
            q &&
            cars.every((o) => !o.on || Math.hypot(o.x - q.x, o.z - q.z) > 14);
          if (t && room) enter(c, t);
        }
      }
      const w = walkers[turn % walkers.length];
      // Whoever came to a meeting stays until it is over.
      if (w && !w.p.goal && !(w.p.glad && w.p.glad > a.time)) {
        const { m } = w.p;
        const d = Math.hypot(m.x - a.you.x, m.z - a.you.z);
        if (w.path && a.time > w.next) {
          // Something is in the way: try the other direction.
          const same = Math.hypot(m.x - w.at[0], m.z - w.at[1]) < 1;
          if (same && d > 8 && a.time > w.p.until && !w.p.rest) {
            w.dir = w.dir > 0 ? -1 : 1;
            w.off = -w.off;
            if (d > 40) away(w);
          }
          w.at = [m.x, m.z];
          w.next = a.time + 3;
        }
        if (!w.path || d > WALK) {
          if (w.path) away(w);
          const t = place(a, turn < 90 ? 9 : 64, WALK - 6, "foot");
          if (t) appear(w, t);
        }
      }
      for (const c of cars) if (c.on) drive(c, a, dt);
    },
    /** Nobody is out there now. */
    clear() {
      cars.forEach((c) => (c.on = false));
      walkers.forEach(away);
      turn = 0;
    },
    /**
     * You touch one of them. Says how hard, and gives you a push back. What is
     * heavier than a car just keeps going.
     */
    touch(you: Machine, time: number) {
      if (you.kind === "drone" || you.kind === "lifter") return 0;
      const wide =
        { foot: 0.3, car: 0.5, rover: 0.9, dozer: 2.6, borer: 3, wheel: 4.5 }[
          you.kind
        ] ?? 0.5;
      const heavy = wide > 2;
      let worst = 0;
      for (const c of cars) {
        if (!c.on) continue;
        const [dx, dz] = [you.x - c.m.x, you.z - c.m.z];
        if (Math.abs(dx) + Math.abs(dz) > 12) continue;
        if (Math.abs(you.y - c.m.y) > (heavy ? 5 : 1.6)) continue;
        const [s, k] = [Math.sin(c.m.yaw), Math.cos(c.m.yaw)];
        const [f, l] = [dx * s + dz * k, dx * k - dz * s];
        const [hz, hx] = [LONG[c.make] + wide * 1.3, 0.5 + wide];
        if (Math.abs(f) > hz || Math.abs(l) > hx) continue;
        // Out again, the shortest way.
        const side = hx - Math.abs(l) < hz - Math.abs(f);
        const by = side
          ? (hx - Math.abs(l)) * (Math.sign(l) || 1)
          : (hz - Math.abs(f)) * (Math.sign(f) || 1);
        const [px, pz] = side ? [k * by, -s * by] : [s * by, k * by];
        const mine = heavy ? 0 : you.kind === "foot" ? 1 : 0.55;
        you.x += px * mine;
        you.z += pz * mine;
        c.x -= px * (1 - mine);
        c.z -= pz * (1 - mine);
        if (you.kind === "foot") continue;
        const vx = Math.sin(you.yaw) * you.speed - s * c.pace;
        const vz = Math.cos(you.yaw) * you.speed - k * c.pace;
        const hard = Math.hypot(vx, vz);
        if (hard < 5) continue;
        c.slip = [clamp(vx * 0.42, -16, 16), clamp(vz * 0.42, -16, 16)];
        c.pace *= 0.3;
        c.stun = 1.6 + Math.min(2, hard / 20);
        if (!heavy) you.speed *= 0.5;
        if (time > c.until - 2) call(c, from(DENTS), time);
        c.said = time + 4;
        worst = Math.max(worst, hard);
      }
      if (worst) thud(Math.min(0.2, 0.05 + worst / 300));
      return worst;
    },
    /** Is there a car you could ask for? */
    offer(you: Machine) {
      let best: Driver | null = null;
      let d = 3.6;
      for (const c of cars) {
        if (!c.on || c.make !== "car" || c.pace > 4) continue;
        const far = Math.hypot(c.m.x - you.x, c.m.z - you.z);
        if (far < d && Math.abs(c.m.y - you.y) < 2) [best, d] = [c, far];
      }
      return best && { far: d, car: best };
    },
    /** It is yours now. Whoever drove it gets out and walks on. */
    lend(c: Driver, time: number) {
      c.on = false;
      const w = walkers.reduce((a, b) =>
        Math.abs(b.p.m.x - c.m.x) + Math.abs(b.p.m.z - c.m.z) >
        Math.abs(a.p.m.x - c.m.x) + Math.abs(a.p.m.z - c.m.z)
          ? b
          : a,
      );
      const near = net.near(c.x, c.z, 30, (p) => may(p, "foot"));
      const path = near?.path ?? c.path;
      appear(w, {
        path,
        s: clamp(near?.s ?? c.s, 0.5, path.long - 0.5),
        dir: 1,
        off: lane(path, "foot"),
        since: 0,
      });
      const [s, k] = [Math.sin(c.m.yaw), Math.cos(c.m.yaw)];
      Object.assign(w.p.m, {
        x: c.m.x + k * 1.6,
        z: c.m.z - s * 1.6,
        y: c.m.y,
      });
      w.at = [w.p.m.x, w.p.m.z];
      w.p.rest = 3;
      say(w.p, from(LENDS), time, 4);
      return { m: c.m, coat: c.coat };
    },
    /** far: how far away something is, or nothing if you can't see it. */
    seen(far: (m: Machine) => number | null, night: number) {
      const list: Array<[far: number, make: () => Box[]]> = [];
      for (const c of cars) {
        const d = c.on ? far(c.m) : null;
        // What moves that fast matters more than somebody who is as close.
        if (d !== null)
          list.push([
            d * 0.6,
            () => (d > 84 ? simple(c, night) : draw(c, night)),
          ]);
      }
      return list;
    },
  };
}
export type Traffic = ReturnType<typeof createTraffic>;

/** From far away a colour, a window and two lights are enough. */
function simple({ m, make, coat }: Driver, night: number): Box[] {
  const [long, high, wide] = {
    car: [1.15, 0.33, 0.47],
    van: [1.5, 0.5, 0.5],
    truck: [3.8, 0.9, 0.62],
    bus: [3.55, 0.68, 0.6],
    tractor: [1.3, 0.55, 0.5],
    bike: [0.4, 0.5, 0.16],
  }[make];
  const [s, k] = [Math.sin(m.yaw), Math.cos(m.yaw)];
  const add = (
    y: number,
    d: number,
    size: readonly [number, number, number],
    [r, g, b]: readonly number[],
    glow = 0,
  ) =>
    [
      m.x + s * d,
      m.y + y,
      m.z + k * d,
      ...size,
      ...[m.yaw, -m.pitch, r, g, b, glow],
    ] as Box;
  const body = add(high + 0.14, 0, [wide, high, long], coat);
  if (make === "bike") return [body];
  return [
    body,
    add(high * 1.5 + 0.14, 0, [wide + 0.01, high * 0.3, long * 0.6], PANE),
    add(0.45, long, [0.4, 0.07, 0.04], [1, 0.9, 0.7], 0.8 + night * 2.4),
    add(0.45, -long, [0.4, 0.06, 0.04], [0.9, 0.05, 0.03], 0.4 + night),
  ];
}
const DARK = [0.05, 0.055, 0.07];
const PANE = [0.08, 0.13, 0.17];
const PALE = [0.78, 0.79, 0.78];
/** One vehicle out of a few boxes, turned and tilted with it. */
function draw(c: Driver, night: number): Box[] {
  const { m, make, coat } = c;
  if (make === "car") return boxes(m, coat);
  const out: Box[] = [];
  const [s, k] = [Math.sin(m.yaw), Math.cos(m.yaw)];
  const lean = Math.tan(m.pitch);
  const add = (
    a: number,
    y: number,
    d: number,
    hx: number,
    hy: number,
    hz: number,
    [r, g, b]: readonly number[],
    glow = 0,
    tilt = -m.pitch,
  ) =>
    out.push([
      m.x + k * a + s * d,
      m.y + y + d * lean,
      m.z - s * a + k * d,
      ...[hx, hy, hz, m.yaw, tilt, r, g, b, glow],
    ] as Box);
  const wheels = (r: number, ...at: number[]) =>
    at.forEach((d) => add(0, r, d, 0.5, r, -10, DARK, 0, m.spin / -r));
  const lamps = (front: number, back: number) => {
    for (const a of [-0.36, 0.36]) {
      add(a, 0.48, front, 0.1, 0.07, 0.03, [1, 0.9, 0.7], 0.7 + night * 1.6);
      add(a, 0.46, back, 0.1, 0.06, 0.03, [0.9, 0.05, 0.03], 0.3 + night);
    }
  };
  if (make === "van") {
    wheels(0.23, -0.95, 0.95);
    add(0, 0.72, -0.25, 0.5, 0.5, 1.25, coat);
    add(0, 0.5, 1.2, 0.49, 0.28, 0.3, coat);
    add(0, 0.92, 1.04, 0.45, 0.2, 0.05, PANE, 0.1);
    lamps(1.5, -1.51);
  } else if (make === "truck") {
    wheels(0.26, 2.7, -2.3, -3.1);
    add(0, 0.95, 2.75, 0.6, 0.7, 0.75, coat);
    add(0, 1.2, 3.49, 0.52, 0.28, 0.03, PANE, 0.1);
    add(0, 1.14, -1, 0.62, 0.8, 2.8, PALE);
    add(0, 1.14, -1, 0.63, 0.14, 2.81, coat);
    lamps(3.52, -3.82);
  } else if (make === "bus") {
    wheels(0.26, 2.4, -2.2);
    add(0, 0.5, 0, 0.6, 0.28, 3.55, coat);
    add(0, 1.04, 0, 0.59, 0.3, 3.53, PANE, night * 0.9 + 0.08);
    add(0, 1.42, 0, 0.6, 0.1, 3.55, coat);
    lamps(3.57, -3.57);
  } else if (make === "tractor") {
    wheels(0.24, 0.95);
    for (const a of [-0.5, 0.5])
      add(a, 0.48, -0.55, 0.13, 0.48, -10, DARK, 0, m.spin / -0.48);
    add(0, 0.72, 0.65, 0.27, 0.24, 0.75, coat);
    add(0, 1.12, -0.5, 0.36, 0.42, 0.42, PANE, 0.1);
    add(0, 1.56, -0.5, 0.42, 0.05, 0.48, coat);
    lamps(1.42, -0.98);
  } else {
    // Two wheels, and somebody who is glad about the weather.
    for (const d of [-0.42, 0.42])
      add(0, 0.27, d, 0.03, 0.27, -10, DARK, 0, m.spin / -0.27);
    add(0, 0.42, 0, 0.03, 0.05, 0.4, coat);
    add(0, 0.62, 0.34, 0.18, 0.02, 0.03, DARK);
    const kick = Math.sin(m.spin * 1.3) * 0.1;
    for (const a of [-0.09, 0.09])
      add(a, 0.4 + kick * Math.sign(a), 0, 0.06, 0.2, 0.07, DARK);
    add(0, 0.82, -0.04, 0.16, 0.2, 0.1, coat, 0, 0.35);
    add(0, 1.12, 0.06, 0.09, 0.1, 0.1, [0.7, 0.48, 0.34]);
    add(0, 1.22, 0.05, 0.11, 0.05, 0.13, coat);
  }
  return out;
}
/** Four sails out of laths, or three wings that are as long as a house. */
export function sails({ kind, x, y, z }: Mill, time: number): Box[] {
  const old = kind === "mill";
  const out: Box[] = [
    [x, y, z + 0.4, 0.45, 0.45, old ? 1.3 : 0.9, 0, 0, 0.3, 0.3, 0.31, 0],
  ];
  const turn = time * (old ? 0.62 : 0.95) + x;
  const many = old ? 4 : 3;
  for (let i = 0; i < many; i++) {
    const a = turn + (i * Math.PI * 2) / many;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const add = (
      far: number,
      side: number,
      long: number,
      wide: number,
      deep: number,
      [r, g, b]: number[],
    ) =>
      out.push([
        x + c * far - s * side,
        y + s * far + c * side,
        z - 0.9,
        ...[deep, wide, long, Math.PI / 2, a, r, g, b, 0],
      ] as Box);
    if (old) {
      add(5.4, 0, 5.4, 0.13, 0.13, [0.28, 0.17, 0.1]);
      add(6.2, 0.72, 4.3, 0.6, 0.05, [0.8, 0.77, 0.7]);
    } else {
      add(4.2, 0.1, 4.2, 0.5, 0.14, [0.86, 0.87, 0.87]);
      add(12, 0, 4.2, 0.28, 0.09, [0.88, 0.89, 0.89]);
    }
  }
  return out;
}
/** So far it is from here to a village, for its name on the screen. */
export const villages = () =>
  VILLAGES.flatMap((v) => {
    const l = roads().find((r) => r.way.name === v.way);
    if (!l) return [];
    let i = 0;
    while (i < l.s.length - 1 && l.s[i] < v.from + v.long / 2) i++;
    return [{ name: v.name, x: l.x[i], z: l.z[i], r: v.long / 2 + 14 }];
  });
