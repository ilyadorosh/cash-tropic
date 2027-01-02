import { createFlight, MIDDLE } from "./flight";
import {
  arrow,
  bigWheel,
  circle,
  frontDoor,
  type Gate,
  gatesOf,
  HOME,
  IN,
  type Ink,
  OUT,
} from "./gates";
import { PIECES } from "./pieces";
import { createGrowth, type Places, QUARTER, type Wish } from "./quarter";
import { BED } from "./campus";
import { bell } from "../engine/bell";
import { buzz } from "../engine/fingers";
import { speak } from "./voices";
import { createBuild, type Grip } from "./build";
import * as map from "./city";
import { iconOf, type Place as Building } from "./houses";
import { CARS } from "./works";
import { createGlobe, type Here } from "./globe";
import { createCourse } from "./course";
import { createRegion, type Sight } from "./region";
import { along, createNet, within as inCity } from "./streets";
import { createTraffic, type Driver, sails, villages } from "./traffic";
import { createHill } from "./hill";
import {
  forget,
  keep,
  keepDone,
  keepTown,
  load,
  loadDone,
  loadTown,
  stay,
} from "./keep";
import type { Place } from "../engine/keep";
import { RING, ringAt } from "./land";
import { LANDS, type Tag, type Trip, TRIPS, type Way } from "./lands";
import { type Mishap, paid, shift, THERE, TOW } from "./jobs";
import type { Level } from "./levels";
import * as purse from "./purse";
import { createLife, type Life } from "./life";
import { createRoute } from "../engine/trail";
import { carry, type Stand, under } from "../engine/rails";
import { NOON, WISH } from "./sights";
import { DISTRICTS, FLAT, type Home, HOMES, LAKES } from "./world";
import {
  createLight,
  CROWD,
  LENS,
  type Light,
  type View,
  view,
} from "../engine/light";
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
  soaked,
  start,
  wrap,
} from "../engine/machines";
import {
  AIR,
  CONCRETE,
  CUBIC,
  Earth,
  isGround,
  GLASS,
  HOLD,
  inside,
  LAMP,
  LEAF,
  NX,
  NY,
  NZ,
  type Piece,
  BRICK,
  RAIL,
  ROAD,
  ROOF,
  STONE,
  TIMBER,
  turned,
  WATER,
} from "../engine/matter";
import { invite, knock, type Line, MOST_GUESTS, pipe } from "../engine/link";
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
import { createChart } from "../engine/map";
import type { Sign } from "./signs";
import {
  bump,
  FELL,
  type Line as LineOf,
  locals,
  next,
  type Person,
  say,
  settle,
  stroll,
} from "./people";
import {
  greetingFor,
  loadNpcMemory,
  recordMeeting,
  stageBadge,
} from "../game/NpcMemory";
import type { NPCDialogue } from "../game/types";
import {
  createHost,
  createVisit,
  type Host,
  type Visit,
} from "../engine/together";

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
  { id: "rover", name: "Rover", icon: "🤖", far: 46 },
];
/** What there is to drive on this trip. The rover never leaves its room. */
export const machinesOf = (id: Trip["id"]) => {
  const { fleet } = LANDS[TRIPS.find((t) => t.id === id)!.land];
  return MACHINES.filter(
    (m) => m.id === "foot" || fleet.some(([kind]) => kind === m.id),
  );
};
/** What you can lay by hand, one cell at a time. */
export const HAND = [
  { name: "Stone", m: STONE },
  { name: "Timber", m: TIMBER },
  { name: "Glass", m: GLASS },
  { name: "Roof", m: ROOF },
  { name: "Brick", m: BRICK },
  { name: "Rail", m: RAIL },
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
/** Zoomed in this far you are inside. */
const SEATED = 0.2;
/**
 * Where your eyes are in each of them: how high, how far in front, how you hold
 * your head, and how close the camera comes before it slides in there. And how
 * thick it is, and how much room around it you want to see through a wall.
 */
const SEAT: Record<
  Kind,
  {
    up: number;
    ahead: number;
    nod: number;
    size: number;
    thick: number;
    around: number;
  }
> = {
  foot: { up: 0.93, ahead: 0.04, nod: 0.05, size: 1.4, thick: 0.4, around: 3 },
  car: { up: 0.84, ahead: 0.5, nod: 0.08, size: 2.6, thick: 1.3, around: 5 },
  drone: { up: 0.14, ahead: 0.36, nod: 0.25, size: 1.2, thick: 0.5, around: 3 },
  wheel: { up: 9, ahead: 1.4, nod: 0.12, size: 14, thick: 6, around: 22 },
  dozer: { up: 4.9, ahead: 0.8, nod: 0.22, size: 8, thick: 4, around: 13 },
  borer: { up: BORE, ahead: 5.4, nod: 0, size: 9, thick: 4, around: 13 },
  lifter: { up: 0.7, ahead: 5.4, nod: 0.45, size: 9, thick: 4, around: 14 },
  rover: { up: 9, ahead: 5, nod: 0.22, size: 13, thick: 9, around: 20 },
};
/** Steps that these simply drive over. For the camera they are ground, too. */
const LOW: Partial<Record<Kind, number>> = { wheel: 4, dozer: 3, rover: 3 };
/** What has a wheel to turn. On foot and in the drone you look instead. */
export const steered = (k: Kind) => k !== "foot" && k !== "drone";
const STEP = 1 / 60;
/** Where two browsers leave their greetings. */
const MEET = "/api/earth/meet";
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
/** The arrows, as they are drawn flat: on the small map and at the edges. */
const PAINT: Record<Ink, string> = {
  gate: "#ffc21a",
  todo: "#ff3f80",
  place: "#a98bff",
};
/** What you can call to each other. Only these, so nothing bad gets through. */
export const CALLS = ["👋", "❤️", "😄", "👀"];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const cubic = (n: number) => `${(n * CUBIC).toLocaleString("en")} m³`;
/** You look out of its own eyes: no steep view from above, no cutaway. */
const slim = (k: Kind) => k === "foot" || k === "car" || k === "drone";

export interface Facts {
  load: number;
  /** How much of what was built here you have knocked down. */
  razed: number;
  parts: number;
  closed: boolean;
  under: boolean;
  /** What you could do right here: talk, read, get in, slide. */
  near: string;
  /** Digging together: how many others are here, and whose land it is. */
  others: number;
  role: "alone" | "host" | "guest";
  /** Seconds left at work, or -1. And what is still in one piece. */
  left: number;
  cargo: number;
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
/** What there is to do now, and what is done already. */
export interface Goal {
  level: Level | null;
  done: string[];
  /** How far you are, if there are several steps. */
  step: number;
  trip: Trip["id"];
  night: boolean;
  /** You are at work, and the clock is running. */
  busy: boolean;
  purse: purse.Purse;
  /** Where you said on the map that you want to go. It comes first. */
  want: Want | null;
}
/** A place you want to go to, by yourself. */
export interface Want {
  id: string;
  icon: string;
  name: string;
  x: number;
  z: number;
}
/** How a job ended. */
export interface Payday {
  level: Level;
  /** Nothing, if it went well. */
  why?: Mishap;
  pay: number;
  tip: number;
  /** What is in your purse now. */
  money: number;
}
/** Somebody you talk to, and what they just said. */
export interface Chat {
  who: number;
  name: string;
  line: LineOf;
  /** What they were given to say in the editor, with answers to choose. */
  id?: string;
  tree?: NPCDialogue[];
}
/** A sign, and the pages if it is the town's book. */
export type Reading = Sign & { pages?: Page[] };
/** What was left behind: where everybody stands, and whether the ring is done. */
type Left = Omit<Here, "load">;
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
    goal(g: Goal): void;
    /** You finished a level. */
    won(l: Level): void;
    /** A job is over, one way or the other. */
    payday(p: Payday): void;
    chat(c: Chat | null): void;
    /** What you hold while you build. */
    build(g: Grip): void;
    /** Whether your city is in the database, or only on this device. */
    kept(where: "" | "there" | "here"): void;
    /** You came to a place with a name. */
    /** Where you are now, and in which street. */
    place(name: string, street?: string): void;
    /** You knocked at a door of this land. */
    door(id: string): void;
    /** You walked in under a yellow arrow. */
    enter(id: Gate["id"]): void;
    broken(why: string): void;
  },
) {
  const e = new Earth();
  let light: Light = createLight(canvas, e);
  const pen = over.getContext("2d")!;
  const held = new Set<string>();
  const stick = { x: 0, y: 0 };
  const look = { yaw: 0, tilt: 0.42, zoom: 1, at: -9, above: false };
  /** In the driver's seat, or in your own head. */
  const within = () => look.zoom <= SEATED && !look.above;
  const lowest = () => (slim(me.kind) || within() ? -1.2 : -0.15);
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
  let ride: { r: Way; t: number } | null = null;
  /** Where you are, and whatever moves there by itself. */
  let trip: Trip = TRIPS[0];
  let land = LANDS[trip.land];
  let life: Life;
  /** While another land takes its place, nothing moves and nothing is kept. */
  let between = false;
  let night = 0;
  let dark = false;
  /** Day or night, if you chose it yourself. It stays until you travel. */
  let chosen: boolean | null = null;
  /** On top of which wagon you stand, and where on it. */
  let aboard: Stand | null = null;
  /** How far you got with something that has several steps. */
  let step = 0;
  let lapAt = 0;
  /** One thing to do at a time, and what is done already. */
  let level: Level | null = null;
  /** Where you want to go, and the doors you can go in. */
  let want: Want | null = null;
  let gates: Gate[] = [];
  /** The one you came out of. It lets you go before it takes you again. */
  let porch: Gate | null = null;
  /** You hold the wheel of the quarter by the station, and see it from above. */
  let perch: {
    step(dt: number): void;
    /** From how high it looks best. null: you look around yourself. */
    tilt: number | null;
    grow: ReturnType<typeof createGrowth>;
  } | null = null;
  /** How far that wheel is turned. */
  let wheelAt = 0;
  let done = new Set<string>();
  /** The job you are at. The clock starts with your first step. */
  let job: {
    left: number;
    hits: number;
    off: boolean;
    from: [number, number];
    at: number;
    /** Where the car last had ground under it. */
    dry?: [number, number, number];
  } | null = null;
  /** The clock stands still while you read something. */
  let waits = false;
  let money = purse.open();
  let blocks = 0;
  let chatting = -1;
  /** Where your finger is, or nothing: then it is the middle that counts. */
  let finger: { x: number; y: number } | null = null;
  /** Something you tapped. You walk there by yourself. */
  let errand: { x: number; z: number; near: number; go(): void } | null = null;
  let errandAt = 0;
  let wishAt = -99;
  let noonAt = -99;
  let last3: View | null = null;
  let beaconAt = 0;
  /** The way there: whose it is, how old it is, and its next steps. */
  const route = createRoute(e);
  let routeTo: { to: string; at: number; changes: number } | null = null;
  let trail: Array<[number, number, number]> = [];
  let lead: number | null = null;
  /** How fast the car has been lately. The camera stays further back. */
  let fast = 0;
  /** How far the eye rises, because something stands behind the car. */
  let rise = 0;
  /** How far away the eye wants to be, and how far the walls let it. */
  let apart = 6;
  let reach = 6;
  /** How far over your shoulder it looks. */
  let side = 1;
  let faced = 0;
  /** The camera you had before you opened the table for building. */
  let stood = 1;
  const hill = createHill(e);
  const chart = createChart(e);
  /** The country around the town and the works. Other lands end at their edge. */
  const globe = createGlobe(e);
  /** Its streets, and who is on them. */
  const net = createNet();
  const course = createCourse(net);
  const region = createRegion(e, chart, globe, net);
  /** Every other land is a world of its own, and begins at its own corner. */
  const corner = () => (globe.on ? globe.corner() : { x: 0, z: 0 });
  let mapped = -1;
  let mappedAt = 0;
  const VILLAGE = villages();
  const traffic = createTraffic(
    e,
    net,
    matchMedia("(pointer: coarse)").matches ? [8, 8] : [13, 15],
  );
  /** Somebody gave you their car. It keeps its colour. */
  let lent: readonly [number, number, number] | null = null;
  /** What this land is called out there, if it lies in that country. */
  const wide = () => (land.id in HOMES ? (land.id as Home) : null);
  /** Inside of the land that was made by hand, or out in the country? */
  const local = (x: number, z: number) =>
    !globe.on || inside(Math.floor(x), 0, Math.floor(z));
  /** The small round map in the corner. */
  let radar: CanvasRenderingContext2D | null = null;
  let area2 = "";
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
  /** How far the wall around the eye has opened. */
  let iris = 0;
  let fixed = false;
  const touch = matchMedia("(pointer: coarse)").matches;

  /** How far you turned the wheel by leaning the phone, if you do. */
  let helm: number | null = null;
  const hands = (): Hands => {
    if (build.on || perch)
      return { gas: 0, steer: 0, lift: 0, dig: false, dump: false };
    const key = (a: string, b: string) =>
      (held.has(a) ? 1 : 0) - (held.has(b) ? 1 : 0);
    const h: Hands = {
      gas: clamp(key("up", "down") - stick.y, -1, 1),
      steer: clamp(key("right", "left") + stick.x, -1, 1),
      lift: key("rise", "sink"),
      dig: held.has("dig"),
      dump: held.has("dump"),
      jump: held.has("rise"),
      hop: touch,
    };
    // The phone is the steering wheel, and your thumb is the pedal.
    if (helm !== null && steered(me.kind))
      return { ...h, steer: clamp(h.steer + helm, -1, 1) };
    const push = Math.min(1, Math.hypot(stick.x, stick.y));
    if (push < 0.05 || me.kind === "foot") return h;
    // Whatever you drive goes where your thumb points, as you see it.
    const aside = look.above || within() ? 0 : (SIDE[me.kind] ?? 0);
    const to = look.yaw + aside - Math.atan2(stick.x, -stick.y);
    if (me.kind === "car") {
      // Roughly along the lights is meant to be along the lights.
      const off = lead === null ? 9 : wrap(lead - to);
      const help = Math.abs(off) < 0.75 ? off * 0.6 : 0;
      return { ...h, gas: push, steer: 0, to: to + help };
    }
    const off = wrap(to - me.yaw);
    const back = Math.abs(off) > 2.2;
    return {
      ...h,
      gas: back ? -push : push * Math.max(0, Math.cos(off)),
      steer: back ? 0 : clamp(-off * 2, -1, 1),
    };
  };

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
      if (e.take(x, y, z)) {
        handAt = clock + (touch ? 0.14 : 0.1);
        bitten(x, z);
      }
      return;
    }
    if (!aim.free) return;
    put(aim.free);
  }
  /** One cell of what you carry. */
  function put([x, y, z]: number[]) {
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
      if (++blocks === 10) happened("built");
    }
  }
  function bitten(x: number, z: number) {
    if (x >= BED.x && z >= BED.z && x < BED.x + BED.n && z < BED.z + BED.n)
      happened("bite");
  }

  // ── One thing to do at a time ─────────────────────────────────────────────

  function goal() {
    tell.goal({
      level,
      done: Array.from(done),
      step,
      trip: trip.id,
      night: dark,
      busy: !!job,
      purse: money,
      want,
    });
  }
  /** Where the light stands right now. */
  const goalAt = (l: Level) =>
    l.points ? l.points[Math.min(step, l.points.length - 1)] : l.at;
  /** Where the arrows lead: to what you want, or to what there is to do. */
  function aimed() {
    if (want && !job) {
      const ink: Ink = gates.some((g) => g.id === want!.id) ? "gate" : "place";
      const under = roof(want.x, want.z);
      return { id: want.id, at: [want.x, want.z] as const, ink, under };
    }
    if (!level) return null;
    const { id, under } = level;
    return {
      id: `${id} ${step}`,
      at: goalAt(level),
      ink: "todo" as Ink,
      under,
    };
  }
  /** Some land has a platform with a roof, and you go below it. */
  const roof = (x: number, z: number) =>
    land.far && local(x, z) ? land.far + 3 : undefined;
  /** This is what there is to do now. It may bring the night with it. */
  function pick(l: Level | null) {
    level = l;
    step = 0;
    knockOff();
    while (l?.points && step < l.points.length && life.did(l.id, step)) step++;
    dark = l?.night ?? chosen ?? trip.night;
  }
  /** What comes after this one, or the first that is left. */
  const upcoming = (l?: Level): Level | null => {
    const i = l ? trip.levels.indexOf(l) : -1;
    const left = (q: Level) => !done.has(q.id) && !q.side;
    const next = [...trip.levels.slice(i + 1), ...trip.levels].find(left);
    if (next) return next;
    if (trip.id === "days") return shift(money.jobs);
    // The same streets have more than one story.
    const more = TRIPS.find(
      (t) => t.land === trip.land && t !== trip && t.levels.some(left),
    );
    if (!more) return null;
    turnTo(more);
    return upcoming();
  };
  /** Another story in the same place. Nobody has to go anywhere for it. */
  function turnTo(t: Trip) {
    trip = t;
    chosen = null;
    // A guest's own way home stays as it was.
    if (role !== "guest") remember(t);
  }

  // ── Work ──────────────────────────────────────────────────────────────────

  const wallet = (next: purse.Purse) => {
    money = next;
    purse.keep(next);
    tuneUp();
  };
  /** Builds what you bought into whatever you steer. */
  function tuneUp() {
    [walker, ...fleet].forEach(
      (m) => m && (m.tune = purse.tuned(money, m.kind)),
    );
  }
  const knockOff = () => {
    job = null;
    fleet.forEach((m) => (m.wild = false));
  };
  const bumps = (l: Level) => l.job!.load!.n + purse.spare(money);
  /** It went wrong. It costs a little, and you can try again at once. */
  function lose(l: Level, why: Mishap) {
    const dry = job?.dry ?? [me.x, me.y, me.z];
    const cost = why === "late" || !l.job!.pay ? 0 : Math.min(TOW, money.money);
    wallet({ ...money, money: money.money - cost, row: 0 });
    pick(l);
    if (why === "wet") {
      sit(walker);
      // You got out in time, and stand on the bank.
      [me.x, me.y, me.z] = dry;
      me.speed = me.fall = 0;
    }
    shake = Math.max(shake, 0.5);
    bell(why === "late" ? 196 : 110, 0.06);
    navigator.vibrate?.([30, 40, 60]);
    tell.payday({ level: l, why, pay: -cost, tip: 0, money: money.money });
    goal();
  }
  /** The clock, the bumps and the river, in every small step of the game. */
  function toil() {
    if (!job || !level?.job || waits || build.on) return;
    const l = level;
    if (!job.off) {
      const [x, z] = job.from;
      if (Math.hypot(me.x - x, me.z - z) < 0.8) return;
      job.off = true;
    }
    job.left -= STEP;
    const hit = me.hit ?? 0;
    me.hit = 0;
    if (hit > 13 && clock - job.at > 0.7) {
      job.at = clock;
      shake = Math.max(shake, clamp(hit / 60, 0.2, 0.7));
      navigator.vibrate?.(hit > 24 ? 50 : 22);
      bell(74, 0.05);
      const { load } = l.job!;
      if (load && (step > 0 || l.points!.length === 1)) {
        job.hits += hit > 34 ? 2 : 1;
        if (job.hits >= bumps(l)) return lose(l, "gone");
        if (load.bump) tell.say(load.bump);
      }
    }
    if (me.kind === "car") {
      if (soaked(e, me)) return lose(l, "wet");
      if (Math.abs(me.y - e.top(me.x, me.z, me.y + 1)) < 0.5)
        job.dry = [me.x, me.y, me.z];
    }
    if (job.left <= 0) lose(l, "late");
  }
  /** One of several steps is done. */
  function onward(l: Level) {
    step++;
    if (l.id === "lap" && step === 1) lapAt = clock;
    if (step < l.points!.length) {
      if (l.id === "lap" && step > 1) bell(523 + step * 40, 0.03);
      return goal();
    }
    if (l.id === "lap") lap(clock - lapAt);
    if (level === l) win(l);
  }
  function lap(time: number) {
    let best = Infinity;
    try {
      best = Number(localStorage.getItem("earth-lap")) || Infinity;
      localStorage.setItem("earth-lap", String(Math.min(best, time)));
    } catch {
      // Then every lap is the best one.
    }
    const s = (t: number) => t.toFixed(1);
    tell.say(
      time < best
        ? `${s(time)} seconds. Nobody was faster here!`
        : `${s(time)} seconds. Your best is ${s(best)}.`,
    );
  }
  function win(l: Level) {
    if (l.job) {
      if (level !== l || !job) return;
      const { pay, tip } = paid(l.job, job.left, job.hits);
      const row = money.row + 1;
      wallet({
        ...money,
        money: money.money + pay + tip,
        jobs: money.jobs + 1,
        row,
        best: Math.max(row, money.best),
      });
      if (trip.levels.includes(l)) {
        done.add(l.id);
        keepDone(Array.from(done)).catch(() => {});
      }
      me.speed *= 0.2;
      tell.payday({ level: l, pay, tip, money: money.money });
      pick(upcoming(l));
      return goal();
    }
    if (done.has(l.id)) {
      // Done once more, just for the joy of it.
      if (level === l) {
        tell.won(l);
        pick(upcoming(l));
        goal();
      }
      return;
    }
    done.add(l.id);
    keepDone(Array.from(done)).catch(() => {});
    tell.won(l);
    // On with whatever comes after it.
    if (level === l || !level) pick(upcoming(l));
    goal();
  }
  const happened = (what: string) =>
    trip.levels.filter((l) => l.when === what).forEach(win);
  const home = () => land.id === "town";
  /** Under which name this land is kept. A city has somebody it belongs to. */
  const slot = () => land.slot?.() ?? land.id;
  const build = createBuild(e, {
    ray(x, y) {
      return last3 && { eye: last3.eye, to: ray(last3, { x, y }) };
    },
    look,
    mapped: () => land.id === "city",
    tell: tell.build,
    say: tell.say,
    happened,
    changed() {
      lastBuilt = clock;
      renamed = land.id === "city";
      // Soon, but not while you are still pulling.
      savedAt = Math.min(savedAt, clock - 6.6);
    },
    buzz: () => void navigator.vibrate?.(10),
  });

  /** From your eye through this place on the screen. */
  function ray(v: View, at: { x: number; y: number } | null) {
    if (!at) return v.ahead;
    const h = over.clientHeight;
    const k = 2 / (LENS * h);
    const a = (at.x - over.clientWidth / 2) * k;
    const b = (h / 2 - at.y) * k;
    const d = [0, 1, 2].map((i) => v.ahead[i] + v.right[i] * a + v.up[i] * b);
    const long = Math.hypot(...d);
    return d.map((q) => q / long);
  }
  /** The first cell in this direction, and the free one before it. */
  function target(v: View) {
    aim = null;
    // Without a mouse nothing is aimed at until a finger is there.
    if (build.on || me.kind !== "foot" || (touch && !finger)) return;
    const d = ray(v, finger);
    const from = Math.hypot(v.eye[0] - me.x, v.eye[2] - me.z);
    let free: number[] | null = null;
    // Steps small enough not to slip through a corner.
    for (let t = Math.max(0, from - 0.6); t < from + REACH; t += 0.06) {
      const c = [0, 1, 2].map((i) => Math.floor(v.eye[i] + d[i] * t));
      const m = e.get(c[0], c[1], c[2]);
      if (m !== AIR && m !== WATER) {
        if (e.holds(c[0], c[1], c[2])) aim = { hit: c, free };
        return;
      }
      if (!free || free.some((q, i) => q !== c[i])) free = c;
    }
  }

  /**
   * A tap. Whatever is under your finger is what you want: somebody to talk
   * to, a sign, a car. You walk there by yourself. Where there is nothing, one
   * block of what you carry goes down. Your own back is the menu.
   */
  function tap(x: number, y: number): "you" | "thing" | "block" | null {
    const v = last3;
    if (!v) return null;
    const flat = onto(v);
    let best: { d: number; far: number; go(): void } | null = null;
    const look = (
      p: { x: number; y: number; z: number },
      size: number,
      far: number,
      go: () => void,
    ) => {
      const q = flat(p.x, p.y + size / 2, p.z);
      const away = Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z);
      if (!q || away > far) return;
      const d = Math.hypot(q.x - x, q.y - y) / Math.max(30, q.s * size * 0.7);
      if (d > 1 || (best && best.d < d)) return;
      const to = [p.x, p.y + size, p.z];
      const long = Math.hypot(...to.map((w, i) => w - v.eye[i]));
      if (free(v.eye, to, 0.4) < long - size - 1) return;
      best = { d, far: away, go };
    };
    look(
      { x: me.x, y: me.y, z: me.z },
      me.kind === "foot" ? 0.9 : 2,
      1,
      () => {},
    );
    if (best) return "you";
    if (me.kind !== "foot" || ride) return null;
    const want = (
      p: { x: number; y: number; z: number },
      size: number,
      near: number,
      go: () => void,
    ) =>
      look(p, size, 26, () => {
        errand = { x: p.x, z: p.z, near, go };
        errandAt = clock;
      });
    for (const p of people) want(p.m, 1, 2.2, () => meet(p));
    for (const s of [...land.signs, ...signs])
      want({ ...s, y: e.top(s.x, s.z, s.y + 2) }, 0.9, 1.9, () => read(s));
    for (const m of fleet)
      want(m, DOOR[m.kind] / 3, DOOR[m.kind] - 1, () => sit(m));
    for (const r of land.ways)
      want(
        { x: r.from[0], y: r.from[1], z: r.from[2] },
        1.4,
        1.6,
        () => (ride = { r, t: 0 }),
      );
    if (home()) want({ ...WISH, y: e.top(WISH.x, WISH.z) }, 1.6, 1.8, wish);
    if (best) {
      (best as { go(): void }).go();
      return "thing";
    }
    const wall = land.wall && wallAt(v, { x, y });
    if (wall) {
      knockAt(wall);
      return "thing";
    }
    finger = { x, y };
    target(v);
    finger = null;
    const spot = (aim as { free: number[] | null } | null)?.free;
    aim = null;
    if (!spot || e.load < 1) return null;
    put(spot);
    return "block";
  }
  /** Whose wall is under your finger, however far away it is. */
  function wallAt(v: View, at: { x: number; y: number }) {
    const d = ray(v, at);
    const from = Math.hypot(...v.eye.map((q, i) => q - [me.x, me.y, me.z][i]));
    for (let t = from; t < 260; t += 0.25) {
      const [a, b, c] = v.eye.map((q, i) => Math.floor(q + d[i] * t));
      if (inside(a, b, c) && e.solid(a, b, c)) return land.wall!(a, b, c);
    }
    return null;
  }
  function knockAt(id: string) {
    tell.door(id);
    happened(id);
  }
  /** You turn the ring. */
  function wish() {
    wishAt = clock;
    bell(660, 0.05);
    happened("wish");
  }
  /** Seven electors walk around their emperor, as they do every day at noon. */
  function noon() {
    if (clock - noonAt < 14) return;
    noonAt = clock;
    for (let i = 0; i < 4; i++) bell(196, 0.16, i * 1.6);
    look.tilt = -0.42;
    look.yaw = Math.PI / 2;
    happened("noon");
  }
  function meet(p: Person) {
    const k = plan ? plan.who.indexOf(people.indexOf(p)) : -1;
    if (k >= 0 && plan && !plan.heard[k]) return hear(k, p);
    if (p.id && p.tree) {
      // They remember you, the way they do in the 3D city.
      const before = greetingFor(loadNpcMemory(p.id));
      recordMeeting(p.id);
      const first = p.tree[0].text;
      say(p, before ? [before, first] : [first, ""], clock, 6);
    } else next(p, clock, clock - lastBuilt < 90);
    p.until = clock + 6;
    chatting = people.indexOf(p);
    look.yaw = Math.atan2(p.m.x - me.x, p.m.z - me.z);
    const { name, id, tree } = p;
    tell.chat({ who: chatting, name, line: p.shout!, id, tree });
  }

  const over2 = (m: Machine) => e.top(m.x, m.z) > m.y + 1.5;
  /** Out of the machine, next to it, on solid ground. */
  function out() {
    if (me === walker) return;
    if (me.kind === "drone") return;
    const wide = DOOR[me.kind] - 1;
    const under = over2(me);
    for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI, 0]) {
      const x = e.reachX(me.x + Math.sin(me.yaw + a) * wide, 2);
      const z = e.reachZ(me.z + Math.cos(me.yaw + a) * wide, 2);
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
  /** You ask, and they give it to you. Your own goes back to the garage. */
  function borrow(c: Driver) {
    const mine = fleet.find((m) => m.kind === "car");
    if (!mine) return;
    const { m, coat } = traffic.lend(c, clock);
    const { x, y, z, yaw, pitch } = m;
    Object.assign(mine, { x, y, z, yaw, pitch, speed: 0, fall: 0, turn: 0 });
    lent = coat;
    sit(mine);
    buzz(14);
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
        go: () => meet(p),
      });
    }
    for (const s of [...land.signs, ...signs])
      if (far(s) < 3.4)
        all.push({ far: far(s), label: `Read: ${s.title}`, go: () => read(s) });
    for (const d of land.doors?.() ?? [])
      if (far(d) < 3.2)
        all.push({ far: far(d), label: d.label, go: () => knockAt(d.id) });
    all.push(...life.near(me));
    if (level?.verb && !level.job && step < level.points!.length) {
      const [x, z] = goalAt(level);
      const l = level;
      if (Math.hypot(x + 0.5 - me.x, z + 0.5 - me.z) < 3.2)
        all.push({
          far: -1,
          label: l.verb!,
          go: () => life.act(l.id, step) && onward(l),
        });
    }
    const here = { x: WISH.x, y: me.y, z: WISH.z };
    if (home() && far(here) < 2.6 && Math.abs(me.y - e.top(here.x, here.z)) < 3)
      all.push({ far: 0, label: "Turn the golden ring", go: wish });
    if (home() && Math.abs(me.x - NOON.x) < 22 && Math.abs(me.z - NOON.z) < 7)
      if (me.y < NOON.y - 3 && clock - noonAt > 14)
        all.push({
          far: level?.when === "noon" ? 0 : 3,
          label: "Strike twelve",
          go: noon,
        });
    for (const r of land.ways) {
      const d = far({ x: r.from[0], y: r.from[1], z: r.from[2] });
      if (d < 3)
        all.push({ far: d, label: r.label, go: () => (ride = { r, t: 0 }) });
    }
    const seed = { x: BED.x + BED.n / 2 + 6, y: 0, z: BED.z - 3 };
    seed.y = e.top(seed.x, seed.z, me.y + 2);
    if (home() && far(seed) < 3)
      all.push({
        far: far(seed),
        label: "Next creature",
        go: () => {
          if (role === "guest") send({ t: "grow" });
          else tell.say(`${hill.next()} grows from a single cell.`);
        },
      });
    const other = globe.on ? traffic.offer(me) : null;
    if (other)
      all.push({
        far: other.far + 0.6,
        label: "Ask for this car",
        go: () => borrow(other.car),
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
    if (s && !s.own) happened("read");
    if (s) errand = null;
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
    publishTown();
  }
  const publishTown = () =>
    void keepTown(slot(), { signs, book, plan }).catch(() => {});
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
  /** Have they been called? From too far away nobody hears you. */
  let summoned = false;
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
    const [ax, , az] = plan.at;
    summoned = e.holds(ax, 0, az);
    if (!summoned) return;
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
    happened("plan");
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

  /** Whoever says something near you is heard, from where they are. */
  function overhear() {
    people.forEach((p, i) => {
      if (!p.shout || p.until < clock || p.heard === p.shout) return;
      p.heard = p.shout;
      const dx = p.m.x - me.x;
      const dz = p.m.z - me.z;
      const far = Math.hypot(dx, dz);
      if (far > 26) return;
      const right = dz * Math.sin(look.yaw) - dx * Math.cos(look.yaw);
      speak(p.shout[0], i, 1 / (1 + far / 7), (right / Math.max(3, far)) * 0.7);
    });
  }

  /** Changes over, and looks the same way as before. */
  function sit(m: Machine) {
    if (m === me) return;
    errand = null;
    if (m.kind === "rover") happened("rover");
    if (m.kind === "car") {
      happened("car");
      const c = m.x - CARS.x;
      const d = m.z - CARS.z;
      if (land.id === "works" && c > 0 && c < CARS.w && d > 0 && d < CARS.d)
        happened("new car");
    }
    aboard = null;
    if (m.kind === "foot") {
      out();
      held.clear();
    } else if (me !== walker) out();
    me = m;
    look.at = -9;
    // Whoever likes the driver's seat takes it in the next machine too.
    if (within()) {
      look.tilt = SEAT[m.kind].nod;
      look.yaw = faced = m.yaw;
    } else {
      if (!slim(m.kind)) look.tilt = Math.max(look.tilt, 0.42);
      else if (look.tilt > 0.6) look.tilt = 0.3;
      if (m.kind === "foot") look.tilt = 0.12;
      if (look.zoom < 1) look.zoom = 1;
    }
    tell.kind(m.kind);
  }

  function moment() {
    const h = hands();
    if (build.on && count % 30 === 0) build.check();
    if (build.on)
      build.pan(
        Number(held.has("up")) - Number(held.has("down")),
        Number(held.has("right")) - Number(held.has("left")),
        STEP,
      );
    stroll(people, e, me, clock, STEP);
    if (bump(people, me, clock, night)) buzz(12);
    const free = globe.on && role === "alone";
    if (free)
      traffic.tick(
        {
          corner: globe.corner(),
          // They live where the picture is. You may stand elsewhere meanwhile.
          you:
            flight || build.on
              ? { ...me, ...middle, y: me.y + 90, kind: "drone", speed: 0 }
              : me,
          others: [...fleet, ...(flight || build.on ? [me] : [])].filter(
            (m, i) =>
              (m !== me || i === fleet.length) && !/drone|lifter/.test(m.kind),
          ),
          look: [Math.sin(look.yaw), Math.cos(look.yaw)],
          time: clock,
        },
        STEP,
      );
    // Alone with your friends: nobody stands around like a statue.
    else if (traffic.cars.some((c) => c.on)) traffic.clear();
    overhear();
    if (role !== "guest") {
      const watched = (m: Machine) => hill.near(m.x, m.z);
      if (!home()) hill.rest();
      else if (
        watched(me) ||
        Array.from(others.values()).some((o) => watched(o.m))
      )
        hill.tick();
      else hill.rest();
      if (plan && count % 40 === 0) {
        // Too far away to see it, so nothing can have changed there.
        const [x0, , z0, x1, , z1] = plan.box;
        if (!e.holds(x0, 0, z0) || !e.holds(x1, 0, z1)) summoned = false;
        else if (!summoned) gather();
        else check();
      }
    }
    while (turns.length && turns[0].at <= clock) {
      const { who, line } = turns.shift()!;
      if (people[who]) say(people[who], line, clock, 2.1);
    }
    life.tick(STEP, clock, me, me.kind === "car");
    if (me === walker && !ride && !build.on && !job && !perch) doorstep();
    // Your body waits where it stands while the picture is somewhere else.
    if (!e.holds(Math.floor(me.x), 0, Math.floor(me.z))) me.speed = 0;
    else if (ride && me === walker) slideOn();
    else if (me.kind === "foot") {
      const deck = carried();
      run(me, e, { ...(errand ? walkTo(h) : onFoot(h)), deck }, STEP);
      stand();
      byHand(h);
    } else if (me.kind === "lifter") {
      run(me, e, { ...h, dig: false, dump: false }, STEP);
      if (h.dig) {
        const y = e.top(me.x, me.z);
        e.eat(me.x, y - 1, me.z, 5, 60);
      }
    } else run(me, e, h, STEP);
    if (me.kind === "car") {
      if (Math.abs(me.speed) > 1) crush();
      aside(1);
    }
    if (free && !ride && traffic.touch(me, clock) > 8) buzz(24);
    // Whatever nobody steers still falls when you dig below it.
    if (count % 3 === 0)
      for (const m of [walker, ...fleet])
        if (m !== me && (m !== walker || me.kind === "drone"))
          if (m.kind !== "drone" && m.kind !== "lifter")
            if (e.holds(Math.floor(m.x), 0, Math.floor(m.z))) rest(m);
    // On somebody else's land the ground only moves in their browser.
    // Nothing falls while you hold it in your hand.
    if (role !== "guest" && !build.lifting) e.step();
    for (let f = e.falls.pop(); f; f = e.falls.pop()) {
      crash(f);
      host?.tell({ t: "fall", ...f });
    }
    if (role !== "alone") share();
    toil();
    clock += STEP;
    if (e.load >= HOLD && (h.dig || me.kind === "borer") && count % 60 === 0)
      tell.say("Your load is full. It has to go somewhere.");
  }

  /** Under a yellow arrow you are in. Nobody has to press anything. */
  function doorstep() {
    const g = gates.find(
      (q) =>
        Math.hypot(q.x - me.x, q.z - me.z) < (q === porch ? OUT : IN) &&
        Math.abs(me.y - e.top(q.x, q.z, roof(q.x, q.z))) < 2.5,
    );
    if (g === porch) return;
    porch = g ?? null;
    if (!g) return;
    errand = null;
    held.clear();
    stick.x = stick.y = me.speed = 0;
    if (want?.id === g.id) want = null;
    bell(587, 0.05);
    bell(880, 0.04, 0.09);
    buzz(14);
    if (g.id === "home") void save();
    goal();
    tell.enter(g.id);
  }
  /** Here you are, and this is what you see. */
  function put2(at: { x: number; z: number; yaw: number; tilt?: number }) {
    if (me !== walker) sit(walker);
    ride = null;
    errand = null;
    const { x, z, yaw } = at;
    // Further than you see from here: the land opens up around you there.
    const [mx, mz] = [(e.x0 + e.x1) / 2, (e.z0 + e.z1) / 2];
    if (Math.abs(x - mx) > 48 || Math.abs(z - mz) > 48) globe.jump(x, z);
    const y = e.top(x, z, roof(x, z));
    Object.assign(walker, { x, y, z, yaw, speed: 0, fall: 0 });
    look.yaw = yaw;
    look.tilt = at.tilt ?? 0.12;
    seen = { x: me.x, y: me.y + 1, z: me.z };
    // You don't walk straight back in again.
    porch = gates.find((g) => Math.hypot(g.x - x, g.z - z) < OUT + 0.5) ?? null;
  }

  /** The land there has to be built before you can stand on it. */
  async function fetched(x: number, z: number) {
    if (!globe.on || ready(x, z)) return;
    const around = [-1, 1].flatMap((a) =>
      [-1, 1].map((b) => globe.fetch(x + a * 190, z + b * 150)),
    );
    const late = setTimeout(() => tell.say("🚕 On the way…"), 250);
    await Promise.allSettled([globe.fetch(x, z), ...around]);
    clearTimeout(late);
    tell.say("");
    net.sync(globe.streets());
  }
  /** A taxi stops at the street, and not on top of a house. */
  function kerbside(to: { x: number; z: number }) {
    const o = globe.corner();
    const s =
      globe.on && !local(to.x, to.z)
        ? net.near(to.x + o.x, to.z + o.z, 120, (p) => p.kind !== "bahn")
        : null;
    if (!s) return { ...to, yaw: look.yaw };
    const p = along(s.path, s.s);
    const off = s.path.kind === "alley" ? 0 : s.path.half + 0.8;
    return {
      x: p.x - p.dz * off - o.x,
      z: p.z + p.dx * off - o.z,
      yaw: Math.atan2(p.dx, p.dz),
    };
  }

  /** The wagon you stand on takes you along. Returns how high its floor is. */
  function carried() {
    const all = life.decks();
    const by = aboard && carry(all, aboard, me);
    if (by !== null) {
      me.yaw += by;
      look.yaw += by;
      return me.y;
    }
    const on = under(all, me);
    if (!on) return undefined;
    if (me.y > on.top - 0.35) return on.top;
    aside(0.25);
    return undefined;
  }
  function stand() {
    const all = life.decks();
    const on = under(all, me, 0.2);
    if (!on || Math.abs(me.y - on.top) > 0.04 || me.fall > 0) {
      aboard = null;
      return;
    }
    const i = all.indexOf(on.deck);
    if (!aboard && !home() && i < 12) happened("hop");
    aboard = { i, x: on.x, z: on.z, yaw: on.deck.yaw };
  }
  /** A train is as solid as a wall. */
  function aside(wide: number) {
    const on = under(life.decks(), me, wide);
    if (!on || me.y > on.top - 0.35) return;
    const { deck: d } = on;
    const [s, c] = [Math.sin(d.yaw), Math.cos(d.yaw)];
    const x = Math.sign(on.x || 1) * (d.hx + wide + 0.02);
    me.x = d.x + c * x + s * on.z;
    me.z = d.z - s * x + c * on.z;
    me.speed *= 0.9;
  }

  /** Hedges and low branches give way to a car. */
  function crush() {
    for (let y = 0; y < 3; y++)
      for (let b = -1; b <= 1; b++)
        for (let a = -1; a <= 1; a++) {
          const c = [me.x + a, me.y + y + 0.2, me.z + b].map(Math.floor);
          if (e.get(c[0], c[1], c[2]) === LEAF) e.take(c[0], c[1], c[2]);
        }
  }

  /** On your way to whatever you tapped, until you take over again. */
  function walkTo(h: Hands): Hands {
    const { x, z, near, go } = errand!;
    const [dx, dz] = [x - me.x, z - me.z];
    const far = Math.hypot(dx, dz);
    if (h.gas || h.steer || clock - errandAt > 6) errand = null;
    else if (far < near) {
      errand = null;
      go();
    } else return { ...h, hop: true, go: [dx / far, dz / far] };
    return onFoot(h);
  }

  /** Down the parabola, or up in the lift. */
  function slideOn() {
    const { r } = ride!;
    ride!.t = Math.min(1, ride!.t + STEP / (r.done ? 2.4 : 1.5));
    const t = r.curve ? ride!.t ** 1.4 : ride!.t;
    const way = (k: number) => r.from[k] + (r.to[k] - r.from[k]) * t;
    const high = r.from[1] - r.to[1];
    // h · x² / d², measured from below.
    const y = r.curve ? r.to[1] + high * (1 - t) ** 2 : way(1);
    Object.assign(me, { x: way(0), y, z: way(2), speed: 0, fall: 0 });
    if (r.curve) me.yaw = Math.atan2(r.to[0] - r.from[0], r.to[2] - r.from[2]);
    if (ride!.t < 1) return;
    ride = null;
    if (r.done) happened(r.done);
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
    // You just went home, and this was still on its way.
    if (role === "alone") return;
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
    if (globe.on) {
      if (!local(me.x, me.z))
        throw new Error(
          "Friends meet in the town or at the works. Drive there first.",
        );
      // While you dig together the land ends at its edge.
      globe.pin();
    }
    host ??= createHost(
      e,
      () => closed,
      () => land.id,
    );
    const h = host;
    door = await invite(
      MEET,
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
    if (globe.on) globe.jump(me.x, me.z);
  }
  /** Where you were before you visited somebody. */
  let back: Trip = TRIPS[0];
  /** Goes to a friend's land. Your own stays as it is, at home. */
  async function goTo(room: string, progress: (part: number) => void) {
    while (saving) await new Promise((done) => setTimeout(done, 100));
    await save();
    const l = await knock(MEET, room);
    if (gone) return l.close();
    let there: Trip = TRIPS[0];
    const own = trip;
    to = l;
    await new Promise<void>((done, fail) => {
      const v = createVisit(
        e,
        pipe(l.sure),
        () => {
          role = "guest";
          back = own;
          arrive(there);
          begin();
          pick(upcoming());
          gather();
          show();
          tell.kind("foot");
          done();
        },
        progress,
        globe.close,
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
            there = TRIPS.find((t) => t.land === what.land) ?? TRIPS[0];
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
    arrive(back);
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
    x: role === "alone" ? s.x : clamp(Number(s.x) || 0, 1, NX - 1),
    y: clamp(Number(s.y) || 0, 0, NY),
    z: role === "alone" ? s.z : clamp(Number(s.z) || 0, 1, NZ - 1),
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
    // A train stands in the way like a house does.
    const trains = life
      .decks()
      .filter((k) => Math.hypot(k.x - from[0], k.z - from[2]) < d + 6);
    const taken = ([x, y, z]: number[]) => {
      if (e.solid(x, y, z)) return true;
      const on = trains.length ? under(trains, { x, y, z }) : null;
      return !!on && y < on.top + 0.2 && y > on.deck.y - 0.4;
    };
    for (let t = step; t < d; t += step)
      if (taken(from.map((v, i) => v + ((to[i] - v) * t) / d)))
        return Math.max(0, t - step * 1.5);
    // The very end counts too, or the eye slips into the ground.
    return taken(to) ? Math.max(0, d - step * 1.5) : d;
  }

  /** You changed seats, so you hold your head differently too. */
  function seated() {
    if (look.above) return;
    if (within()) look.tilt = SEAT[me.kind].nod;
    else if (!slim(me.kind)) look.tilt = Math.max(look.tilt, 0.42);
    else look.tilt = clamp(look.tilt, -0.2, 0.35);
  }

  /** Ground above you, and not just a roof. */
  function buried() {
    const [x, z] = [Math.floor(me.x), Math.floor(me.z)];
    for (let y = e.top(x, z) - 1; y > me.y + 13; y--)
      if (isGround(e.get(x, y, z))) return true;
    return false;
  }

  function eyes(dt: number): View & { under: boolean; close: boolean } {
    // While you build you look down on it, like on a table.
    const bird = build.on || !!perch;
    const upright = canvas.clientHeight / Math.max(1, canvas.clientWidth);
    const far = perch
      ? (QUARTER.r + 5) * LENS * Math.max(1, upright)
      : bird
        ? 74
        : MACHINES.find((k) => k.id === me.kind)!.far;
    if (perch?.tilt != null)
      look.tilt += (perch.tilt - look.tilt) * (1 - Math.exp(-dt / 0.35));
    const thin = !bird && slim(me.kind);
    const foot = !bird && me.kind === "foot";
    const above = !bird && look.above;
    const inside = !bird && within();
    const seat = SEAT[me.kind];
    if (inside) {
      // You sit in it, so you turn with it.
      if (!foot) look.yaw += wrap(me.yaw - faced);
      if (!foot && clock - look.at > 1.5 && Math.abs(me.speed) > 3) {
        const back = 1 - Math.exp(-dt / 0.4);
        look.yaw += wrap(me.yaw - look.yaw) * back;
        look.tilt += (seat.nod - look.tilt) * back;
      }
    } else if (
      !foot &&
      !bird &&
      !above &&
      // It swings back behind you, once you drive and stop looking around.
      clock - look.at > (thin ? 0.7 : 1.2) &&
      Math.abs(me.speed) > 3
    ) {
      // A little from the side, where the arm and the blade can be seen.
      look.yaw +=
        wrap(me.yaw - (SIDE[me.kind] ?? 0) - look.yaw) *
        (1 - Math.exp(-dt / (thin ? 0.22 : 0.45)));
      if (thin) look.tilt += (0.27 - look.tilt) * (1 - Math.exp(-dt / 0.6));
    }
    faced = me.yaw;
    const below = me.kind === "lifter" ? e.top(me.x, me.z) : me.y;
    // The lifter shares the picture with the place it hangs over.
    const high =
      me.kind === "lifter"
        ? (below - me.y) * 0.58
        : foot
          ? 1.05
          : thin
            ? 1.1
            : me.kind === "borer"
              ? BORE
              : 7;
    const middle = perch
      ? QUARTER
      : bird
        ? build.focus
        : { x: me.x, y: me.y + high, z: me.z };
    const near = 1 - Math.exp(-dt / (thin ? 0.035 : 0.06));
    // The road may be bumpy. The picture isn't.
    const car = !bird && me.kind === "car";
    const calm = car ? 1 - Math.exp(-dt / 0.16) : near;
    fast += ((car ? me.speed : 0) - fast) * (1 - Math.exp(-dt / 0.5));
    seen.x += (middle.x - seen.x) * near;
    seen.y += (middle.y - seen.y) * calm;
    seen.z += (middle.z - seen.z) * near;
    let from = [seen.x, seen.y, seen.z];
    // On foot you look over your own shoulder, so the middle stays free. A
    // wall beside you pushes that shoulder back in.
    if (foot && !above) {
      const to = [
        seen.x - Math.cos(look.yaw) * 0.75,
        seen.y,
        seen.z + Math.sin(look.yaw) * 0.75,
      ];
      const room = Math.max(0, free(from, to, 0.1) - 0.1) / 0.75;
      side += (Math.min(1, room) - side) * (1 - Math.exp(-dt / 0.06));
      if (room < side) side = room;
      from = from.map((v, i) => v + (to[i] - v) * side);
    }
    // Upright screens need to stand further back.
    const wide = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const want = inside
      ? 0
      : above
        ? (thin ? 46 : 120) * look.zoom * (wide < 1 ? 1.2 : 1)
        : (far + fast * 0.07 + (thin || bird ? 0 : (me.y - below) * 0.9)) *
          look.zoom *
          (wide < 1 && !foot && !perch ? 1.3 : 1);
    apart += (want - apart) * (1 - Math.exp(-dt / 0.09));
    const low = !thin && !bird && !inside && buried();
    small = low;
    // From above you look into the house you are in.
    const roof = above && e.top(me.x, me.z) > me.y + 2.4;
    const nose = [Math.sin(me.yaw), Math.cos(me.yaw)];
    let tilt = above ? 1.36 : look.tilt;
    let d = apart;
    const place = (t: number) => [
      from[0] - Math.sin(look.yaw) * Math.cos(t) * d,
      from[1] + Math.sin(t) * d,
      from[2] - Math.cos(look.yaw) * Math.cos(t) * d,
    ];
    if (!low && !above && !perch) {
      const step = thin ? 0.25 : 0.5;
      // Something is in the way: the eye rises over it, if that helps.
      const enough = apart * (thin ? 0.55 : 0.92);
      let up = 0;
      if (!foot && !inside && free(from, place(tilt), step) < enough)
        for (let more = 0.08; tilt + more < 1.45; more += 0.08)
          if (free(from, place(tilt + more), step) >= enough) {
            up = more;
            break;
          }
      rise += (up - rise) * (1 - Math.exp(-dt / (up > rise ? 0.12 : 0.5)));
      if (rise > 0.01) tilt += rise;
      // And if not, it comes closer, but only as far as you still see yourself.
      // What is in the way then turns to glass.
      const room = free(from, place(tilt), step);
      reach = room < reach ? room : reach + (room - reach) * near * 0.35;
      d = Math.min(apart, Math.max(reach, far * 0.62));
    } else {
      rise = 0;
      reach = d;
    }
    let eye = place(tilt);
    // Zoomed in on yourself you slide into your own head, or into the cab.
    const tight = !bird && !above && d < seat.size;
    // With the eye in a wall all of it opens, and not just the way to you.
    const stuck = !tight && !low && e.solid(eye[0], eye[1], eye[2]);
    iris += ((stuck ? 1 : 0) - iris) * (1 - Math.exp(-dt / 0.07));
    if (iris < 0.01) iris = 0;
    if (tight) {
      const head = [
        seen.x + nose[0] * seat.ahead,
        seen.y - high + seat.up,
        seen.z + nose[1] * seat.ahead,
      ];
      const room = free([seen.x, head[1], seen.z], head, 0.1);
      if (room < seat.ahead) {
        head[0] += nose[0] * (room - seat.ahead);
        head[2] += nose[1] * (room - seat.ahead);
      }
      const k = clamp(d / seat.size, 0, 1);
      eye = eye.map((v, i) => head[i] + (v - head[i]) * k * k);
      if (e.solid(eye[0], eye[1], eye[2])) eye = head;
      if (car && inside) tilt -= me.pitch * 0.8;
    }
    // Out of the windscreen you see the front of it, but not its back wall.
    const own =
      !tight ||
      (/car|dozer|wheel|rover/.test(me.kind) &&
        Math.cos(look.yaw - me.yaw) > 0.45 &&
        d < seat.size * 0.25);
    const ahead = [
      Math.sin(look.yaw) * Math.cos(tilt),
      -Math.sin(tilt),
      Math.cos(look.yaw) * Math.cos(tilt),
    ];
    if (shake > 0.01) {
      shake *= Math.exp(-dt / 0.28);
      eye[1] += Math.sin(clock * 71) * shake * 0.5;
      eye[0] += Math.sin(clock * 57) * shake * 0.3;
    }
    const you = [seen.x - eye[0], seen.y - eye[1], seen.z - eye[2]];
    const away = Math.hypot(...you) || 1;
    const glass = !bird && !low && !tight && !(above && !roof);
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
      cut: low || roof ? d - 2 : 0,
      see: [
        glass && !roof ? away - seat.thick : 0,
        seat.around,
        // Not the floor you stand on, nor a step that is low for something so
        // large. A flying thing has no floor.
        /drone|lifter/.test(me.kind) ? -1 : me.y + (LOW[me.kind] ?? 0) + 0.04,
        iris,
      ],
      aim: [you[0] / away, you[1] / away, you[2] / away, away],
      time: clock,
      lamp:
        car && night > 0.3
          ? [me.x + nose[0] * 1.4, me.y + 0.6, me.z + nose[1] * 1.4]
          : [me.x, me.y + (thin ? 1.4 : 4), me.z],
      dust: [...life.smoke(eye, clock), ...dust],
      night,
      lit: windows(),
      beam: [
        nose[0] * 0.99,
        -0.12 + Math.sin(me.pitch),
        nose[1] * 0.99,
        car ? night : 0,
      ],
      ...beyond(),
      close: !own,
      under: low,
    };
  }

  /** In the old town somebody has to light the lamps. Out there they did. */
  const windows = () => {
    const mine = life.lit(night > 0.4);
    if (!globe.on) return mine;
    const out = Math.hypot(
      Math.max(-me.x, 0, me.x - NX),
      Math.max(-me.z, 0, me.z - NZ),
    );
    return mine + (1 - mine) * clamp(out / 70, 0, 1);
  };
  /** What you see behind the edge. */
  const beyond = () => {
    const { x, z } = globe.corner();
    return {
      plain: globe.on ? FLAT : land.far,
      home: (globe.on ? [x, z] : [0, 0]) as [number, number],
      ring: land.ring,
      rail: land.rail,
    };
  };

  /** Where something in the world is on the screen, and how large a cell is. */
  function onto(v: View) {
    const w = over.clientWidth;
    const h = over.clientHeight;
    return (x: number, y: number, z: number, near = 2) => {
      const d = [x - v.eye[0], y - v.eye[1], z - v.eye[2]];
      const on = (a: number[]) => d[0] * a[0] + d[1] * a[1] + d[2] * a[2];
      const far = on(v.ahead);
      if (far < near) return null;
      const s = (LENS * h) / 2 / far;
      return { x: w / 2 + on(v.right) * s, y: h / 2 - on(v.up) * s, s };
    };
  }

  /** Small lights on the ground, along the way. */
  function lights(v: View) {
    const flat = onto(v);
    const step = me.kind === "car" ? 4 : 3;
    const low = Math.min(1, Math.abs(v.ahead[1]) + 0.3);
    pen.fillStyle = PAINT[aimed()?.ink ?? "place"];
    pen.strokeStyle = "rgba(20, 24, 40, 0.45)";
    for (let i = step - 1; i < trail.length; i += step) {
      const [x, y, z] = trail[i];
      const q = flat(x, y + 0.4, z, 1);
      if (!q) continue;
      const to = [x, y + 0.9, z];
      const long = Math.hypot(...to.map((w, k) => w - v.eye[k]));
      if (free(v.eye, to, 0.5) < long - 1.5) continue;
      const wide = clamp(q.s * 0.24, 2.4, 13);
      // They run ahead, so you can see which way.
      const wave = 0.5 + 0.5 * Math.sin(clock * 5 - i * 0.45);
      pen.globalAlpha = (0.6 + 0.4 * wave) * (1 - (0.55 * i) / trail.length);
      pen.lineWidth = Math.max(1, wide * 0.22);
      pen.beginPath();
      pen.ellipse(q.x, q.y, wide, Math.max(1.6, wide * low), 0, 0, 7);
      pen.stroke();
      pen.fill();
    }
    pen.globalAlpha = 1;
  }

  /**
   * What is around you, turned the way you look. The rim fills up: with speed
   * while you drive, and on foot with what you carry.
   */
  function scan(to: CanvasRenderingContext2D) {
    const { canvas: c } = to;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const size = Math.round(c.clientWidth * dpr);
    if (!size) return;
    if (c.width !== size) c.width = c.height = size;
    const r = size / 2;
    const inner = r - 4 * dpr;
    to.setTransform(1, 0, 0, 1, 0, 0);
    to.clearRect(0, 0, size, size);
    // The faster you are, the further you have to see.
    const reach = slim(me.kind) ? 44 + Math.abs(fast) * 1.3 : 90;
    const k = inner / reach;
    const turn = look.yaw - Math.PI;
    to.save();
    to.beginPath();
    to.arc(r, r, inner, 0, 7);
    to.clip();
    to.fillStyle = "#3a4a3a";
    to.fill();
    to.translate(r, r);
    to.rotate(turn);
    to.scale(k, k);
    to.imageSmoothingEnabled = false;
    // It repeats, as the land does in memory. You never see as far as that.
    to.translate(-me.x, -me.z);
    to.fillStyle = to.createPattern(chart.canvas, "repeat")!;
    const wide = reach * 1.1;
    to.fillRect(me.x - wide, me.z - wide, wide * 2, wide * 2);
    to.translate(me.x, me.z);
    if (trail.length) {
      to.beginPath();
      to.moveTo(0, 0);
      trail.forEach(([x, , z]) => to.lineTo(x - me.x, z - me.z));
      to.lineJoin = "round";
      for (const [wide, ink] of [
        [4.4, "#fff"],
        [2.4, PAINT[aimed()?.ink ?? "todo"]],
      ] as const) {
        to.lineWidth = (wide * dpr) / k;
        to.strokeStyle = ink;
        to.stroke();
      }
    }
    to.restore();
    const dot = (x: number, z: number, size: number, ink: string) => {
      const [dx, dz] = [x - me.x, z - me.z];
      const far = Math.hypot(dx, dz) || 1;
      // What is too far away stays at the rim, in its direction.
      const on = Math.min(far * k, inner - 3 * dpr) / far;
      const [s, c] = [Math.sin(turn), Math.cos(turn)];
      to.beginPath();
      to.arc(
        r + (dx * c - dz * s) * on,
        r + (dx * s + dz * c) * on,
        size * dpr,
        0,
        7,
      );
      to.fillStyle = ink;
      to.fill();
      to.lineWidth = dpr;
      to.strokeStyle = "rgba(20,16,14,.6)";
      to.stroke();
    };
    others.forEach((o) => {
      const [a, b, d] = COATS[o.id % COATS.length].map((v) =>
        Math.round(255 * Math.sqrt(v)),
      );
      dot(o.m.x, o.m.z, 3, `rgb(${a},${b},${d})`);
    });
    for (const g of gates)
      if (Math.hypot(g.x - me.x, g.z - me.z) < reach)
        dot(g.x, g.z, 3, "#ffc21a");
    const aim = aimed();
    if (aim) dot(aim.at[0], aim.at[1], 4.2, PAINT[aim.ink]);
    to.beginPath();
    to.moveTo(r, r - 6 * dpr);
    to.lineTo(r + 4.5 * dpr, r + 5 * dpr);
    to.lineTo(r, r + 2.5 * dpr);
    to.lineTo(r - 4.5 * dpr, r + 5 * dpr);
    to.closePath();
    to.fillStyle = "#fff";
    to.fill();
    to.lineWidth = dpr;
    to.strokeStyle = "rgba(20,16,14,.7)";
    to.stroke();
    const full =
      me.kind === "car" || me.kind === "drone"
        ? Math.min(1, Math.abs(me.speed) / 58)
        : e.load / HOLD;
    to.lineWidth = 2.5 * dpr;
    to.lineCap = "round";
    to.beginPath();
    to.arc(r, r, r - 2 * dpr, 0, 7);
    to.strokeStyle = "rgba(255,255,255,.28)";
    to.stroke();
    if (full > 0.004) {
      to.beginPath();
      to.arc(r, r, r - 2 * dpr, Math.PI / 2, Math.PI / 2 + full * Math.PI * 2);
      to.strokeStyle = full >= 1 ? "#ff7a59" : "#fff";
      to.stroke();
    }
  }

  /** The light over the place to go to, or an arrow at the edge. */
  function beacon(v: View) {
    const aim = aimed();
    if (!aim || ride) return;
    const [x, z] = aim.at;
    const away = Math.hypot(x - me.x, z - me.z);
    if (away < 3) return;
    const w = over.clientWidth;
    const h = over.clientHeight;
    const y = beaconAt;
    const q = onto(v)(x, y + 1.6 + Math.sin(clock * 3) * 0.15, z, 0.5);
    const edge = 34;
    // Below that are the buttons under your thumbs.
    const seen = q && q.x > edge && q.x < w - edge && q.y > 70 && q.y < h - 92;
    const ink = PAINT[aim.ink];
    pen.fillStyle = "#fff";
    pen.strokeStyle = "rgba(20,16,14,.55)";
    pen.lineWidth = 3;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.font = `600 12px ${getComputedStyle(over).fontFamily}`;
    pen.globalAlpha = 0.85;
    const [long, unit] = land.cell ?? [2, "m"];
    // Nobody drives as the crow flies.
    const road = course.to === aim.id ? course.left : 0;
    const far = Math.max(away, road) * long;
    const text =
      unit === "m" && far > 950
        ? `${(far / 1000).toFixed(1)} km`
        : `${Math.round(far)} ${unit}`;
    const label = (x: number, y: number) => {
      pen.strokeText(text, x, y);
      pen.fillText(text, x, y);
    };
    // Behind the small map. There you see where it is, anyway.
    if (seen && q.x < 128 && q.y < 142) return void (pen.globalAlpha = 1);
    if (seen) {
      // The arrow itself stands in the world. In plain sight that is enough.
      const to = [x, y + 3, z];
      const gap = Math.hypot(...to.map((c, i) => c - v.eye[i]));
      if (free(v.eye, to, gap > 120 ? 1 : 0.5) > gap - 3) {
        label(q.x, q.y + 15);
        pen.globalAlpha = 1;
        return;
      }
      const top = onto(v)(x, y + 26, z, 0.5);
      if (top) {
        const glow = pen.createLinearGradient(0, q.y, 0, top.y);
        glow.addColorStop(0, ink);
        glow.addColorStop(1, "rgba(255,255,255,0)");
        pen.fillStyle = glow;
        const wide = clamp(q.s * 0.16, 1.5, 7);
        pen.fillRect(q.x - wide / 2, top.y, wide, q.y - top.y);
      }
      pen.fillStyle = ink;
      pen.beginPath();
      pen.moveTo(q.x - 7, q.y - 9);
      pen.lineTo(q.x + 7, q.y - 9);
      pen.lineTo(q.x, q.y);
      pen.closePath();
      pen.stroke();
      pen.fill();
      pen.fillStyle = "#fff";
      label(q.x, q.y - 23);
      pen.globalAlpha = 1;
      return;
    }
    // The lights on the ground and the small map already say where to go.
    if (lead !== null) return;
    // Which way to turn, seen from the middle of the picture.
    const a = wrap(Math.atan2(x - me.x, z - me.z) - look.yaw);
    const dir = [-Math.sin(a), -Math.cos(a)];
    const k = Math.min(
      (w / 2 - edge) / Math.max(0.01, Math.abs(dir[0])),
      (h * 0.3) / Math.max(0.01, Math.abs(dir[1])),
    );
    const ax = w / 2 + dir[0] * k;
    const ay = Math.max(ax < 128 ? 142 : 84, h / 2 + dir[1] * k);
    pen.save();
    pen.translate(ax, ay);
    pen.rotate(Math.atan2(dir[0], -dir[1]));
    pen.beginPath();
    pen.moveTo(0, -13);
    pen.lineTo(11, 8);
    pen.lineTo(0, 3);
    pen.lineTo(-11, 8);
    pen.closePath();
    pen.stroke();
    pen.fillStyle = ink;
    pen.fill();
    pen.restore();
    label(clamp(ax, 40, w - 40), ay + 24);
    pen.globalAlpha = 1;
  }

  /** The names of the buildings, as they float over them in the 3D city. */
  function names(v: View, flat: ReturnType<typeof onto>) {
    const near = build.on ? 260 : 60;
    // From above you want to see more of them than between the houses.
    const wide = build.on ? 1 : 0.5;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.font = `600 12px ${getComputedStyle(over).fontFamily}`;
    const taken: Array<[number, number, number]> = [];
    const tags: Array<Tag & { far: number; most: number }> = [];
    const sights = globe.on ? globe.tags(v.eye[0], v.eye[2], 200) : [];
    for (const t of [...(land.tags?.() ?? []), ...sights]) {
      const most = t.far ? t.far * wide : near;
      const far = Math.hypot(t.x - v.eye[0], t.y - v.eye[1], t.z - v.eye[2]);
      if (far < most) tags.push({ ...t, far, most });
    }
    people.forEach(({ id, name, m, shout, until }) => {
      if (!id || (shout && until > clock)) return;
      const far = Math.hypot(m.x - v.eye[0], m.y - v.eye[1], m.z - v.eye[2]);
      const text = `💬 ${stageBadge(loadNpcMemory(id))}${name}`;
      if (far < 80)
        tags.push({ text, x: m.x, y: m.y + 0.6, z: m.z, far, most: near });
    });
    // As on a good map: districts from afar, and houses when you are close.
    for (const t of tags.sort((a, b) => a.far / a.most - b.far / b.most)) {
      if (taken.length > 14) break;
      const q = flat(t.x, t.y + 1.4, t.z, 1);
      // At the top there is the map, and what to do.
      if (!q || q.y < 78) continue;
      const long = pen.measureText(t.text).width + 16;
      // Only one of two that would lie on top of each other.
      if (
        taken.some(
          ([x, y, w]) =>
            Math.abs(y - q.y) < 24 && Math.abs(x - q.x) < (w + long) / 2,
        )
      )
        continue;
      taken.push([q.x, q.y, long]);
      pen.globalAlpha = build.on ? 0.92 : clamp((t.most - t.far) / 20, 0, 0.92);
      pen.fillStyle = "rgba(20,22,27,.6)";
      pen.beginPath();
      pen.roundRect(q.x - long / 2, q.y - 11, long, 22, 11);
      pen.fill();
      pen.fillStyle = "#fff";
      pen.fillText(t.text, q.x, q.y + 0.5);
    }
    pen.globalAlpha = 1;
  }
  /** The box around what you hold, and the road that is about to be. */
  function table(
    flat: ReturnType<typeof onto>,
    line: (points: Array<[number, number, number]>, close?: boolean) => void,
  ) {
    const { held, line: way, road, lifted } = build.marks();
    pen.lineCap = pen.lineJoin = "round";
    if (held) {
      const { x, y, z, p } = held;
      const g = 0.15;
      const c = (i: number, j: number, k: number): [number, number, number] => [
        i ? x + p.w + g : x - g,
        j ? y + p.h + g : y + 0.05,
        k ? z + p.d + g : z - g,
      ];
      const lines = () => {
        for (const j of [0, 1])
          line([c(0, j, 0), c(1, j, 0), c(1, j, 1), c(0, j, 1)], true);
        for (const [i, k] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ])
          line([c(i, 0, k), c(i, 1, k)]);
      };
      pen.strokeStyle = "rgba(20,22,27,.45)";
      pen.lineWidth = 5;
      lines();
      pen.strokeStyle = "#fff";
      pen.lineWidth = lifted ? 2.6 : 1.8;
      lines();
    }
    const ways: Array<Array<[number, number, number]>> = [];
    if (way) ways.push([way.a, way.b]);
    if (road)
      ways.push(
        road.points.map((q) => [map.toX(q.x), land.far + 0.2, map.toZ(q.y)]),
      );
    ways.forEach((points) => {
      const q = flat(...points[0], 1);
      pen.strokeStyle = "rgba(255,255,255,.55)";
      pen.lineWidth = clamp((q?.s ?? 3) * 5, 6, 60);
      line(points);
      pen.strokeStyle = "#fff";
      pen.lineWidth = 2;
      pen.setLineDash([9, 8]);
      line(points);
      pen.setLineDash([]);
    });
  }

  /** What the camera sees in the end credits. The sun goes down on the way. */
  let flight: { way: ReturnType<typeof createFlight>; since: number } | null =
    null;
  /** Every start and every end counts, so nobody takes off too late. */
  let flights = 0;
  /** Which land the picture from above shows. */
  let charted = 0;
  /** Where the picture is. It isn't always where you are. */
  let middle = { x: 0, z: 0 };
  function flown(mine: ReturnType<typeof eyes>): typeof mine {
    const t = clock - flight!.since;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const { eye, to } = flight!.way.pose(still ? 0 : t);
    const dusk = clamp((t - 30) / 40, night, 1);
    return {
      ...view(eye, to, clock),
      ...{ dust: [...life.smoke(eye, clock), ...dust], ...beyond() },
      night: dusk,
      ...{ lit: life.lit(dusk > 0.4), close: false, under: false },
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
    if (flight) return;
    const flat = onto(v);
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

    if (build.on) table(flat, line);
    if ((land.tags || globe.on) && role !== "guest") names(v, flat);
    if (me.kind === "foot" && !build.on) {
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
      if (!touch) {
        pen.fillStyle = "#fff";
        pen.beginPath();
        pen.arc(w / 2, h / 2, 2.2, 0, 7);
        pen.fill();
      }
    }
    if (!build.on && !perch) lights(v);
    if (!build.on && !perch) beacon(v);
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
    // The two who are closest are enough to read.
    const loud = [...people, ...traffic.cars.filter((c) => c.on)]
      .filter((p) => p.shout && p.until > clock && p !== people[chatting])
      .sort(
        (a, b) =>
          Math.hypot(a.m.x - me.x, a.m.z - me.z) -
          Math.hypot(b.m.x - me.x, b.m.z - me.z),
      );
    // Whoever you talk to has their words below.
    let taken: { x: number; y: number } | null = null;
    for (const p of loud.slice(0, 2)) {
      const q = flat(p.m.x, p.m.y + 1.25, p.m.z);
      if (!q || Math.hypot(p.m.x - me.x, p.m.z - me.z) > 60) continue;
      const at = {
        x: clamp(q.x, 110, Math.max(110, w - 110)),
        y: clamp(q.y, 160, h - 130),
      };
      // Two on top of each other can't be read, so the closer one speaks.
      if (taken && Math.abs(at.y - taken.y) < 44)
        if (Math.abs(at.x - taken.x) < 190) continue;
      bubble(p, at.x, at.y);
      taken = at;
    }
    if (me.kind === "borer" && !closed && home()) {
      // The circle to dig, seen through the ground.
      for (let i = 0; i < RING.parts; i++) {
        const p = ringAt(i);
        const q = flat(p.x, p.y, p.z);
        if (!q) continue;
        const done = !!bored[i];
        pen.fillStyle = done ? "#7dffb0" : "#ffb25e";
        pen.globalAlpha = done ? 0.95 : 0.8;
        pen.beginPath();
        pen.arc(q.x, q.y, clamp(q.s * 0.7, 1.4, 7), 0, 7);
        pen.fill();
      }
      pen.globalAlpha = 1;
    }
    if (closed && home()) run2(flat, line);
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

  function bubble(p: Pick<Person, "shout" | "until">, x: number, y: number) {
    const [german, english] = p.shout!;
    const face = getComputedStyle(over).fontFamily;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.font = `600 13px ${face}`;
    const a = pen.measureText(german).width;
    pen.font = `11px ${face}`;
    const b = pen.measureText(english).width;
    const c = Math.max(a, b) + 22;
    // It comes and goes, it doesn't just appear.
    pen.globalAlpha = clamp((p.until - clock) * 3, 0, 1);
    pen.fillStyle = "rgba(20,22,27,.5)";
    pen.beginPath();
    pen.roundRect(x - c / 2, y - 48, c, 40, 13);
    pen.moveTo(x - 5, y - 9);
    pen.lineTo(x, y - 2);
    pen.lineTo(x + 5, y - 9);
    pen.fill();
    pen.fillStyle = "#fff";
    pen.font = `600 13px ${face}`;
    pen.fillText(german, x, y - 35);
    pen.globalAlpha *= 0.75;
    pen.font = `11px ${face}`;
    pen.fillText(english, x, y - 19);
    pen.globalAlpha = 1;
  }

  /** Everyone and everything near enough to be seen, you first. */
  function crowd(v: View & { close: boolean }) {
    const list: Box[][] = [];
    if (!v.close)
      list.push(
        boxes(me, me === walker ? COATS[myId % COATS.length] : paint(me)),
      );
    others.forEach((o) => list.push(boxes(o.m, COATS[o.id % COATS.length])));
    if (home() && Math.hypot(WISH.x - v.eye[0], WISH.z - v.eye[2]) < 40)
      list.push(golden());
    if (clock - noonAt < 14) list.push(electors());
    if (!build.on && !flight && !perch) list.push(...arrows(v));
    const away = (m: { x: number; y: number; z: number }) =>
      Math.hypot(m.x - v.eye[0], m.y - v.eye[1], m.z - v.eye[2]);
    // How wide the picture is, and a little more, because of the shadows.
    const wide = Math.hypot(...v.right);
    /** How far away it is, or nothing if it is behind you. */
    const seen = (m: { x: number; y: number; z: number }) => {
      const far = away(m);
      if (far < 16) return far;
      const d = [m.x - v.eye[0], m.y - v.eye[1], m.z - v.eye[2]];
      const on = (a: readonly number[]) =>
        d[0] * a[0] + d[1] * a[1] + d[2] * a[2];
      const front = on(v.ahead);
      const side = Math.abs(on(v.right)) / wide;
      return front > 0 && side < front * wide + 9 ? far : null;
    };
    const all: Array<[number, () => Box[]]> = [];
    if (me.kind === "drone") all.push([away(walker), () => boxes(walker, YOU)]);
    fleet.forEach((m) => {
      const far = away(m);
      if (m !== me && far < (slim(m.kind) ? 150 : 420))
        all.push([far, () => boxes(m, paint(m))]);
    });
    all.push(...life.seen(v.eye, clock, night));
    if (globe.on) {
      all.push(...traffic.seen(seen, night));
      globe.mills(v.eye[0], v.eye[2], 330).forEach((m) => {
        const far = seen(m);
        // You see a mill turn from further away than somebody walk.
        if (far !== null && e.holds(Math.floor(m.x), 0, Math.floor(m.z)))
          all.push([far * 0.4, () => sails(m, clock)]);
      });
    }
    [...land.signs, ...signs].forEach((s) => {
      const far = Math.hypot(s.x - v.eye[0], s.y - v.eye[1], s.z - v.eye[2]);
      // Signs matter more than people who are just as far.
      if (far < 55) all.push([far * 0.6, () => lectern(s)]);
    });
    people.forEach((p) => {
      const far = seen(p.m);
      if (far !== null && far < 90)
        all.push([far, () => boxes(p.m, p.coat, far > 46)]);
    });
    all.sort((a, b) => a[0] - b[0]);
    // Small screens keep fewer people in the picture.
    all
      .slice(0, (touch ? 14 : CROWD - 1) - others.size)
      .forEach(([, make]) => list.push(make()));
    return list;
  }
  /** Over every door you can go in, and over what there is to do. */
  function arrows(v: View) {
    const list: Box[][] = [];
    const away = (x: number, y: number, z: number) =>
      Math.hypot(x - v.eye[0], y - v.eye[1], z - v.eye[2]);
    for (const g of gates) {
      if (away(g.x, v.eye[1], g.z) > 320) continue;
      const y = e.top(g.x, g.z, roof(g.x, g.z));
      const far = away(g.x, y, g.z);
      if (g.id === "home" && far < 150)
        list.push(frontDoor(e.top(HOME.x, HOME.z - 1, 60), night));
      if (g.id === "heart" && far < 190) list.push(bigWheel(wheelAt));
      if (far < 320) list.push(arrow(g.x, y + g.up, g.z, far, clock, "gate"));
    }
    const aim = aimed();
    if (!aim || aim.ink === "gate" || ride) return list;
    const [x, z] = aim.at;
    const y = routeTo ? beaconAt : e.top(x, z, aim.under);
    const far = away(x, y, z);
    list.push(arrow(x, y + 2.4, z, far, clock, aim.ink));
    if (far < 110) list.push(circle(x, y, z, clock, aim.ink));
    return list;
  }
  /** The ring in the railing. It turns three times, and slows down. */
  function golden(): Box[] {
    const t = Math.min(1, (clock - wishAt) / 3);
    const turn = (1 - (1 - t) ** 3) * Math.PI * 6;
    const y = e.top(WISH.x, WISH.z) + 1.35;
    return Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2 + turn;
      // One part is brighter, so you can see it turn.
      const hot = i === 0 ? 0.9 : 0.06;
      return [
        WISH.x + Math.cos(a) * 0.36,
        y + Math.sin(a) * 0.36,
        WISH.z - 0.1,
        ...[0.09, 0.09, 0.05, 0, 0, 0.95, 0.52, 0.1, hot],
      ] as Box;
    });
  }
  /** Small men in red, around one in gold who nods to each of them. */
  function electors(): Box[] {
    const t = clock - noonAt;
    // High enough to look over the railing.
    const y = NOON.y + 0.9;
    const man = (x: number, z: number, h: number, c: number[]): Box[] => [
      [x, y + h * 0.35, z, 0.24, h * 0.35, 0.24, 0, 0, c[0], c[1], c[2], 0.35],
      [x, y + h * 0.82, z, 0.15, h * 0.12, 0.15, 0, 0, 0.8, 0.55, 0.42, 0.25],
      [x, y + h * 1.0, z, 0.19, h * 0.08, 0.19, 0, 0, 1, 0.72, 0.2, 0.6],
    ];
    const all = man(NOON.x + 0.5, NOON.z, 1.7, [1, 0.72, 0.2]);
    for (let i = 0; i < 7; i++) {
      const a = t * 0.9 - i * 0.62;
      const out = Math.min(1, t / 1.5, Math.max(0.01, (14 - t) / 1.5));
      all.push(
        ...man(
          NOON.x + 0.4 - Math.cos(a) * 1.1 * out,
          NOON.z + Math.sin(a) * 2.1 * out,
          1.15,
          [0.75, 0.1, 0.08],
        ),
      );
    }
    return all;
  }
  function lectern(s: Sign): Box[] {
    const y = e.top(s.x, s.z, s.y + 2);
    const [r, g, b] = s.own ? [0.95, 0.62, 0.2] : [0.93, 0.9, 0.84];
    return [
      [s.x, y + 0.3, s.z, 0.05, 0.3, 0.05, 0, 0, 0.1, 0.1, 0.12, 0],
      [s.x, y + 0.64, s.z, 0.34, 0.03, 0.26, 0, 0, r, g, b, 0.35],
    ];
  }
  const paint = (m: Machine) =>
    m.kind === "car" && lent
      ? lent
      : COLOURS[fleet.indexOf(m) % COLOURS.length];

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
    if (!area) area = remembered() || (touch ? 190_000 : 420_000);
    area = clamp(area, 45_000, most);
    const s = Math.sqrt(area / (w * h));
    const nw = Math.max(1, Math.round(w * s));
    const nh = Math.max(1, Math.round(h * s));
    if (nw !== canvas.width || nh !== canvas.height) {
      canvas.width = nw;
      canvas.height = nh;
    }
  }

  /** Where the time of a picture goes: all of it, and four parts of ours. */
  const meter = { ms: [16, 0, 0, 0, 0], slow: 0, all: 0 };
  /** So many pixels were fine on this screen the last time. */
  function remembered() {
    try {
      return Number(localStorage.getItem("earth-pixels")) || 0;
    } catch {
      return 0;
    }
  }
  function noted() {
    try {
      localStorage.setItem("earth-pixels", String(Math.round(area)));
    } catch {
      // Then it finds out again the next time.
    }
  }
  /** The last four pictures, to see at once when a screen is far too slow. */
  const lately = [0, 0, 0, 0];
  function beat(now: number) {
    frame = requestAnimationFrame(beat);
    try {
      if (!light.ready()) return void (last = now);
    } catch (error) {
      cancelAnimationFrame(frame);
      return tell.broken(error instanceof Error ? error.message : "");
    }
    const dt = Math.min(0.1, (now - last) / 1000);
    lately[count % 4] = (now - last) / 1000;
    last = now;
    if (between) return;
    const t0 = performance.now();
    if (perch) turning(dt);
    night += clamp(Number(dark) - night, -dt / 2.6, dt / 2.6);
    owed = Math.min(owed + dt, STEP * 4);
    for (; owed >= STEP; owed -= STEP) moment();
    const t1 = performance.now();
    // The screen says how many pixels it can take.
    slow += (dt - slow) * 0.08;
    const least = Math.min(...lately);
    if (least > 0.05 && !fixed && !document.hidden) {
      // All four were slow. Not step by step, then, but to where it belongs.
      area *= clamp(0.02 / least, 0.12, 0.7);
      growAt = clock + 2;
      slow = 0.017;
      lately.fill(0);
      fit();
      noted();
    }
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
    guide();
    const t2 = performance.now();
    const v = flight ? flown(eyes(dt)) : eyes(dt);
    last3 = v;
    if (!flight && !perch) target(v);
    else aim = null;
    // Wherever the picture is, the land comes along.
    const mid = (middle = flight
      ? { x: v.eye[0], z: v.eye[2] }
      : build.on
        ? build.focus
        : me);
    const ahead: [number, number] = [
      Math.sin(me.yaw) * clamp(me.speed / 30, -1, 1),
      Math.cos(me.yaw) * clamp(me.speed / 30, -1, 1),
    ];
    const some = clamp(Math.ceil(dt * 220), 2, 12);
    // Back from far away: here you are, and not after a few hundred pieces.
    if (mid === me && !e.holds(Math.floor(me.x), 0, Math.floor(me.z)))
      globe.jump(me.x, me.z);
    globe.follow(mid.x, mid.z, some, count % 10 ? null : ahead);
    if (globe.on && globe.news !== mapped) {
      mapped = globe.news;
      mappedAt = clock;
      net.sync(globe.streets());
    }
    if (e.lands !== charted || e.came.size > 300) {
      charted = e.lands;
      chart.whole();
    } else e.came.forEach(chart.piece);
    chart.stale(e.dirty);
    light.draw(v, crowd(v));
    const t3 = performance.now();
    sketch(v);
    if (radar && count % 2) scan(radar);
    if (count % 12 === 0) survey();
    if (count % 12 === 6) border();
    const t4 = performance.now();
    if (dt > 0.034) meter.slow++;
    meter.all++;
    const last4 = [dt * 1000, t1 - t0, t2 - t1, t3 - t2, t4 - t3];
    last4.forEach((ms, k) => (meter.ms[k] += (ms - meter.ms[k]) * 0.06));
    if (count % 300 === 0 && !fixed) noted();
    if (clock - savedAt > 8) void save();
    if (land.id === "city" && map.shared() && clock > askAt && !saving) {
      askAt = clock + 20;
      if (role !== "guest" && !between && !build.lifting)
        void listen(e.changes === heard && !map.behind() ? null : e);
    }
  }

  /** One number moves, and a whole quarter with it. */
  function turning(dt: number) {
    perch!.step(dt);
    if (!perch!.grow.step(dt)) return;
    // Nobody ends up in a wall. Whoever was there stands on the roof.
    const near = (m: { x: number; z: number }) =>
      Math.hypot(m.x - QUARTER.x, m.z - QUARTER.z) < QUARTER.r + 1;
    for (const m of [...people.map((p) => p.m), ...fleet])
      if (near(m) && e.solid(m.x, m.y + 0.5, m.z)) m.y = e.top(m.x, m.z);
  }

  /** Keeps the way to the light up to date, a little in every frame. */
  /** In memory, and not only just. */
  const ready = (x: number, z: number) =>
    x > e.x0 + 6 && x < e.x1 - 6 && z > e.z0 + 6 && z < e.z1 - 6;
  /** Somewhere in between that you can look for already. */
  let via: { for: string; id: string; x: number; z: number } | null = null;
  function halfway(id: string, x: number, z: number) {
    const far = (a: { x: number; z: number }, bx: number, bz: number) =>
      Math.hypot(a.x - bx, a.z - bz);
    if (via?.for === id && far(via, me.x, me.z) > 14 && ready(via.x, via.z))
      return via;
    const all = land.stops
      .filter((s) => ready(s.x, s.z) && far(s, me.x, me.z) > 16)
      .filter((s) => far(s, x, z) < far(me, x, z) - 20)
      .sort((a, b) => far(a, x, z) - far(b, x, z));
    return (via = all[0] ? { for: id, ...all[0] } : null);
  }
  /** Where to look on a road: not at the bumper, but where it goes. */
  function onRoad() {
    const k = Math.min(trail.length - 1, me.kind === "car" ? 14 : 8);
    if (k < 2) return null;
    return Math.atan2(trail[k][0] - me.x, trail[k][2] - me.z);
  }
  /**
   * The way to your goal. Far away it goes by road, and only the first and the
   * last bit of it is looked for cell by cell.
   */
  function guide() {
    const aim = aimed();
    if (
      !aim ||
      build.on ||
      perch ||
      (me.kind !== "foot" && me.kind !== "car")
    ) {
      trail = [];
      lead = null;
      return;
    }
    const [gx, gz] = aim.at;
    let to = { id: aim.id, x: gx, z: gz, under: aim.under };
    const inTown = local(gx, gz) && local(me.x, me.z);
    const close = ready(gx, gz) && Math.hypot(gx - me.x, gz - me.z) < 90;
    beaconAt = ready(gx, gz) ? e.top(gx, gz, aim.under) : FLAT;
    if (!inTown && !close) {
      const o = globe.corner();
      const [x, z] = [me.x + o.x, me.z + o.z];
      const more = course.at < mappedAt && clock - course.at > 2;
      if (course.to !== aim.id || more || course.follow(x, z, clock)) {
        course.plan(aim.id, x, z, gx + o.x, gz + o.z, clock);
        course.follow(x, z, clock);
      }
      if (course.on) {
        if (count % 5) return;
        routeTo = null;
        let y = me.y;
        trail = course.ahead(me.kind === "car" ? 80 : 46).map((p) => {
          const [a, c] = [p.x - o.x, p.z - o.z];
          y = e.top(Math.floor(a), Math.floor(c), y + 3);
          return [a, y, c];
        });
        lead = onRoad();
        return;
      }
      const { k, last, ...next } = course.next;
      if (!last)
        to = {
          id: `${aim.id} by ${k}`,
          x: next.x - o.x,
          z: next.z - o.z,
          under: undefined,
        };
    } else if (course.to) course.clear();
    if (!ready(to.x, to.z)) {
      const by = halfway(to.id, to.x, to.z);
      if (!by) {
        trail = [];
        lead = null;
        return;
      }
      to = { id: `${to.id} over ${by.id}`, x: by.x, z: by.z, under: undefined };
      to.under = roof(to.x, to.z);
    }
    const old = routeTo && routeTo.to !== to.id;
    // You are about to leave the part of the land that it has looked at.
    const thin =
      routeTo && clock - routeTo.at > 2 && route.rim(me.x, me.z) < 20;
    // Somebody may have built a house in the middle of the street.
    const stale =
      routeTo &&
      e.changes !== routeTo.changes &&
      clock - routeTo.at > 3 &&
      count % 30 === 0 &&
      !trail.every(([x, y, z]) => {
        const t = e.top(x, z, y + 2);
        return Math.abs(t - y) < 2 && !e.solid(x, t + 1, z);
      });
    if (!routeTo || old || stale || thin) {
      route.aim(to.x, e.top(to.x, to.z, to.under), to.z);
      routeTo = { to: to.id, at: clock, changes: e.changes };
    }
    route.work(1.2, me.x, me.z);
    if (count % 5) return;
    trail = route.path(me.x, me.z, me.kind === "car" ? 80 : 46);
    lead = route.way(me.x, me.y, me.z);
  }

  /** Which parts of the ring are dug. That only changes where you are. */
  let bored: boolean[] = [];
  function borings() {
    let n = 0;
    let more = true;
    for (let i = 0; i < RING.parts; i++) {
      const p = ringAt(i);
      if (
        e.holds(Math.floor(p.x), 0, Math.floor(p.z)) ||
        (more && !(i in bored))
      ) {
        more &&= i in bored;
        bored[i] = !e.solid(p.x, p.y, p.z);
      }
      if (bored[i]) n++;
    }
    return n;
  }
  function survey() {
    parts = home() ? borings() : 0;
    if (level?.points && !level.verb && (!level.job || job)) {
      const [x, z] = goalAt(level);
      const near = !level.job
        ? (level.within ?? 15)
        : me.kind === "foot"
          ? 3
          : THERE;
      if (Math.hypot(x - me.x, z - me.z) < near) {
        if (level.job && step < level.points.length - 1) bell(660, 0.05);
        onward(level);
      }
    }
    if (want) {
      const near = Math.hypot(want.x - me.x, want.z - me.z);
      const door = gates.some((g) => g.id === want!.id);
      if (near < (me.kind !== "foot" ? 8 : door ? 0 : 3.5)) {
        want = null;
        bell(784, 0.05);
        goal();
      }
    }
    for (const l of trip.levels)
      if (l.near && !done.has(l.id))
        if (Math.hypot(l.at[0] - me.x, l.at[1] - me.z) < l.near) win(l);
    const mate = people[chatting];
    if (mate) {
      const far = Math.hypot(mate.m.x - me.x, mate.m.z - me.z);
      if (far > 7) chatting = -1;
      if (far > 7) tell.chat(null);
    }
    if (parts === RING.parts && !closed) {
      closed = true;
      happened("ring");
      beam = 0;
      saved = -1;
      tell.say("The ring is closed. Protons are on their way.");
    }
    near =
      me.kind === "foot" && !ride && !build.on ? (nearby()?.label ?? "") : "";
    const area = land.areas.find(({ x, z, r, d }) =>
      d
        ? Math.abs(x - me.x) < r && Math.abs(z - me.z) < d
        : Math.hypot(x - me.x, z - me.z) < r,
    );
    whereabouts(area?.name);
    if (
      reading &&
      Math.hypot(reading.x - me.x, reading.y - me.y, reading.z - me.z) > 6
    )
      read(null);
    tell.facts({
      load: e.load,
      razed: e.razed,
      parts,
      closed,
      under: small,
      near,
      others: others.size,
      role,
      left: job ? Math.ceil(job.left) : -1,
      cargo: job && level?.job?.load ? bumps(level) - job.hits : 0,
    });
  }

  /** You came to another place, or turned into another street. */
  let street = "";
  let streetAt = 0;
  function whereabouts(here?: string) {
    if (here || !globe.on || local(me.x, me.z)) {
      street = "";
      if (here && here !== area2) tell.place((area2 = here));
      return;
    }
    const o = globe.corner();
    const [x, z] = [me.x + o.x, me.z + o.z];
    const on = net.near(x, z, 9);
    const road = on && on.far < on.path.half + 3 ? on.path : null;
    const place =
      VILLAGE.find((v) => Math.hypot(v.x - x, v.z - z) < v.r)?.name ??
      DISTRICTS.find((d) => inCity(d, x, z))?.name ??
      LAKES.find((l) => Math.hypot((x - l.x) / l.rx, (z - l.z) / l.rz) < 1.3)
        ?.name ??
      road?.name;
    const now = road && road.name !== place ? road.name : "";
    if (place && place !== area2) {
      tell.place((area2 = place), (street = now));
      streetAt = clock;
    } else if (now && now !== street && clock - streetAt > 2.5) {
      // Only if it is long enough to be worth a name.
      if (road!.long > 40) tell.place("", now);
      street = now;
      streetAt = clock;
    }
  }

  /** A new name changes no cell, but it wants to be kept as well. */
  let renamed = false;
  let sentAt = 0;
  async function save() {
    savedAt = clock;
    // Somebody else's land is not yours to keep.
    if (saving || gone || between || !me || role === "guest") return;
    // What you have in your hand right now stands nowhere yet.
    if (build.lifting) return;
    saving = true;
    const mark = e.changes;
    const here = place(me);
    const rest = [walker, ...fleet].filter((m) => m !== me).map(place);
    if (globe.on) {
      // Out here only what you changed is written down.
      const all = { me: here, rest, load: e.load, closed };
      const spotted = JSON.stringify([here, e.load, closed]);
      try {
        if (spotted !== stayed) await globe.stay(all);
        stayed = spotted;
        if (saved !== mark) await globe.save();
        localStorage.setItem(`earth-razed-${slot()}`, String(e.razed));
        saved = mark;
      } catch {
        tell.say("This browser won't let me save your land.");
        savedAt = Infinity;
      }
      saving = false;
      return;
    }
    const spotted = JSON.stringify(here);
    try {
      if (spotted !== stayed) await stay(slot(), here, rest);
      stayed = spotted;
      if (saved !== mark || renamed) {
        renamed = false;
        // First what is on the map, so both of them tell the same story.
        const ours = land.id === "city" && map.shared();
        const sent = land.id !== "city" || ours ? null : map.save(e);
        if (ours) await listen(e);
        await keep(slot(), e, here, rest, closed);
        localStorage.setItem(`earth-razed-${slot()}`, String(e.razed));
        if (sent || ours) map.settled();
        if (sent) tell.kept((await sent) ? "there" : "here");
        sentAt = clock;
      } else if (
        land.id === "city" &&
        map.behind() &&
        clock - sentAt > (map.shared() ? 13 : 45)
      ) {
        // The database didn't answer last time.
        sentAt = clock;
        if (map.shared()) await listen(e);
        else tell.kept((await map.save(e)) ? "there" : "here");
        map.settled();
      }
      saved = mark;
    } catch {
      tell.say("This browser won't let me save your land.");
      savedAt = Infinity;
    }
    saving = false;
  }

  /** When to ask next what the others are doing, and how long to wait then. */
  let askAt = 0;
  let pause = 3;
  /** What had changed here when the others last heard from you. */
  let heard = -1;
  /** Everybody's city: your changes go out, and those of the others come in. */
  async function listen(world: Earth | null) {
    if (world) heard = world.changes;
    const { sent, news } = await map.meet(
      world,
      build.swap,
      () => build.lifting || gone || between || land.id !== "city",
    );
    // The longer nothing happens, the less often it asks.
    pause = news.length || world ? 3 : Math.min(12, pause * 1.2);
    askAt = clock + pause;
    if (gone || land.id !== "city") return;
    if (world || !sent) tell.kept(sent ? "there" : "here");
    if (!news.length) return;
    Object.assign(land, map.places());
    chart.whole();
    // Somebody may have put a house on you.
    if (me.kind !== "drone" && e.solid(me.x, me.y + 0.5, me.z))
      me.y = e.top(me.x, me.z);
    const b = news.find((v) => "position" in v) as Building | undefined;
    const what = b ? `${iconOf(b)} ${b.name || "Something"}` : "🛣️ A road";
    tell.say(
      news.length > 1
        ? `🌍 Somebody is building: ${what} and ${news.length - 1} more`
        : `🌍 Somebody was here: ${what}`,
    );
  }

  const place = ({ kind, x, y, z, yaw }: Machine): Place => ({
    kind,
    x,
    y,
    z,
    yaw,
  });

  /** Everything where it stands on the first day, and you in what you drive. */
  function begin(mine?: Machine | null) {
    const at = (kind: Kind, x: number, z: number, yaw: number) => {
      const m = start(kind, x, z, e);
      m.yaw = yaw;
      return m;
    };
    fleet = land.fleet.map(([kind, x, z, yaw]) => {
      const m = at(kind, x, z, yaw);
      // Some of them stand under a roof.
      m.y = e.top(x, z, land.far ? land.far + 5 : undefined);
      return m;
    });
    tuneUp();
    people = settle(e, land.homes, land.voices);
    if (land.id === "city" && role !== "guest")
      people.push(
        ...locals(
          e,
          map.city().npcs.map((npc) => ({
            npc,
            x: map.toX(npc.position.x) + 0.5,
            z: map.toZ(npc.position.y) + 0.5,
          })),
          land.far + 3,
        ),
      );
    // And whoever is on the streets of the country, all around you.
    if (wide()) people.push(...traffic.people);
    if (mine === undefined) {
      traffic.clear();
      lent = null;
      const { x, z, yaw } = land.begin;
      walker = at("foot", x, z, yaw);
      // Under the roof of the platform, not on top of it.
      walker.y = e.top(x, z, land.far ? land.far + 3 : undefined);
      me = walker;
      look.yaw = yaw;
      look.tilt = 0.12;
      look.zoom = 1;
      seen = { x: me.x, y: me.y + 1, z: me.z };
      dust = [];
      want = null;
      chart.whole();
    } else if (mine) {
      // There is one of each kind, and this one is yours.
      const i = fleet.findIndex((m) => m.kind === mine.kind);
      if (i >= 0) fleet[i] = mine;
      else fleet.push(mine);
    }
    aboard = null;
    step = 0;
    area2 = "";
    light.dark();
    life = createLife(
      land,
      e,
      {
        happened,
        say: tell.say,
        leave: () => tell.enter("train"),
        cook: () => tell.enter("soup"),
        lamp: light.lamp,
        guest: () => role === "guest",
      },
      done,
    );
    aim = null;
    ride = null;
    routeTo = null;
    perch = null;
    gates = gatesOf(land);
    porch = null;
    bored = [];
    if (reading) read(null);
    if (role !== "guest" && home() && mine === undefined) hill.again();
  }

  const hide = () => {
    held.clear();
    stick.x = stick.y = 0;
    if (document.hidden) void save();
  };
  document.addEventListener("visibilitychange", hide);
  window.addEventListener("blur", hide);
  const eye = new ResizeObserver(fit);

  /** From now on this is where you are. Its ground comes later. */
  function arrive(t: Trip) {
    trip = t;
    land = LANDS[t.land];
    chosen = null;
    dark = t.night;
    night = Number(dark);
    if (role !== "guest") remember(t);
  }
  function remember(t: Trip) {
    try {
      localStorage.setItem("earth-trip", t.id);
    } catch {
      // Then you start at the main station next time.
    }
  }
  /** Your own land, as you left it. */
  async function restore() {
    between = true;
    try {
      await ground();
    } finally {
      between = false;
      last = performance.now();
    }
  }
  let landing: { x: number; z: number } | null = null;
  async function ground() {
    closed = false;
    tell.kept("");
    const h = wide();
    let kept: (Left & { moved?: boolean }) | null = null;
    if (h) {
      const here = await globe.left(h);
      const o = globe.corner(h);
      // A link leads straight there, and not by way of where you were.
      const { x, z } = landing
        ? { x: landing.x - o.x, z: landing.z - o.z }
        : (here?.me ?? land.begin);
      landing = null;
      if (!gone) await globe.open(h, x, z);
      e.load = clamp(here?.load ?? 0, 0, HOLD);
      kept = here;
    } else kept = await closedLand();
    if (gone) return;
    e.laid = land.id === "city" ? new Set() : null;
    e.guide = home() ? RING : null;
    heard = kept ? -1 : e.changes;
    e.razed = kept ? Number(localStorage.getItem(`earth-razed-${slot()}`)) : 0;
    done = new Set(await loadDone().catch(() => undefined));
    if (gone) return;
    begin();
    pick(upcoming());
    const agreed = await loadTown(slot()).catch(() => undefined);
    if (gone) return;
    signs = agreed?.signs ?? [];
    book = agreed?.book ?? [];
    plan = agreed?.plan ?? null;
    gather();
    show();
    if (kept) settleIn(kept);
    // New places grew into your old land. Keep it like this from now on.
    saved = kept?.moved ? -1 : e.changes;
    stayed = "";
    goal();
  }
  /** Everything stands where you left it. */
  function settleIn(kept: Left) {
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
  /** One that ends at its edge, and fills the whole memory. */
  async function closedLand() {
    globe.close();
    e.cells.fill(0);
    e.load = 0;
    let kept: Awaited<ReturnType<typeof load>> = null;
    let known = true;
    if (land.open)
      try {
        const { same } = await land.open();
        if (gone) return null;
        trip.levels = land.levels?.() ?? trip.levels;
        // Somebody built on it with another device since.
        if (!same) await forget(slot()).catch(() => {});
      } catch (why) {
        known = false;
        tell.say(why instanceof Error ? why.message : "It can't be fetched.");
      }
    if (gone) return null;
    try {
      if (known) kept = await load(slot(), e, land.shape);
    } catch {
      // Private browsing, or a damaged save: a new land.
    }
    if (!kept && !gone) land.shape(e);
    return kept;
  }

  // ── Out in the country ────────────────────────────────────────────────────

  /** How far this place is from a land that was made by hand, in cells. */
  function farFrom(h: Home, x: number, z: number) {
    const [cx, cz] = [HOMES[h].c * NX, HOMES[h].r * NZ];
    const dx = Math.max(cx - x, 0, x - cx - NX);
    const dz = Math.max(cz - z, 0, z - cz - NZ);
    return Math.hypot(dx, dz);
  }
  /** Is the other land closer by now? */
  function border() {
    const h = wide();
    if (!h || !globe.on || role !== "alone") return;
    if (build.on || perch || flight || ride || saving || !e.beyond) return;
    const o = globe.corner();
    const here = farFrom(h, o.x + me.x, o.z + me.z);
    for (const other of Object.keys(HOMES) as Home[])
      if (farFrom(other, o.x + me.x, o.z + me.z) < here - 40)
        return void cross(other);
  }
  /**
   * From here on everything counts from the corner of the other land, and what
   * lives there wakes up. Both of them are too far away to be seen right now,
   * so nobody notices. What you drive comes along.
   */
  async function cross(h: Home) {
    const mine = me === walker ? null : me;
    // The old land keeps its things. You will come back over its platform.
    const { arrive: stop } = land;
    const foot: Place = { kind: "foot", y: e.top(stop.x, stop.z), ...stop };
    const rest = fleet.filter((m) => m !== me).map(place);
    void globe.stay({ me: foot, rest, load: e.load, closed }).catch(() => {});
    publishTown();
    if (job) {
      pick(level);
      tell.say("You left town, so somebody else does the job.");
    }
    const by = globe.move(h);
    const shift = (p: { x: number; z: number }) => {
      p.x -= by.x;
      p.z -= by.z;
    };
    [walker, mine, seen, build.focus, ...dust].forEach((p) => p && shift(p));
    route.move(-by.x, -by.z);
    routeTo = null;
    trail = [];
    lead = null;
    aim = errand = reading = plan = null;
    if (want) {
      shift(want);
      want.id = `over ${want.id}`;
    }
    const [was, sky, own] = [dark, night, chosen];
    arrive(
      TRIPS.find(
        (t) => t.land === h && t.levels.some((l) => !done.has(l.id)),
      ) ?? TRIPS.find((t) => t.land === h)!,
    );
    e.guide = home() ? RING : null;
    closed = false;
    signs = [];
    book = [];
    begin(mine);
    // The sun doesn't jump because you crossed a line on the map.
    chosen = own ?? was;
    night = sky;
    pick(upcoming());
    goal();
    show();
    const [left, agreed] = await Promise.all([
      globe.left(h),
      loadTown(h).catch(() => undefined),
    ]);
    if (gone || land.id !== h || !globe.on) return;
    if (left) {
      closed = left.closed;
      const free = fleet.filter((m) => m !== mine);
      for (const p of left.rest) {
        const i = free.findIndex((f) => f.kind === p.kind);
        if (i >= 0) Object.assign(free.splice(i, 1)[0], p);
      }
    }
    signs = agreed?.signs ?? [];
    book = agreed?.book ?? [];
    plan = agreed?.plan ?? null;
    gather();
    show();
  }

  // A friend is on your land while you look at another tab: it goes on, slowly.
  const idle = setInterval(() => {
    if (document.hidden && role === "host" && lines.size)
      for (let i = 0; i < 30; i++) moment();
  }, 1000);

  return {
    async open(at?: Trip["id"], to?: { x: number; z: number }) {
      landing = to ?? null;
      let id: string | null = at ?? null;
      try {
        id ??= localStorage.getItem("earth-trip");
      } catch {
        // Then it begins in the town.
      }
      arrive(TRIPS.find((t) => t.id === id) ?? TRIPS[0]);
      night = Number(dark);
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
    /**
     * The end credits: the camera lets go of you, and flies over the old town.
     * No, if that is in another world than you are.
     */
    fly(yes: boolean) {
      held.clear();
      stick.x = stick.y = 0;
      const mine = ++flights;
      if (!yes) {
        flight = null;
        return true;
      }
      const go = (from = { x: 0, z: 0 }) => {
        flight = { way: createFlight(e, from), since: clock };
      };
      if (!globe.on) {
        if (land.id === "town") go();
        return land.id === "town";
      }
      const o = globe.corner();
      const from = { x: HOMES.town.c * NX - o.x, z: HOMES.town.r * NZ - o.z };
      const [x, z] = [from.x + MIDDLE.x, from.z + MIDDLE.z];
      void globe
        .fetch(x, z)
        .then(() => {
          if (gone || mine !== flights) return;
          globe.jump(x, z);
          go(from);
        })
        .catch(() => {});
      return true;
    },
    /**
     * The wheel by the station. While you hold it, step is called before every
     * picture. Gives back what shows a figure, or null on a friend's land.
     */
    wheel(step: (dt: number) => void) {
      if (role === "guest") {
        tell.say("This is your friend's land. Your own wheel turns at home.");
        return null;
      }
      if (me !== walker) sit(walker);
      held.clear();
      stick.x = stick.y = 0;
      const grow = createGrowth((i, m) => {
        const was = e.cells[i];
        if (was === m) return;
        e.paint(i, m);
        if (role === "host") e.onPut?.(i, was, m);
      });
      grow.forget();
      perch = { step, grow, tilt: 0.9 };
      stood = look.zoom;
      look.zoom = 1;
      look.above = false;
      // North is up, as on the map.
      look.yaw = Math.PI;
      const mine = perch;
      return {
        ask(fill: (to: Places, wish: Wish) => void, houses: boolean) {
          grow.ask(fill, houses);
        },
        /** In degrees. 90 is from above. */
        tilt(deg: number) {
          mine.tilt = clamp((deg / 180) * Math.PI, 0.24, 1.46);
        },
        get tilted() {
          return ((mine.tilt ?? look.tilt) / Math.PI) * 180;
        },
        /** How far the wheel is turned, so the big one turns along. */
        mark(turns: number) {
          wheelAt = turns * Math.PI * 2;
        },
        look(dx: number, dy: number) {
          mine.tilt = null;
          look.yaw -= dx * 0.006;
          look.tilt = clamp(look.tilt + dy * 0.005, 0.14, 1.46);
        },
        zoom(by: number) {
          look.zoom = clamp(look.zoom / by, 0.35, 1.6);
        },
        /** You let go of it, and it stays like that. */
        leave() {
          if (perch !== mine) return;
          // Whatever still grows is there at once.
          for (let i = 0; i < 40 && grow.step(1); i++);
          perch = null;
          look.zoom = stood;
          look.tilt = 0.12;
          look.yaw = walker.yaw;
          void save();
        },
      };
    },
    /** The table for building: on, or back to where you stood. */
    building(yes: boolean) {
      if (yes === build.on) return;
      if (yes && role === "guest")
        return tell.say(
          "This is your friend's land. Dig, or go home to build.",
        );
      if (yes) {
        if (me !== walker) sit(walker);
        ride = null;
        errand = null;
        held.clear();
        stood = look.zoom;
        look.zoom = 1;
        build.open(
          me.x + Math.sin(look.yaw) * 12,
          me.y + 2,
          me.z + Math.cos(look.yaw) * 12,
        );
        return;
      }
      build.close();
      look.zoom = stood;
      look.tilt = 0.12;
      // Somebody may have put a house on you.
      walker.y = Math.max(walker.y, e.top(walker.x, walker.z, walker.y + 2));
      if (e.solid(walker.x, walker.y + 0.5, walker.z))
        walker.y = e.top(walker.x, walker.z);
      void save();
    },
    build,
    /** The city is gone from the screen, and this one takes its place. */
    link: () =>
      `${location.origin}/game?mode=earth&` +
      (map.shared() ? "at=city" : `city=${map.key()}`),
    stick(x: number, y: number) {
      stick.x = x;
      stick.y = y;
    },
    look(dx: number, dy: number) {
      look.yaw -= dx * 0.006;
      look.tilt = clamp(
        look.tilt + dy * 0.005,
        build.on ? 0.12 : lowest(),
        1.45,
      );
      look.at = clock;
    },
    /** Leaning the phone steers. null: the thumb does it again. */
    helm(to: number | null) {
      // A little play in the middle, like in any steering wheel.
      helm =
        to === null
          ? null
          : clamp(
              (Math.sign(to) * Math.max(0, Math.abs(to) - 0.05)) / 0.4,
              -1,
              1,
            );
    },
    /** The phone is a window, and its compass says where it looks. */
    gaze(yaw: number, tilt: number) {
      look.yaw += wrap(yaw - look.yaw) * 0.25;
      const to = clamp(tilt, build.on ? 0.12 : lowest(), build.on ? 1.5 : 1.45);
      look.tilt += (to - look.tilt) * 0.25;
      look.at = clock;
    },
    /** The same by turning the phone, as far as you turn it. */
    lean(yaw: number, nod: number) {
      look.yaw += yaw;
      look.tilt = clamp(
        look.tilt - nod,
        build.on ? 0.12 : lowest(),
        build.on ? 1.5 : 1.45,
      );
      look.at = clock;
    },
    /** Your finger is here, or gone. What it points at can be dug. */
    point(at: { x: number; y: number } | null) {
      finger = at;
    },
    tap,
    /** Does this first. If it is far away, you go there. */
    start(id: string, there = true) {
      const l = level?.id === id ? level : trip.levels.find((q) => q.id === id);
      if (!l) return;
      if (there) this.travel(l.start);
      pick(l);
      if (l.ride) this.use(l.ride);
      if (l.job) {
        look.zoom = Math.max(look.zoom, 1);
        me.speed = 0;
        me.hit = 0;
        me.wild = me.kind === "car";
        job = {
          left: l.job.limit,
          hits: 0,
          off: false,
          from: [me.x, me.z],
          at: -9,
        };
      }
      goal();
    },
    /**
     * Somewhere else. The land you leave is kept, the other one takes its
     * place in the same memory, and you stand on the platform there.
     */
    async go(id: Trip["id"]) {
      const next = TRIPS.find((t) => t.id === id);
      if (!next || role !== "alone" || between)
        return tell.say("You are together here. Go home first, then travel.");
      // Another city from the same place has to be fetched, too.
      const same = next.land === trip.land && !land.open;
      build.close();
      if (me !== walker) sit(walker);
      while (saving) await new Promise((done) => setTimeout(done, 60));
      await save();
      if (gone) return;
      arrive(next);
      if (same) {
        begin();
        pick(upcoming());
      } else await restore();
      if (gone) return;
      put2(land.arrive);
      tell.kind("foot");
      goal();
    },
    /** Builds something better into one of your machines. */
    buy(id: purse.Part["id"]) {
      const next = purse.buy(money, id);
      if (!next) return false;
      wallet(next);
      bell(988, 0.05);
      goal();
      return true;
    },
    wait(on: boolean) {
      waits = on;
    },
    /** Not today. The clock stops, and nobody pays. */
    quit() {
      if (!job || !level) return;
      pick(level);
      goal();
    },
    /** Lets the sun set, or brings the morning back. */
    dusk(on: boolean) {
      dark = chosen = on;
      goal();
    },
    /** Somebody answers you. */
    answer(who: number, line: LineOf) {
      const p = people[who];
      if (p) say(p, line, clock, 8);
      happened("talk");
    },
    /** One of their own lines, for when nobody can answer. */
    smalltalk(who: number): LineOf {
      const p = people[who];
      if (!p) return ["…", ""];
      next(p, clock, clock - lastBuilt < 90);
      return p.shout!;
    },
    /** For whoever answers: where you are, and what you are up to. */
    where: () => ({
      x: Math.round(me.x),
      z: Math.round(me.z),
      land: land.id,
      goal: level?.title ?? "",
    }),
    bye() {
      chatting = -1;
      tell.chat(null);
    },
    zoom(by: number) {
      if (build.on) return void (look.zoom = clamp(look.zoom * by, 0.18, 3.2));
      const was = within();
      look.zoom = clamp(look.zoom * by, SEATED * 0.6, 4.5);
      // All the way in, you are inside. Out again takes a little more, so it
      // doesn't jump back and forth between your fingers.
      if (within() === was) return;
      if (was) look.zoom = SEATED * 1.6;
      else if (!look.above) look.zoom = SEATED * 0.6;
      seated();
    },
    /** The next camera: behind you, further back, inside, from above. */
    camera() {
      const now = look.above ? 3 : within() ? 2 : look.zoom > 1.4 ? 1 : 0;
      const next = (now + 1) % 4;
      look.above = next === 3;
      look.zoom = [1, 1.9, SEATED * 0.6, 1][next];
      if (next === 2) look.yaw = me.yaw;
      seated();
      tell.say(
        [
          "📷 Behind you",
          "📷 Further back",
          me.kind === "foot" ? "📷 Your own eyes" : "📷 The driver's seat",
          "📷 From above",
        ][next],
      );
    },
    /** Calls a machine to where you are, or gets out of the one you are in. */
    use(kind: Kind) {
      this.building(false);
      if (me.kind === kind) return;
      if (kind === "foot") return sit(walker);
      const { x, y, z, yaw } = me;
      const under = over2(me);
      const next = fleet.find((m) => m.kind === kind);
      if (!next) return;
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
      if (me.kind === "foot" && last3 && !aim) {
        finger = { x: over.clientWidth / 2, y: over.clientHeight / 2 };
        target(last3);
        finger = null;
      }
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
    /** So many different plants are in your pot now. */
    picked(kinds: number) {
      bell(392 + 60 * Math.min(9, kinds), 0.05);
      if (kinds >= 5) happened("pot");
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
      build.close();
      const stop = land.stops.find((s) => s.id === id) ?? land.way?.(id);
      if (!stop) return false;
      // Whoever takes the U-Bahn isn't at work.
      this.quit();
      put2({ ...stop, x: stop.x + 0.5, z: stop.z + 0.5 });
      return true;
    },
    /** You want to go there. The arrow leads the way, and you go yourself. */
    head(id: string, at?: { x: number; z: number }) {
      const spot =
        gates.find((g) => g.id === id) ?? land.stops.find((q) => q.id === id);
      const to = spot ?? (at && { ...at, icon: "📍", name: "Your mark" });
      want = null;
      if (to) {
        const { x, z, icon, name } = to;
        want = { id, icon, name, x, z };
        bell(740, 0.04);
      }
      goal();
    },
    /** Whoever is in a hurry takes a taxi: to what you want, or to work. */
    async taxi() {
      build.close();
      const to = want;
      want = null;
      if (!to) {
        if (!level) return;
        await fetched(...goalAt(level));
        return this.start(level.id);
      }
      await fetched(to.x, to.z);
      const g = gates.find((q) => q.id === to.id);
      if (g) put2(g.out);
      else if (!this.travel(to.id)) put2(kerbside(to));
      goal();
    },
    /**
     * Straight to a place in the world, counted from its corner: to this very
     * spot, or to the street in front of it.
     */
    async visitSpot(x: number, z: number, exact: boolean) {
      const o = globe.corner();
      const to = { x: x - o.x, z: z - o.z };
      if (!globe.knows(to.x, to.z)) await fetched(to.x, to.z);
      if (gone) return;
      net.sync(globe.streets());
      put2(exact ? { ...to, yaw: look.yaw } : kerbside(to));
      goal();
    },
    /** That one next, from whichever story in this place. You go there. */
    aim(id: string) {
      const own = trip.levels.find((l) => l.id === id);
      const t = own
        ? trip
        : TRIPS.find(
            (q) => q.land === trip.land && q.levels.some((l) => l.id === id),
          );
      const l = own ?? t?.levels.find((q) => q.id === id);
      if (!t || !l) return;
      if (t !== trip) turnTo(t);
      want = null;
      pick(l);
      goal();
    },
    /** How far it is to a yellow arrow, in cells. */
    to(id: Gate["id"]) {
      const g = gates.find((q) => q.id === id);
      return g ? Math.hypot(g.x - me.x, g.z - me.z) : Infinity;
    },
    gates: () => gates,
    /**
     * The map: this part of the world, never older than a few seconds. Says
     * where you and your friends are.
     */
    map(to: HTMLCanvasElement, sight: Sight) {
      const dpr = Math.min(2, devicePixelRatio || 1);
      const [w, h] = [to.clientWidth, to.clientHeight];
      const [wide, high] = [Math.round(w * dpr), Math.round(h * dpr)];
      if (to.width !== wide || to.height !== high) {
        to.width = wide;
        to.height = high;
      }
      if (globe.on) void globe.album();
      const aim = aimed();
      const o = corner();
      // All of the way, as far as it is known by now.
      const near = trail.length ? route.path(me.x, me.z, 1600) : [];
      const pts = [
        { x: me.x + o.x, z: me.z + o.z },
        ...near.map(([x, , z]) => ({ x: x + o.x, z: z + o.z })),
      ];
      if (course.to) {
        // Cell by cell up to the street, and from there on by road.
        const rest = course.rest();
        const from = course.on || !near.length ? 0 : course.next.k - course.i;
        pts.push(...rest.slice(Math.max(0, from)));
      }
      const way = aim && {
        pts: pts.length > 1 ? pts : [],
        ink: PAINT[aim.ink],
      };
      region.draw(to.getContext("2d")!, w, h, sight, way, dpr);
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
    /** A small piece of it, to hold under a lens. */
    glimpse(to: HTMLCanvasElement, x: number, z: number, wide: number) {
      const o = corner();
      const sight = { x: x + o.x, z: z + o.z, k: to.width / wide };
      region.draw(
        to.getContext("2d")!,
        ...([to.width, to.height, sight, null, 1, true] as const),
      );
    },
    /** Where you are right now. */
    spot: () => ({ x: me.x, z: me.z }),
    /** Where your land lies in the world, and whether there is one around it. */
    corner,
    world: () => globe.on,
    /** How far it still is to where you go, in metres. */
    far: () => (course.to ? course.left * 2 : 0),
    /** The stop that is closest to you. */
    nearest() {
      const far = (s: { x: number; z: number }) =>
        Math.hypot(s.x - me.x, s.z - me.z);
      return [...land.stops].sort((a, b) => far(a) - far(b))[0];
    },
    /** The small map draws itself in here. */
    radar(to: HTMLCanvasElement | null) {
      radar = to?.getContext("2d") ?? null;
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
    /** Everybody's city, or your own. Both of them stay as they are. */
    whose: () => (map.shared() ? "ours" : "mine"),
    async choose(next: map.Whose) {
      if (role !== "alone" || between) return;
      build.close();
      if (me !== walker) sit(walker);
      while (saving) await new Promise((done) => setTimeout(done, 60));
      await save();
      map.choose(next);
      if (land.id === "city") await restore();
      saved = -1;
      goal();
    },
    async again() {
      if (role !== "alone") return;
      build.close();
      if (globe.on && !local(me.x, me.z)) {
        // Out in the country only this place starts over.
        await globe.reset(me.x, me.z);
        me.y = e.top(me.x, me.z);
        return tell.say("This place is as it was on the first day.");
      }
      // Your city starts over with whatever is in the editor right now.
      if (land.id === "city") {
        await map.open("editor");
        Object.assign(land, map.places());
      }
      if (globe.on) await globe.reset(me.x, me.z);
      else {
        e.cells.fill(0);
        land.shape(e);
      }
      e.load = 0;
      e.razed = 0;
      const mine = TRIPS.filter((t) => t.land === land.id);
      mine.forEach((t) => t.levels.forEach((l) => done.delete(l.id)));
      closed = false;
      signs = [];
      book = [];
      plan = null;
      begin();
      gather();
      show();
      tell.kind("foot");
      pick(upcoming());
      goal();
      // What was kept before there was a world around it goes as well.
      await forget(slot()).catch(() => {});
      await keepDone(Array.from(done)).catch(() => {});
      saved = -1;
      stayed = "";
    },
    /** For pictures: this many, however long it takes. */
    pixels(n: number) {
      fixed = true;
      area = n;
      fit();
    },
    /** What this device makes of it, right now. */
    meter: () => ({
      ms: [...meter.ms],
      slow: meter.slow,
      all: meter.all,
      size: [canvas.width, canvas.height] as const,
      screen: [
        Math.round(canvas.clientWidth * (devicePixelRatio || 1)),
        Math.round(canvas.clientHeight * (devicePixelRatio || 1)),
      ] as const,
      land: e.cells.length,
      gpu: light.name,
    }),
    /** Draws the same picture in several sizes, and says how long each takes. */
    async race() {
      const was = area;
      const out: Array<{ pixels: number; ms: number }> = [];
      fixed = true;
      const wait = (n: number) =>
        new Promise<number>((done) => {
          const from = performance.now();
          let k = 0;
          const one = () =>
            ++k > n
              ? done((performance.now() - from) / n)
              : requestAnimationFrame(one);
          requestAnimationFrame(one);
        });
      for (const pixels of [80_000, 160_000, 320_000, 640_000]) {
        area = pixels;
        fit();
        await wait(12);
        const ms = await wait(45);
        out.push({ pixels: canvas.width * canvas.height, ms });
        // It only gets worse from here.
        if (ms > 60 && out.length > 1) break;
      }
      area = was;
      fixed = false;
      fit();
      return out;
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
      level,
      job,
      money,
      done,
      view: last3,
      lead,
      trip,
      life,
      step,
      night,
      aboard,
      onto,
      globe,
      net,
      chart,
      course,
      trail,
      traffic,
      meter,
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
      hill.free();
      globe.free();
      light.free();
      light = null as unknown as Light;
    },
  };
}
export type Site = ReturnType<typeof createSite>;
