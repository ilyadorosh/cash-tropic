import { BED, RIDES, type Ride } from "./campus";
import { createHill } from "./hill";
import {
  forget,
  keep,
  keepTown,
  load,
  loadTown,
  type Place,
  stay,
} from "./keep";
import { RING, ringAt, shape } from "./land";
import { createLight, CROWD, LENS, type Light, type View } from "./light";
import {
  BORE,
  type Box,
  boxes,
  DOOR,
  type Hands,
  type Kind,
  type Machine,
  run,
  spot,
  start,
  wrap,
} from "./machines";
import {
  AIR,
  CONCRETE,
  CUBIC,
  Earth,
  GLASS,
  HOLD,
  inside,
  LAMP,
  LEAF,
  NX,
  NY,
  NZ,
  type Piece,
  PIECES,
  ROAD,
  ROOF,
  STONE,
  TIMBER,
  turned,
  WATER,
} from "./matter";
import { invite, knock, type Line, MOST_GUESTS, pipe } from "./link";
import {
  agreed,
  ask,
  count as tally,
  FEAST,
  happy,
  measure,
  type Page,
  type Plan,
  waysTo,
  WISHES,
  YES,
} from "./plan";
import { drawMap } from "./map";
import { type Sign, SIGNS, STOPS } from "./signs";
import {
  FELL,
  type Line as LineOf,
  next,
  type Person,
  say,
  settle,
  stroll,
} from "./people";
import { createHost, createVisit, type Host, type Visit } from "./together";

export const MACHINES: Array<{
  id: Kind;
  name: string;
  icon: string;
  far: number;
}> = [
  { id: "foot", name: "On foot", icon: "🚶", far: 5.5 },
  { id: "car", name: "Car", icon: "🚗", far: 11 },
  { id: "drone", name: "Drone", icon: "🛸", far: 7 },
  { id: "wheel", name: "Excavator", icon: "⛏️", far: 66 },
  { id: "dozer", name: "Dozer", icon: "🚜", far: 38 },
  { id: "borer", name: "Borer", icon: "🌀", far: 40 },
  { id: "lifter", name: "Lifter", icon: "🚁", far: 64 },
];
/** What you can lay by hand, one cell at a time. */
export const HAND = [
  { name: "Stone", m: STONE },
  { name: "Timber", m: TIMBER },
  { name: "Glass", m: GLASS },
  { name: "Roof", m: ROOF },
  { name: "Concrete", m: CONCRETE },
  { name: "Paving", m: ROAD },
  { name: "Lamp", m: LAMP },
  { name: "Hedge", m: LEAF },
];
/** How far from behind you look, so the working end is in sight. */
const SIDE: Partial<Record<Kind, number>> = {
  wheel: 0.55,
  dozer: 0.25,
  borer: 0.95,
};
const STEP = 1 / 60;
const REACH = 7;
const COLOURS: Array<[number, number, number]> = [
  [0.72, 0.1, 0.07],
  [0.1, 0.24, 0.5],
  [0.82, 0.8, 0.75],
  [0.16, 0.32, 0.22],
  [0.85, 0.55, 0.12],
];
const YOU: [number, number, number] = [0.92, 0.42, 0.12];
/** The host first, then the guests in the order they came. */
const COATS: Array<[number, number, number]> = [
  YOU,
  [0.1, 0.55, 0.78],
  [0.8, 0.2, 0.5],
  [0.35, 0.65, 0.2],
  [0.55, 0.35, 0.8],
  [0.9, 0.75, 0.15],
];
/** What you can call to each other. Only these, so nothing bad gets through. */
export const CALLS = ["👋", "❤️", "😄", "👀"];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const cubic = (n: number) => `${(n * CUBIC).toLocaleString("en")} m³`;
/** You look out of its own eyes: no steep view from above, no cutaway. */
const slim = (k: Kind) => k === "foot" || k === "car" || k === "drone";

export interface Facts {
  load: number;
  parts: number;
  closed: boolean;
  under: boolean;
  /** What you could do right here: talk, read, get in, slide. */
  near: string;
  /** Digging together: how many others are here, and whose land it is. */
  others: number;
  role: "alone" | "host" | "guest";
}
/** What the panel shows of a plan. */
export interface Talk {
  what: Plan["what"];
  all: Array<{
    name: string;
    icon: string;
    word: string;
    en: string;
    have: number;
    need: number;
    heard: boolean;
    happy: boolean;
  }>;
}
/** A sign, and the pages if it is the town's book. */
export type Reading = Sign & { pages?: Page[] };
/** Somebody else on this land, as their browser last told us. */
interface Other {
  m: Machine;
  to: Machine;
  id: number;
  call: string;
  until: number;
}

/** Everything that lives outside of React. */
export function createSite(
  canvas: HTMLCanvasElement,
  over: HTMLCanvasElement,
  tell: {
    facts(f: Facts): void;
    kind(k: Kind): void;
    say(text: string): void;
    read(sign: Reading | null): void;
    plan(p: Talk | null): void;
    broken(why: string): void;
  },
) {
  const e = new Earth();
  let light: Light = createLight(canvas, e);
  const pen = over.getContext("2d")!;
  const held = new Set<string>();
  const stick = { x: 0, y: 0 };
  const look = { yaw: 0, tilt: 0.42, zoom: 1, at: -9 };
  /** You, in person. While you drive you sit inside. */
  let walker: Machine;
  /** Whatever you steer: yourself, or one of the fleet. */
  let me: Machine;
  let fleet: Machine[] = [];
  let people: Person[] = [];
  let block = STONE;
  let aim: { hit: number[]; free: number[] | null } | null = null;
  let handAt = 0;
  let lastBuilt = -99;
  let near: Facts["near"] = "";
  let dust: Array<View["dust"][number] & { born: number; most: number }> = [];
  let shake = 0;
  let role: Facts["role"] = "alone";
  let host: Host | null = null;
  let door: Awaited<ReturnType<typeof invite>> | null = null;
  let visit: Visit | null = null;
  let to: Line | null = null;
  let myId = 0;
  let sendAt = 0;
  /** What you and others wrote, what was built, and what is planned. */
  let signs: Sign[] = [];
  let book: Page[] = [];
  let plan: Plan | null = null;
  let reading: Sign | null = null;
  let ride: { r: Ride; t: number } | null = null;
  const hill = createHill(e);
  /** Who speaks next. One after the other, so everybody can be read. */
  let turns: Array<{ at: number; who: number; line: LineOf }> = [];
  const others = new Map<number, Other>();
  const lines = new Map<number, Line>();
  let piece: Piece = PIECES[0].piece;
  let copied: Piece | null = null;
  let parts = 0;
  let closed = false;
  let beam = 0;
  let clock = 0;
  let last = 0;
  let owed = 0;
  let frame = 0;
  let area = 0;
  let slow = 0;
  let count = 0;
  let growAt = 0;
  let savedAt = 0;
  let saved = 0;
  let saving = false;
  let stayed = "";
  let gone = false;
  let seen = { x: 0, y: 0, z: 0 };
  let small = false;
  let fixed = false;
  const touch = matchMedia("(pointer: coarse)").matches;

  const hands = (): Hands => ({
    gas: clamp(
      (held.has("up") ? 1 : 0) - (held.has("down") ? 1 : 0) - stick.y,
      -1,
      1,
    ),
    steer: clamp(
      (held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0) + stick.x,
      -1,
      1,
    ),
    lift: (held.has("rise") ? 1 : 0) - (held.has("sink") ? 1 : 0),
    dig: held.has("dig"),
    dump: held.has("dump"),
    jump: held.has("rise"),
  });

  /** On foot you go where you look, sideways and backwards too. */
  function onFoot(h: Hands): Hands {
    const s = Math.sin(look.yaw);
    const c = Math.cos(look.yaw);
    return {
      ...h,
      go: [s * h.gas - c * h.steer, c * h.gas + s * h.steer],
    };
  }

  /** One cell at a time, exactly where you look. */
  function byHand(h: Hands) {
    if ((!h.dig && !h.dump) || clock < handAt || !aim) return;
    if (h.dig) {
      const [x, y, z] = aim.hit;
      if (e.load >= HOLD) return;
      if (e.take(x, y, z)) handAt = clock + 0.1;
      return;
    }
    if (!aim.free) return;
    const [x, y, z] = aim.free;
    const body =
      Math.abs(x + 0.5 - me.x) < 0.8 &&
      Math.abs(z + 0.5 - me.z) < 0.8 &&
      y + 1 > me.y &&
      y < me.y + 0.9;
    if (body) return;
    if (e.load < 1) {
      handAt = clock + 1;
      return tell.say("Your hands are empty. Dig something first.");
    }
    if (e.give(x, y, z, block)) {
      handAt = clock + 0.14;
      lastBuilt = clock;
    }
  }

  /** The first cell in the middle of the picture, and the free one before it. */
  function target(v: View) {
    aim = null;
    if (me.kind !== "foot") return;
    const from = Math.hypot(v.eye[0] - me.x, v.eye[2] - me.z);
    let free: number[] | null = null;
    // Steps small enough not to slip through a corner.
    for (let t = Math.max(0, from - 0.6); t < from + REACH; t += 0.06) {
      const c = [0, 1, 2].map((i) => Math.floor(v.eye[i] + v.ahead[i] * t));
      const m = e.get(c[0], c[1], c[2]);
      if (m !== AIR && m !== WATER) {
        if (inside(c[0], c[1], c[2])) aim = { hit: c, free };
        return;
      }
      if (!free || free.some((q, i) => q !== c[i])) free = c;
    }
  }

  const over2 = (m: Machine) => e.top(m.x, m.z) > m.y + 1.5;
  /** Out of the machine, next to it, on solid ground. */
  function out() {
    if (me === walker) return;
    if (me.kind === "drone") return;
    const wide = DOOR[me.kind] - 1;
    const under = over2(me);
    for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI, 0]) {
      const x = clamp(me.x + Math.sin(me.yaw + a) * wide, 2, NX - 2);
      const z = clamp(me.z + Math.cos(me.yaw + a) * wide, 2, NZ - 2);
      const y = e.top(x, z, under ? me.y + 6 : NY);
      Object.assign(walker, { x, y, z, yaw: me.yaw, speed: 0, fall: 0 });
      if (me.kind === "lifter" || Math.abs(y - me.y) < 6) break;
    }
  }
  function nearest() {
    let best: Machine | null = null;
    let d = Infinity;
    for (const m of fleet) {
      const far = Math.hypot(m.x - me.x, m.z - me.z, (m.y - me.y) / 2);
      if (m !== me && far < DOOR[m.kind] && far < d) {
        best = m;
        d = far;
      }
    }
    return best;
  }
  function someone() {
    let best: Person | null = null;
    let d = 4;
    for (const p of people) {
      const far = Math.hypot(p.m.x - me.x, p.m.y - me.y, p.m.z - me.z);
      if (far < d) {
        best = p;
        d = far;
      }
    }
    return best;
  }
  /** The nearest thing that you could do something with. */
  function nearby(): { label: string; go(): void } | null {
    const all: Array<{ far: number; label: string; go(): void }> = [];
    const far = (p: { x: number; y: number; z: number }) =>
      Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z);
    // Whoever still wants to be heard comes before whoever is closer.
    const p =
      plan?.who
        .filter((_, k) => !plan!.heard[k])
        .map((i) => people[i])
        .find((q) => q && far(q.m) < 4) ?? someone();
    if (p) {
      const k = plan ? plan.who.indexOf(people.indexOf(p)) : -1;
      const open = k >= 0 && !plan!.heard[k];
      all.push({
        // Whoever came to be heard comes first.
        far: far(p.m) - (open ? 3 : 0),
        label: open ? `Listen to ${p.name}` : `Talk to ${p.name}`,
        go: () =>
          k >= 0 && plan ? hear(k, p) : next(p, clock, clock - lastBuilt < 90),
      });
    }
    for (const s of [...SIGNS, ...signs])
      if (far(s) < 3.4)
        all.push({ far: far(s), label: `Read: ${s.title}`, go: () => read(s) });
    for (const r of RIDES) {
      const d = far({ x: r.from[0], y: r.from[1], z: r.from[2] });
      if (d < 3)
        all.push({ far: d, label: r.label, go: () => (ride = { r, t: 0 }) });
    }
    const seed = { x: BED.x + BED.n / 2 + 6, y: SIGNS[0].y, z: BED.z - 3 };
    seed.y = e.top(seed.x, seed.z, me.y + 2);
    if (far(seed) < 3)
      all.push({
        far: far(seed),
        label: "Next creature",
        go: () => {
          if (role === "guest") send({ t: "grow" });
          else tell.say(`${hill.next()} grows from a single cell.`);
        },
      });
    const m = nearest();
    if (m)
      all.push({
        far: far(m) + 1,
        label: `Get in: ${MACHINES.find((k) => k.id === m.kind)!.name}`,
        go: () => sit(m),
      });
    return all.sort((a, b) => a.far - b.far)[0] ?? null;
  }
  function read(s: Sign | null) {
    reading = s;
    tell.read(s && (s.book ? { ...s, pages: book } : s));
  }
  /** To whoever owns the ground you stand on. */
  const send = (what: object) => to && pipe(to.sure).send(JSON.stringify(what));

  // ── What people agree on ──────────────────────────────────────────────────

  /** Everybody has to know: the panel, the friends, and tomorrow. */
  function publish() {
    show();
    if (role === "guest") return;
    host?.tell(town());
    keepTown({ signs, book, plan }).catch(() => {});
  }
  const town = () => ({
    t: "town",
    signs,
    book,
    plan: plan && { ...plan, old: [] },
  });
  function show() {
    tell.plan(
      plan && {
        what: plan.what,
        all: plan.wishes.map((w, k) => ({
          ...WISHES[w],
          name: people[plan!.who[k]]?.name ?? "",
          have: plan!.have[k] ?? 0,
          heard: !!plan!.heard[k],
          happy: happy(plan!, k),
        })),
      },
    );
    if (reading?.book) tell.read({ ...reading, pages: book });
  }
  /** You tell the neighbours what you are up to, and they come. */
  function propose(hit: number[], from: Plan["at"]) {
    const [x, y, z] = from;
    const ways = waysTo(e, x, y, z);
    const near = people
      .map((p, i) => ({ i, far: ways.far(p.m.x, p.m.z), p }))
      .sort(
        (a, b) =>
          (a.far < 0 ? 999 : a.far) - (b.far < 0 ? 999 : b.far) ||
          Math.hypot(a.p.m.x - x, a.p.m.z - z) -
            Math.hypot(b.p.m.x - x, b.p.m.z - z),
      )
      // Nobody by the same name twice, so it is clear who is who.
      .filter((n, k, all) => all.findIndex((o) => o.p.name === n.p.name) === k)
      .slice(0, 5);
    if (!ways.spot(4, 1))
      return tell.say("Nobody can get here on foot. Just build.");
    plan = ask(
      e,
      hit[0],
      hit[1],
      hit[2],
      near.map((n) => n.i),
      from,
    );
    gather();
    publish();
  }
  /** Those who live here come to the meeting. Whoever lives far takes a train. */
  function gather() {
    people.forEach((p) => (p.goal = undefined));
    if (!plan) return;
    const ways = waysTo(e, ...plan.at);
    plan.who.forEach((i, k) => {
      const p = people[i];
      if (!p) return;
      const far = ways.far(p.m.x, p.m.z);
      if (far < 0 || far > 60) {
        const spot = ways.spot(12 + k * 2, i + k) ?? ways.spot(4, i + k);
        if (spot)
          Object.assign(p.m, {
            x: spot[0] + 0.5,
            y: spot[1],
            z: spot[2] + 0.5,
            fall: 0,
          });
      }
      p.goal = { ways, near: 3 + (k % 3) };
    });
  }
  function inTurn(who: number[], lines: LineOf[], from: number) {
    turns = who.map((w, k) => ({
      at: clock + from + k * 2.2,
      who: w,
      line: lines[k % lines.length],
    }));
  }
  const hush = () =>
    people.forEach((p) => {
      p.until = Math.min(p.until, clock);
    });
  function hear(k: number, p?: Person) {
    if (!plan) return;
    if (p) hush();
    const all = plan.heard.filter(Boolean).length;
    if (p) say(p, WISHES[plan.wishes[k]].line, clock, 7);
    if (plan.heard[k]) return;
    if (role === "guest") return send({ t: "heard", k });
    plan.heard[k] = true;
    if (all === plan.heard.length - 1) {
      tell.say("Everybody has been heard. Now build it, your way.");
      inTurn(
        plan.who.filter((_, q) => q !== k),
        YES,
        4,
      );
    }
    publish();
  }
  function check() {
    if (!plan || role === "guest") return;
    const have = measure(e, plan);
    if (have.some((v, k) => v !== plan!.have[k])) {
      plan.have = have;
      publish();
    }
    if (!agreed(plan)) return;
    book.unshift({
      when: new Date().toISOString().slice(0, 10),
      what: plan.what,
      wishes: plan.wishes,
      from: plan.base.built,
      to: tally(e, plan.box).built,
    });
    book = book.slice(0, 50);
    const { who } = plan;
    plan = null;
    feast(who);
    host?.tell({ t: "feast", who });
    publish();
  }
  function feast(who: number[]) {
    hush();
    who.forEach((i) => {
      if (people[i])
        Object.assign(people[i], { goal: undefined, glad: clock + 12 });
    });
    inTurn(who, FEAST, 0.3);
    tell.say("Everybody got their wish! It is in the town's book now.");
  }
  function post(s: Pick<Sign, "x" | "y" | "z" | "title" | "de">) {
    signs = [...signs, tidy(s)].slice(-60);
    publish();
  }
  function unpost(x: number, z: number) {
    signs = signs.filter((s) => Math.hypot(s.x - x, s.z - z) > 0.01);
    publish();
  }

  /** Changes over, and looks the same way as before. */
  function sit(m: Machine) {
    if (m === me) return;
    if (m.kind === "foot") {
      out();
      held.clear();
    } else if (me !== walker) out();
    me = m;
    look.at = -9;
    if (!slim(m.kind)) look.tilt = Math.max(look.tilt, 0.42);
    else if (look.tilt > 0.6) look.tilt = 0.3;
    if (m.kind === "foot") look.tilt = 0.12;
    look.zoom = 1;
    tell.kind(m.kind);
  }

  function moment() {
    const h = hands();
    stroll(people, e, me, clock, STEP);
    if (role !== "guest") {
      const watched = (m: Machine) => hill.near(m.x, m.z);
      if (watched(me) || Array.from(others.values()).some((o) => watched(o.m)))
        hill.tick();
      if (plan && count % 40 === 0) check();
    }
    while (turns.length && turns[0].at <= clock) {
      const { who, line } = turns.shift()!;
      if (people[who]) say(people[who], line, clock, 2.1);
    }
    if (ride && me === walker) slideOn();
    else if (me.kind === "foot") {
      run(me, e, onFoot(h), STEP);
      byHand(h);
    } else if (me.kind === "lifter") {
      run(me, e, { ...h, dig: false, dump: false }, STEP);
      if (h.dig) {
        const y = e.top(me.x, me.z);
        e.eat(me.x, y - 1, me.z, 5, 60);
      }
    } else run(me, e, h, STEP);
    // Whatever nobody steers still falls when you dig below it.
    if (count % 3 === 0)
      for (const m of [walker, ...fleet])
        if (m !== me && (m !== walker || me.kind === "drone"))
          if (m.kind !== "drone" && m.kind !== "lifter") rest(m);
    // On somebody else's land the ground only moves in their browser.
    if (role !== "guest") e.step();
    for (let f = e.falls.pop(); f; f = e.falls.pop()) {
      crash(f);
      host?.tell({ t: "fall", ...f });
    }
    if (role !== "alone") share();
    clock += STEP;
    if (e.load >= HOLD && (h.dig || me.kind === "borer") && count % 60 === 0)
      tell.say("Your load is full. It has to go somewhere.");
  }

  /** Down the parabola, or up in the lift. */
  function slideOn() {
    const { r } = ride!;
    ride!.t = Math.min(1, ride!.t + STEP / 1.5);
    const t = r.curve ? ride!.t ** 1.4 : ride!.t;
    const way = (k: number) => r.from[k] + (r.to[k] - r.from[k]) * t;
    const high = r.from[1] - r.to[1];
    // h · x² / d², measured from below.
    const y = r.curve ? r.to[1] + high * (1 - t) ** 2 : way(1);
    Object.assign(me, { x: way(0), y, z: way(2), speed: 0, fall: 0 });
    if (r.curve) me.yaw = Math.atan2(r.to[0] - r.from[0], r.to[2] - r.from[2]);
    if (ride!.t === 1) ride = null;
  }

  // ── Digging together ──────────────────────────────────────────────────────

  /** Fifteen times a second: what changed, and where everybody is. */
  function share() {
    for (const o of others.values()) {
      const { m, to } = o;
      const near = 1 - Math.exp(-STEP / 0.07);
      // Too far to have walked there: they called a machine, or jumped in.
      const jump = Math.hypot(to.x - m.x, to.y - m.y, to.z - m.z) > 14;
      for (const k of ["x", "y", "z"] as const)
        m[k] = jump ? to[k] : m[k] + (to[k] - m[k]) * near;
      m.yaw += wrap(to.yaw - m.yaw) * near;
      m.pitch += (to.pitch - m.pitch) * near;
      m.speed = to.speed;
      m.busy = to.busy;
      m.spin +=
        STEP *
        (m.kind === "foot"
          ? m.speed * 1.5
          : m.kind === "drone"
            ? 40
            : m.kind === "lifter"
              ? 26
              : m.busy * 5);
    }
    if (clock < sendAt) return;
    sendAt = clock + 1 / 15;
    const here = [myId, me.kind, me.x, me.y, me.z, me.yaw, me.pitch].map((v) =>
      typeof v === "number" ? Math.round(v * 100) / 100 : v,
    );
    here.push(Math.round(me.speed * 10) / 10, me.busy > 0.3 ? 1 : 0);
    if (host) {
      host.tick();
      const all = [here];
      others.forEach(({ id, to: o }) =>
        all.push([id, o.kind, o.x, o.y, o.z, o.yaw, o.pitch, o.speed, o.busy]),
      );
      const text = JSON.stringify(all);
      lines.forEach((l) => pipe(l.quick).send(text));
    } else if (visit && to) {
      visit.tick();
      pipe(to.quick).send(JSON.stringify([here]));
    }
  }
  /** Where they say they are. Only numbers that make sense get in. */
  function seenAt(text: unknown, only?: number) {
    let list: unknown;
    try {
      list = JSON.parse(String(text));
    } catch {
      return;
    }
    if (!Array.isArray(list)) return;
    for (const p of list.slice(0, MOST_GUESTS + 1)) {
      if (!Array.isArray(p)) continue;
      const id = only ?? Number(p[0]);
      const kind = MACHINES.find((k) => k.id === p[1])?.id;
      const n = p.slice(2, 9).map(Number);
      if (id === myId || !kind || n.length < 7 || !n.every(Number.isFinite))
        continue;
      const m: Machine = {
        kind,
        x: clamp(n[0], 0, NX),
        y: clamp(n[1], 0, NY + 60),
        z: clamp(n[2], 0, NZ),
        yaw: n[3],
        pitch: clamp(n[4], -2, 2),
        speed: clamp(n[5], -60, 60),
        busy: n[6] ? 1 : 0,
        turn: 0,
        fall: 0,
        spin: 0,
      };
      const o = others.get(id);
      if (o) {
        o.to = m;
        if (o.m.kind !== kind) o.m = { ...m };
      } else if (others.size <= MOST_GUESTS)
        others.set(id, { id, m: { ...m }, to: m, call: "", until: 0 });
    }
  }
  function called(id: number, which: unknown) {
    const o = others.get(id);
    const call = CALLS[Number(which)];
    if (o && call) Object.assign(o, { call, until: clock + 4 });
  }

  /** Lets others onto your land. Returns the code for the link. */
  async function openUp() {
    if (door) return door.room;
    host ??= createHost(e, () => closed);
    const h = host;
    door = await invite(
      async (l) => {
        // Listen first: they may send something while the land is packed.
        let id = 0;
        l.onclose = () => {
          if (!id) return;
          h.leave(id);
          others.delete(id);
          lines.delete(id);
          h.tell({ t: "bye", id });
          tell.say("Somebody went home. What they carried is yours now.");
        };
        l.sure.onmessage = ({ data }) => {
          if (data instanceof ArrayBuffer) return h.receive(id, data);
          try {
            const what = JSON.parse(data);
            if (what.t === "call") {
              called(id, what.k);
              h.tell({ t: "call", id, k: Number(what.k) }, id);
            } else if (what.t === "grow") hill.next();
            else if (what.t === "ask") {
              const [hit, from] = [triple(what.hit), triple(what.from)];
              if (hit && from) propose(hit, from);
            } else if (what.t === "heard") {
              const k = Number(what.k);
              if (plan && k in plan.heard) hear(k);
            } else if (what.t === "sign") post(what);
            else if (what.t === "unsign")
              unpost(Number(what.x), Number(what.z));
            else if (what.t === "drop") drop();
          } catch {
            // Not for us.
          }
        };
        l.quick.onmessage = ({ data }) => id && seenAt(data, id);
        id = await h.join(pipe(l.sure));
        if (l.sure.readyState !== "open") return h.leave(id);
        lines.set(id, l);
        pipe(l.sure).send(JSON.stringify(town()));
        tell.say("A friend is here!");
      },
      () => h.size() < MOST_GUESTS,
      (why) => {
        door = null;
        tell.say(why);
      },
    );
    role = "host";
    return door.room;
  }
  function closeUp() {
    lines.forEach((l) => (l.onclose = undefined));
    door?.close();
    door = null;
    host?.close();
    host = null;
    lines.clear();
    others.clear();
    role = "alone";
  }
  /** Goes to a friend's land. Your own stays as it is, at home. */
  async function goTo(room: string, progress: (part: number) => void) {
    while (saving) await new Promise((done) => setTimeout(done, 100));
    await save();
    const l = await knock(room);
    if (gone) return l.close();
    to = l;
    await new Promise<void>((done, fail) => {
      const v = createVisit(
        e,
        pipe(l.sure),
        () => {
          role = "guest";
          begin();
          gather();
          show();
          tell.kind("foot");
          done();
        },
        progress,
      );
      visit = v;
      l.onclose = () => {
        fail(new Error("Your friend's land is closed."));
        if (role === "guest")
          void goHome("Your friend's land is closed. You are home again.");
      };
      l.quick.onmessage = ({ data }) => seenAt(data);
      l.sure.onmessage = ({ data }) => {
        if (data instanceof ArrayBuffer) return v.receive(data);
        try {
          const what = JSON.parse(data);
          if (what.t === "land") {
            myId = Number(what.you) || 1;
            closed = !!what.closed;
            v.expect(Number(what.bytes));
          } else if (what.t === "call") called(Number(what.id), what.k);
          else if (what.t === "bye") others.delete(Number(what.id));
          else if (what.t === "feast")
            feast(Array.isArray(what.who) ? what.who : []);
          else if (what.t === "town") {
            const was = JSON.stringify(plan?.at);
            ({ signs, book, plan } = trusted(what));
            // It may arrive before the people do.
            if (role === "guest" && JSON.stringify(plan?.at) !== was) gather();
            show();
          } else if (what.t === "fall")
            crash({
              x: Number(what.x) || 0,
              y: Number(what.y) || 0,
              z: Number(what.z) || 0,
              n: Number(what.n) || 0,
            });
        } catch {
          // Not for us.
        }
      };
    });
  }
  async function goHome(why?: string) {
    visit?.close();
    visit = null;
    const l = to;
    to = null;
    if (l) {
      l.onclose = undefined;
      l.close();
    }
    others.clear();
    myId = 0;
    role = "alone";
    if (gone) return;
    await restore();
    tell.kind(me.kind);
    if (why) tell.say(why);
  }

  /** What a host sends is only taken as far as it makes sense. */
  function trusted(v: any) {
    const list = (a: unknown): any[] => (Array.isArray(a) ? a : []);
    const wise = (w: unknown) =>
      list(w).filter((k): k is Plan["wishes"][number] => k in WISHES);
    const p = v.plan;
    const box = list(p?.box).map(Number);
    const meet = triple(p?.at);
    return {
      signs: list(v.signs).slice(0, 60).map(tidy),
      book: list(v.book)
        .slice(0, 50)
        .map((q) => ({
          when: String(q.when).slice(0, 10),
          what: q.what === "house" ? ("house" as const) : ("land" as const),
          wishes: wise(q.wishes),
          from: Number(q.from) || 0,
          to: Number(q.to) || 0,
        })),
      plan:
        p && meet && box.length === 6 && box.every(Number.isFinite)
          ? ({
              ...p,
              box,
              at: meet,
              what: p.what === "house" ? "house" : "land",
              wishes: wise(p.wishes),
              heard: list(p.heard).map(Boolean),
              who: list(p.who).map(Number),
              have: list(p.have).map(Number),
              old: [],
            } as Plan)
          : null,
    };
  }
  const tidy = (s: any): Sign => ({
    x: clamp(Number(s.x) || 0, 1, NX - 1),
    y: clamp(Number(s.y) || 0, 0, NY),
    z: clamp(Number(s.z) || 0, 1, NZ - 1),
    title: String(s.title).slice(0, 60),
    de: String(s.de).slice(0, 600),
    en: "",
    own: true,
  });
  const triple = (v: unknown): Plan["at"] | null =>
    Array.isArray(v) &&
    v.length === 3 &&
    inside(Math.floor(v[0]), Math.floor(v[1]), Math.floor(v[2]))
      ? [Math.floor(v[0]), Math.floor(v[1]), Math.floor(v[2])]
      : null;
  function drop() {
    plan = null;
    gather();
    publish();
  }

  function rest(m: Machine) {
    const y = e.top(m.x, m.z, m.y + 1);
    m.y += clamp(y - m.y, -1.2, 0.6);
  }
  function crash(f: { x: number; y: number; z: number; n: number }) {
    if (f.n < 12) return;
    const most = clamp(Math.cbrt(f.n) * 1.5, 4, 26);
    dust.push({
      ...f,
      y: f.y * 0.4 + e.top(f.x, f.z, f.y) * 0.6,
      r: most / 3,
      thick: 0,
      born: clock,
      most,
    });
    dust = dust.slice(-4);
    const far = Math.hypot(f.x - me.x, f.z - me.z);
    shake = Math.max(shake, clamp((f.n / 900) * (1 - far / 160), 0, 1.4));
    const witness = people
      .filter((p) => Math.hypot(p.m.x - f.x, p.m.z - f.z) < 45)
      .sort(
        (a, b) =>
          Math.hypot(a.m.x - me.x, a.m.z - me.z) -
          Math.hypot(b.m.x - me.x, b.m.z - me.z),
      )[0];
    if (witness && f.n > 60)
      say(witness, FELL[witness.line++ % FELL.length], clock, 5);
  }

  /** How far you can see from here to there, before something is in the way. */
  function free(from: number[], to: number[], step = 0.25) {
    const d = Math.hypot(...from.map((v, i) => to[i] - v));
    for (let t = step; t < d; t += step) {
      const c = from.map((v, i) => v + ((to[i] - v) * t) / d);
      if (e.solid(c[0], c[1], c[2])) return Math.max(0.4, t - step * 1.5);
    }
    return d;
  }

  function eyes(dt: number): View & { under: boolean; close: boolean } {
    const { far } = MACHINES.find((k) => k.id === me.kind)!;
    const thin = slim(me.kind);
    const foot = me.kind === "foot";
    // It swings back behind you, once you drive and stop looking around.
    if (
      !foot &&
      clock - look.at > (thin ? 0.7 : 1.2) &&
      Math.abs(me.speed) > 3
    ) {
      // A little from the side, where the arm and the blade can be seen.
      look.yaw +=
        wrap(me.yaw - (SIDE[me.kind] ?? 0) - look.yaw) *
        (1 - Math.exp(-dt / (thin ? 0.22 : 0.45)));
      if (thin) look.tilt += (0.24 - look.tilt) * (1 - Math.exp(-dt / 0.6));
    }
    const below = me.kind === "lifter" ? e.top(me.x, me.z) : me.y;
    // On foot you look over your own shoulder, so the middle stays free.
    const aside = foot ? 0.75 : 0;
    const middle = {
      x: me.x - Math.cos(look.yaw) * aside,
      // The lifter shares the picture with the place it hangs over.
      y:
        me.kind === "lifter"
          ? below + (me.y - below) * 0.42
          : me.y + (foot ? 1.05 : thin ? 1.1 : me.kind === "borer" ? BORE : 7),
      z: me.z + Math.sin(look.yaw) * aside,
    };
    const near = 1 - Math.exp(-dt / (thin ? 0.035 : 0.06));
    seen.x += (middle.x - seen.x) * near;
    seen.y += (middle.y - seen.y) * near;
    seen.z += (middle.z - seen.z) * near;
    // Upright screens need to stand further back.
    const wide = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    let d =
      (far + (thin ? 0 : (me.y - below) * 0.9)) *
      look.zoom *
      (wide < 1 && !foot ? 1.3 : 1);
    const under = !thin && e.top(me.x, me.z) > me.y + 13;
    small = under;
    let { tilt } = look;
    const place = (t: number) => [
      seen.x - Math.sin(look.yaw) * Math.cos(t) * d,
      seen.y + Math.sin(t) * d,
      seen.z - Math.cos(look.yaw) * Math.cos(t) * d,
    ];
    let eye = place(tilt);
    if (thin) {
      const from = [seen.x, seen.y, seen.z];
      d = free(from, eye);
      eye = place(tilt);
    } else if (!under)
      for (
        let i = 0;
        i < 22 &&
        ((eye[1] < e.top(eye[0], eye[2]) + 3 && e.top(eye[0], eye[2]) < 96) ||
          free([seen.x, seen.y - 2, seen.z], eye, 1) < d * 0.9);
        i++
      )
        eye = place((tilt = Math.min(1.45, tilt + 0.06)));
    const ahead = [seen.x - eye[0], seen.y - eye[1], seen.z - eye[2]].map(
      (v) => v / d,
    );
    if (shake > 0.01) {
      shake *= Math.exp(-dt / 0.28);
      eye[1] += Math.sin(clock * 71) * shake * 0.5;
      eye[0] += Math.sin(clock * 57) * shake * 0.3;
    }
    const flat = Math.hypot(ahead[0], ahead[2]) || 1;
    // Right of the view, in a world where x runs left when you look along z.
    const right = [-ahead[2] / flat, 0, ahead[0] / flat];
    const up = [
      right[1] * ahead[2] - right[2] * ahead[1],
      right[2] * ahead[0] - right[0] * ahead[2],
      right[0] * ahead[1] - right[1] * ahead[0],
    ];
    return {
      eye: eye as View["eye"],
      right: right as View["right"],
      up: up as View["up"],
      ahead: ahead as View["ahead"],
      cut: under ? d - 2 : 0,
      time: clock,
      lamp: [me.x, me.y + (thin ? 1.4 : 4), me.z],
      dust,
      close: d < 1.3,
      under,
    };
  }

  function sketch(v: View) {
    const w = over.clientWidth;
    const h = over.clientHeight;
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (
      over.width !== Math.round(w * dpr) ||
      over.height !== Math.round(h * dpr)
    ) {
      over.width = Math.round(w * dpr);
      over.height = Math.round(h * dpr);
    }
    pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    pen.clearRect(0, 0, w, h);
    const flat = (x: number, y: number, z: number) => {
      const d = [x - v.eye[0], y - v.eye[1], z - v.eye[2]];
      const on = (a: number[]) => d[0] * a[0] + d[1] * a[1] + d[2] * a[2];
      const far = on(v.ahead);
      if (far < 2) return null;
      const s = (LENS * h) / 2 / far;
      return { x: w / 2 + on(v.right) * s, y: h / 2 - on(v.up) * s, s };
    };
    const line = (points: Array<[number, number, number]>, close = false) => {
      pen.beginPath();
      let on = false;
      points.forEach((p) => {
        const q = flat(...p);
        if (!q) return void (on = false);
        if (on) pen.lineTo(q.x, q.y);
        else pen.moveTo(q.x, q.y);
        on = true;
      });
      if (close) pen.closePath();
      pen.stroke();
    };

    if (me.kind === "foot") {
      if (aim) {
        // The cell you look at, and a light touch where the next one goes.
        const [x, y, z] = aim.hit;
        const k = 1.004;
        const at = (i: number, j: number, q: number) =>
          [x + i * k, y + j * k, z + q * k] as [number, number, number];
        pen.strokeStyle = "rgba(255,255,255,.75)";
        pen.lineWidth = 1.2;
        for (const j of [0, 1])
          line([at(0, j, 0), at(1, j, 0), at(1, j, 1), at(0, j, 1)], true);
        for (const [i, q] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ])
          line([at(i, 0, q), at(i, 1, q)]);
      }
      pen.fillStyle = "#fff";
      pen.beginPath();
      pen.arc(w / 2, h / 2, 2.2, 0, 7);
      pen.fill();
    }
    others.forEach((o) => {
      // Behind a hill you still see where your friends are.
      const high = o.m.kind === "wheel" ? 20 : slim(o.m.kind) ? 1.5 : 9;
      const q = flat(o.m.x, o.m.y + high, o.m.z);
      if (!q) return;
      const [r, g, b] = COATS[o.id % COATS.length].map((v) =>
        Math.round(255 * Math.sqrt(v)),
      );
      pen.fillStyle = `rgb(${r},${g},${b})`;
      pen.beginPath();
      pen.moveTo(q.x - 7, q.y - 14);
      pen.lineTo(q.x + 7, q.y - 14);
      pen.lineTo(q.x, q.y - 4);
      pen.fill();
      if (o.until > clock) {
        pen.font = "40px serif";
        pen.textAlign = "center";
        pen.fillText(o.call, q.x, q.y - 26 - Math.sin(clock * 7) * 4);
      }
    });
    if (plan) {
      const [x0, y0, z0, x1, y1, z1] = plan.box;
      const c = (i: number, j: number, k: number): [number, number, number] => [
        i ? x1 + 1.1 : x0 - 0.1,
        j ? y1 + 1.1 : y0,
        k ? z1 + 1.1 : z0 - 0.1,
      ];
      pen.strokeStyle = "rgba(255,255,255,.85)";
      pen.lineWidth = 1.5;
      pen.setLineDash([7, 6]);
      for (const j of [0, 1])
        line([c(0, j, 0), c(1, j, 0), c(1, j, 1), c(0, j, 1)], true);
      for (const [i, k] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ])
        line([c(i, 0, k), c(i, 1, k)]);
      pen.setLineDash([]);
      plan.who.forEach((i, k) => {
        const p = people[i];
        if (!p || (p.shout && p.until > clock)) return;
        const q = flat(p.m.x, p.m.y + 1.5, p.m.z);
        if (!q) return;
        const done = happy(plan!, k);
        pen.fillStyle = done ? "#3fae6a" : "rgba(255,252,246,.96)";
        pen.beginPath();
        pen.arc(q.x, q.y - 16, 15, 0, 7);
        pen.fill();
        pen.fillStyle = done ? "#fff" : "#1d1a18";
        pen.textAlign = "center";
        pen.textBaseline = "middle";
        pen.font = "600 17px sans-serif";
        pen.fillText(
          done ? "✓" : plan!.heard[k] ? WISHES[plan!.wishes[k]].icon : "?",
          q.x,
          q.y - 15,
        );
      });
    }
    for (const p of people) {
      if (!p.shout || p.until < clock) continue;
      const q = flat(p.m.x, p.m.y + 1.25, p.m.z);
      if (!q || Math.hypot(p.m.x - me.x, p.m.z - me.z) > 60) continue;
      bubble(
        p,
        clamp(q.x, 130, Math.max(130, w - 130)),
        clamp(q.y, w < 700 ? 300 : 230, h - 130),
      );
    }
    if (me.kind === "borer" && !closed) {
      // The circle to dig, seen through the ground.
      for (let i = 0; i < RING.parts; i++) {
        const p = ringAt(i);
        const q = flat(p.x, p.y, p.z);
        if (!q) continue;
        const done = !e.solid(p.x, p.y, p.z);
        pen.fillStyle = done ? "#7dffb0" : "#ffb25e";
        pen.globalAlpha = done ? 0.95 : 0.8;
        pen.beginPath();
        pen.arc(q.x, q.y, clamp(q.s * 0.7, 1.4, 7), 0, 7);
        pen.fill();
      }
      pen.globalAlpha = 1;
    }
    if (closed) run2(flat, line);
    if (me.kind === "lifter") {
      const s = spot(me, e, piece);
      const top = s.y + piece.h;
      const ok = piece.cost <= e.load;
      pen.strokeStyle = ok ? "#ffffff" : "#ff8a70";
      pen.lineWidth = 1.5;
      const a = [s.x, s.z];
      const b = [s.x + piece.w, s.z + piece.d];
      for (const y of [s.y, top])
        line(
          [
            [a[0], y, a[1]],
            [b[0], y, a[1]],
            [b[0], y, b[1]],
            [a[0], y, b[1]],
          ],
          true,
        );
      for (const [x, z] of [
        [a[0], a[1]],
        [b[0], a[1]],
        [b[0], b[1]],
        [a[0], b[1]],
      ])
        line([
          [x, s.y, z],
          [x, top, z],
        ]);
      pen.setLineDash([5, 5]);
      line([
        [me.x, me.y - 1, me.z],
        [me.x, top, me.z],
      ]);
      pen.setLineDash([]);
    }
  }

  function bubble(p: Person, x: number, y: number) {
    const [german, english] = p.shout!;
    const face = getComputedStyle(over).fontFamily;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.font = `600 16px ${face}`;
    const a = pen.measureText(german).width;
    pen.font = `13px ${face}`;
    const b = pen.measureText(english).width;
    const c = Math.max(a, b) + 28;
    pen.fillStyle = "rgba(255,252,246,.96)";
    pen.beginPath();
    pen.roundRect(x - c / 2, y - 62, c, 52, 14);
    pen.moveTo(x - 7, y - 11);
    pen.lineTo(x, y - 1);
    pen.lineTo(x + 7, y - 11);
    pen.fill();
    pen.fillStyle = "#1d1a18";
    pen.font = `600 16px ${face}`;
    pen.fillText(german, x, y - 45);
    pen.fillStyle = "#6a625b";
    pen.font = `13px ${face}`;
    pen.fillText(english, x, y - 25);
  }

  /** Everyone and everything near enough to be seen, you first. */
  function crowd(v: View & { close: boolean }) {
    const list: Box[][] = [];
    if (!(v.close && me.kind === "foot"))
      list.push(
        boxes(me, me === walker ? COATS[myId % COATS.length] : paint(me)),
      );
    others.forEach((o) => list.push(boxes(o.m, COATS[o.id % COATS.length])));
    const away = (m: Machine) =>
      Math.hypot(m.x - v.eye[0], m.y - v.eye[1], m.z - v.eye[2]);
    const all: Array<[number, () => Box[]]> = [];
    if (me.kind === "drone") all.push([away(walker), () => boxes(walker, YOU)]);
    fleet.forEach((m) => {
      const far = away(m);
      if (m !== me && far < (slim(m.kind) ? 150 : 420))
        all.push([far, () => boxes(m, paint(m))]);
    });
    [...SIGNS, ...signs].forEach((s) => {
      const far = Math.hypot(s.x - v.eye[0], s.y - v.eye[1], s.z - v.eye[2]);
      // Signs matter more than people who are just as far.
      if (far < 55) all.push([far * 0.6, () => lectern(s)]);
    });
    people.forEach((p) => {
      const far = away(p.m);
      if (far < 90) all.push([far, () => boxes(p.m, p.coat)]);
    });
    all.sort((a, b) => a[0] - b[0]);
    // Small screens keep fewer people in the picture.
    all
      .slice(0, (touch ? 11 : CROWD - 1) - others.size)
      .forEach(([, make]) => list.push(make()));
    return list;
  }
  function lectern(s: Sign): Box[] {
    const y = e.top(s.x, s.z, s.y + 2);
    const [r, g, b] = s.own ? [0.95, 0.62, 0.2] : [0.93, 0.9, 0.84];
    return [
      [s.x, y + 0.3, s.z, 0.05, 0.3, 0.05, 0, 0, 0.1, 0.1, 0.12, 0],
      [s.x, y + 0.64, s.z, 0.34, 0.03, 0.26, 0, 0, r, g, b, 0.35],
    ];
  }
  const paint = (m: Machine) => COLOURS[fleet.indexOf(m) % COLOURS.length];

  /** Protons, both ways round, and what happens when they meet. */
  function run2(
    flat: (
      x: number,
      y: number,
      z: number,
    ) => { x: number; y: number; s: number } | null,
    line: (p: Array<[number, number, number]>) => void,
  ) {
    const t = beam % 14;
    const angle = 0.5 * t * t;
    pen.globalCompositeOperation = "lighter";
    const on = (a: number, y = 0, r = 0): [number, number, number] => [
      RING.x + Math.cos(a) * (RING.r + r),
      RING.y + y,
      RING.z + Math.sin(a) * (RING.r + r),
    ];
    if (t < 11)
      for (const [way, hue] of [
        [1, "255,150,80"],
        [-1, "90,190,255"],
      ] as const)
        for (let i = 0; i < 26; i++) {
          const q = flat(...on(way * (angle - i * 0.012 * (1 + t))));
          if (!q) continue;
          pen.fillStyle = `rgba(${hue},${0.75 * (1 - i / 26)})`;
          pen.beginPath();
          pen.arc(q.x, q.y, clamp(q.s * (2.4 - i * 0.06), 1.5, 26), 0, 7);
          pen.fill();
        }
    else {
      // Curved tracks out of one point, like a picture from a detector.
      const age = t - 11;
      const [cx, cy, cz] = on(0);
      pen.lineWidth = 1.6;
      for (let i = 0; i < 46; i++) {
        const a = i * 2.39996;
        const y = 1 - (i / 45) * 1.6;
        const r = Math.sqrt(Math.max(0, 1 - y * y));
        const bend = ((i * 37) % 11) / 5 - 1;
        const points: Array<[number, number, number]> = [];
        const long = Math.min(1, age * 1.6) * (30 + ((i * 53) % 40));
        for (let k = 0; k <= 14; k++) {
          const far = (k / 14) * long;
          const b = a + bend * far * 0.03;
          points.push([
            cx + Math.cos(b) * r * far,
            cy + y * far,
            cz + Math.sin(b) * r * far,
          ]);
        }
        pen.strokeStyle = `hsla(${(i * 47) % 360},95%,68%,${clamp(3 - age, 0, 1) * 0.85})`;
        line(points);
      }
    }
    pen.globalCompositeOperation = "source-over";
  }

  function fit() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const most = w * h * Math.min(1.5, devicePixelRatio || 1) ** 2;
    if (!area) area = touch ? 190_000 : 420_000;
    area = clamp(area, 45_000, most);
    const s = Math.sqrt(area / (w * h));
    const nw = Math.max(1, Math.round(w * s));
    const nh = Math.max(1, Math.round(h * s));
    if (nw !== canvas.width || nh !== canvas.height) {
      canvas.width = nw;
      canvas.height = nh;
    }
  }

  function beat(now: number) {
    frame = requestAnimationFrame(beat);
    try {
      if (!light.ready()) return void (last = now);
    } catch (error) {
      cancelAnimationFrame(frame);
      return tell.broken(error instanceof Error ? error.message : "");
    }
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    owed = Math.min(owed + dt, STEP * 4);
    for (; owed >= STEP; owed -= STEP) moment();
    // The screen says how many pixels it can take.
    slow += (dt - slow) * 0.08;
    if (++count % 20 === 0 && !fixed) {
      if (slow > 0.022) {
        area *= 0.8;
        growAt = clock + 6;
      } else if (slow < 0.0178 && clock > growAt) area *= 1.12;
      fit();
    }
    if (closed) beam += dt;
    dust = dust.filter((d) => clock - d.born < 9);
    dust.forEach((d) => {
      const age = clock - d.born;
      d.r = d.most * (0.35 + 0.65 * (1 - Math.exp(-age / 0.8)));
      d.thick = 4 * Math.min(1, age * 5) * Math.exp(-age / 2.3);
    });
    const v = eyes(dt);
    target(v);
    light.draw(v, crowd(v));
    sketch(v);
    if (count % 12 === 0) survey();
    if (clock - savedAt > 8) void save();
  }

  function survey() {
    parts = 0;
    for (let i = 0; i < RING.parts; i++) {
      const p = ringAt(i);
      if (!e.solid(p.x, p.y, p.z)) parts++;
    }
    if (parts === RING.parts && !closed) {
      closed = true;
      beam = 0;
      saved = -1;
      tell.say("The ring is closed. Protons are on their way.");
    }
    near = me.kind === "foot" && !ride ? (nearby()?.label ?? "") : "";
    if (
      reading &&
      Math.hypot(reading.x - me.x, reading.y - me.y, reading.z - me.z) > 6
    )
      read(null);
    tell.facts({
      load: e.load,
      parts,
      closed,
      under: small,
      near,
      others: others.size,
      role,
    });
  }

  async function save() {
    savedAt = clock;
    // Somebody else's land is not yours to keep.
    if (saving || gone || !me || role === "guest") return;
    saving = true;
    const mark = e.changes;
    const here = place(me);
    const rest = [walker, ...fleet].filter((m) => m !== me).map(place);
    const spotted = JSON.stringify(here);
    try {
      if (spotted !== stayed) await stay(here, rest);
      stayed = spotted;
      if (saved !== mark) await keep(e, here, rest, closed);
      saved = mark;
    } catch {
      tell.say("This browser won't let me save your land.");
      savedAt = Infinity;
    }
    saving = false;
  }

  const place = ({ kind, x, y, z, yaw }: Machine): Place => ({
    kind,
    x,
    y,
    z,
    yaw,
  });

  /** Everything where it stands on the first day. */
  function begin() {
    const at = (kind: Kind, x: number, z: number, yaw: number) => {
      const m = start(kind, x, z, e);
      m.yaw = yaw;
      return m;
    };
    fleet = [
      at("car", 318, 183.5, Math.PI / 2),
      at("drone", 313, 178, 1.6),
      at("wheel", 282, 206, 2.2),
      at("dozer", 300, 220, 1.2),
      at("borer", 270, 186, -1.8),
      at("lifter", 322, 168, 1.4),
      // Parked in the streets, and yours to take.
      at("car", 398, 150, 0),
      at("car", 440, 184.6, Math.PI / 2),
      at("car", 472, 176, Math.PI),
      at("car", 455, 143, -Math.PI / 2),
    ];
    people = settle(e);
    walker = at("foot", 304, 189, 1.5);
    walker.y = e.top(walker.x, walker.z);
    me = walker;
    look.yaw = 1.5;
    look.tilt = 0.12;
    look.zoom = 1;
    seen = { x: me.x, y: me.y + 1, z: me.z };
    aim = null;
    dust = [];
    ride = null;
    if (reading) read(null);
    if (role !== "guest") hill.again();
  }

  const hide = () => {
    held.clear();
    stick.x = stick.y = 0;
    if (document.hidden) void save();
  };
  document.addEventListener("visibilitychange", hide);
  window.addEventListener("blur", hide);
  const eye = new ResizeObserver(fit);

  /** Your own land, as you left it. */
  async function restore() {
    e.cells.fill(0);
    e.load = 0;
    closed = false;
    let kept: Awaited<ReturnType<typeof load>> = null;
    try {
      kept = await load(e);
    } catch {
      // Private browsing, or a damaged save: a new land.
    }
    if (gone) return;
    if (!kept) shape(e);
    begin();
    const agreed = await loadTown().catch(() => undefined);
    if (gone) return;
    signs = agreed?.signs ?? [];
    book = agreed?.book ?? [];
    plan = agreed?.plan ?? null;
    gather();
    show();
    if (kept) {
      closed = kept.closed;
      const left = [...fleet];
      for (const p of [kept.me, ...kept.rest]) {
        const m =
          p.kind === "foot"
            ? walker
            : left.splice(
                left.findIndex((f) => f.kind === p.kind),
                1,
              )[0];
        if (!m) continue;
        Object.assign(m, p);
        if (p === kept.me) me = m;
      }
      look.yaw = me.yaw;
      if (!slim(me.kind)) look.tilt = 0.42;
      seen = { x: me.x, y: me.y + 1, z: me.z };
    }
    saved = e.changes;
    stayed = "";
  }

  // A friend is on your land while you look at another tab: it goes on, slowly.
  const idle = setInterval(() => {
    if (document.hidden && role === "host" && lines.size)
      for (let i = 0; i < 30; i++) moment();
  }, 1000);

  return {
    async open() {
      await restore();
      if (gone) return null;
      eye.observe(canvas);
      fit();
      last = performance.now();
      frame = requestAnimationFrame(beat);
      return me.kind;
    },
    hold(what: string, on: boolean) {
      if (on) held.add(what);
      else held.delete(what);
      if (on && what === "dump" && me?.kind === "lifter") {
        const s = spot(me, e, piece);
        if (piece.cost > e.load)
          tell.say(`That needs ${cubic(piece.cost)}. Dig some first.`);
        else if (!e.build(piece, s.x, s.y, s.z))
          tell.say("It doesn't fit here.");
        else lastBuilt = clock;
      }
    },
    stick(x: number, y: number) {
      stick.x = x;
      stick.y = y;
    },
    look(dx: number, dy: number) {
      look.yaw -= dx * 0.006;
      look.tilt = clamp(
        look.tilt + dy * 0.005,
        slim(me.kind) ? -1.2 : -0.15,
        1.45,
      );
      look.at = clock;
    },
    zoom(by: number) {
      look.zoom = clamp(look.zoom * by, slim(me.kind) ? 0.1 : 0.4, 4.5);
    },
    /** Calls a machine to where you are, or gets out of the one you are in. */
    use(kind: Kind) {
      if (me.kind === kind) return;
      if (kind === "foot") return sit(walker);
      const { x, y, z, yaw } = me;
      const under = over2(me);
      const next = fleet.find((m) => m.kind === kind)!;
      if (kind === "drone" && me !== walker) out();
      const by = kind === "drone" && me !== walker ? walker : { x, y, z };
      Object.assign(next, {
        x: by.x,
        z: by.z,
        yaw,
        speed: 0,
        turn: 0,
        fall: 0,
      });
      next.y = under && kind !== "lifter" ? y : e.top(by.x, by.z);
      if (kind === "drone") next.y = by.y + 1.6;
      if (kind === "lifter") next.y = e.top(x, z) + 24;
      if (me.kind === "foot") next.yaw = look.yaw;
      sit(next);
    },
    /** In, out, or a word with whoever stands there. */
    act() {
      if (me !== walker) return sit(walker);
      if (reading) return read(null);
      if (!ride) nearby()?.go();
    },
    close: () => read(null),
    /** Asks those who live here about what you are looking at. */
    ask() {
      const from: Plan["at"] = [
        Math.floor(walker.x),
        Math.floor(walker.y),
        Math.floor(walker.z),
      ];
      const hit =
        me.kind === "foot" && aim
          ? aim.hit
          : [
              Math.floor(me.x + Math.sin(look.yaw) * 10),
              Math.floor(me.y),
              Math.floor(me.z + Math.cos(look.yaw) * 10),
            ];
      if (role === "guest") send({ t: "ask", hit, from });
      else propose(hit, from);
    },
    drop() {
      if (role === "guest") send({ t: "drop" });
      else drop();
    },
    /** Puts up a sign right in front of you. */
    write(title: string, de: string) {
      const x = walker.x + Math.sin(look.yaw) * 1.6;
      const z = walker.z + Math.cos(look.yaw) * 1.6;
      const s = { x, y: e.top(x, z, walker.y + 2), z, title, de };
      if (role === "guest") send({ t: "sign", ...s });
      else post(s);
    },
    erase(s: Sign) {
      if (role === "guest") send({ t: "unsign", x: s.x, z: s.z });
      else unpost(s.x, s.z);
      read(null);
    },
    /** By U-Bahn. Whatever you were driving stays where it is. */
    travel(id: string) {
      const stop = STOPS.find((s) => s.id === id);
      if (!stop) return false;
      if (me !== walker) sit(walker);
      ride = null;
      Object.assign(walker, {
        x: stop.x + 0.5,
        z: stop.z + 0.5,
        y: e.top(stop.x, stop.z),
        yaw: stop.yaw,
        speed: 0,
        fall: 0,
      });
      look.yaw = stop.yaw;
      look.tilt = 0.12;
      seen = { x: me.x, y: me.y + 1, z: me.z };
      return true;
    },
    /** Draws the land, and says where you and your friends are. */
    map(to: HTMLCanvasElement) {
      drawMap(e, to);
      return [
        { x: me.x, z: me.z, yaw: look.yaw, you: true },
        ...Array.from(others.values()).map(({ m }) => ({
          x: m.x,
          z: m.z,
          yaw: m.yaw,
          you: false,
        })),
      ];
    },
    block(m: number) {
      block = m;
    },
    mode: () => me?.kind,
    piece(p: Piece) {
      piece = p;
    },
    turn() {
      piece = turned(piece);
    },
    copy() {
      const [x, y, z] =
        me.kind === "foot" && aim
          ? aim.hit
          : [me.x, e.top(me.x, me.z, slim(me.kind) ? me.y : NY) - 4, me.z];
      copied = e.copy(Math.round(x), Math.round(y), Math.round(z), 18);
      if (copied) piece = copied;
      return copied;
    },
    /** Lets friends onto your land. */
    invite: openUp,
    closeUp,
    visit: goTo,
    goHome,
    call(k: number) {
      if (host) host.tell({ t: "call", id: 0, k });
      else if (to) pipe(to.sure).send(JSON.stringify({ t: "call", k }));
      tell.say(CALLS[k]);
    },
    async again() {
      if (role !== "alone") return;
      e.cells.fill(0);
      e.load = 0;
      shape(e);
      closed = false;
      signs = [];
      book = [];
      plan = null;
      begin();
      gather();
      show();
      tell.kind("foot");
      await forget().catch(() => {});
    },
    /** For pictures: this many, however long it takes. */
    pixels(n: number) {
      fixed = true;
      area = n;
      fit();
    },
    /** For tests. */
    peek: () => ({
      role,
      others,
      me,
      e,
      area,
      slow,
      look,
      closed,
      people,
      fleet,
      walker,
      dust,
      hill,
      plan,
      signs,
      book,
    }),
    free() {
      if (role === "host") closeUp();
      void save();
      gone = true;
      clearInterval(idle);
      visit?.close();
      to?.close();
      cancelAnimationFrame(frame);
      eye.disconnect();
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("blur", hide);
      light.free();
      light = null as unknown as Light;
    },
  };
}
export type Site = ReturnType<typeof createSite>;
