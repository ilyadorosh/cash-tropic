import type { NPC, NPCDialogue } from "../game/types";
import { run, start, type Hands, type Machine, wrap } from "../engine/machines";
import { type Earth, inside, PLANK, ROAD } from "../engine/matter";
import { CAMPUS, MUSEUM } from "./campus";
import type { Ways } from "./plan";
import { FUERTH } from "./sights";
import { CASTLE, MARKET, TOWN } from "./town";

/** Someone who lives here. They speak simple German, as in a first lesson. */
export interface Person {
  m: Machine;
  name: string;
  coat: [number, number, number];
  /** Where they are heading: one of four directions, or standing still. */
  way: number;
  rest: number;
  line: number;
  /** A word they call out, and until when. */
  shout?: Line;
  until: number;
  /** What you have heard of it already. */
  heard?: Line;
  /** The way to a meeting, and how close to come. */
  goal?: { ways: Ways; near: number };
  /** Until when they jump for joy. */
  glad?: number;
  /** You ran into them: where they step to, and until when. */
  aside?: { x: number; z: number; until: number };
  /** How often you did, and when it was the last time. */
  bumps?: number;
  bumped?: number;
  /** They walk along a street of a real city, and know which way. */
  stroll?: (m: Machine) => [number, number];
  /** What people talk about where they live. */
  says?: Voices;
  /** From the map in the database: they stay where you put them. */
  id?: string;
  tree?: NPCDialogue[];
}
/** What is said anywhere in a land, and what near a certain place. */
export interface Voices {
  any: Line[];
  near: Place[];
  /** When you run into somebody. */
  ouch?: Line[];
}
interface Place {
  x: number;
  z: number;
  r: number;
  lines: Line[];
  ouch?: Line;
}
export type Line = readonly [german: string, english: string];

export const NAMES = [
  "Lena",
  "Emre",
  "Greta",
  "Oleh",
  "Hanne",
  "Mio",
  "Selin",
  "Karl",
  "Yara",
  "Anton",
  "Rosa",
  "Tilda",
];
export const COATS: Array<[number, number, number]> = [
  [0.72, 0.16, 0.12],
  [0.13, 0.33, 0.6],
  [0.86, 0.66, 0.2],
  [0.2, 0.45, 0.3],
  [0.85, 0.82, 0.76],
  [0.45, 0.22, 0.5],
];

const HELLO: Line[] = [
  ["Guten Tag!", "Good day!"],
  ["Hallo! Wie geht es dir?", "Hello! How are you?"],
  ["Grüß Gott!", "Hello, the way they say it in Bavaria."],
];
const ANY: Line[] = [
  ["Ich wohne hier.", "I live here."],
  ["Das Haus ist alt. Die Tür ist neu.", "The house is old. The door is new."],
  ["Woher kommst du?", "Where do you come from?"],
  ["Ich lerne auch Deutsch.", "I am learning German too."],
  ["Wo ist die Burg? Immer geradeaus!", "Where is the castle? Straight on!"],
  ["Früher war hier ein Garten.", "There used to be a garden here."],
  ["Was baust du heute?", "What are you building today?"],
  ["Der Bagger ist sehr groß.", "The excavator is very big."],
  ["Ich gehe zu Fuß.", "I go on foot."],
  ["Heute ist das Licht schön.", "The light is beautiful today."],
];
const NEAR: Place[] = [
  {
    ...CASTLE,
    r: 36,
    ouch: ["Vorsicht, da geht es runter!", "Careful, it's a long way down!"],
    lines: [
      ["Von oben siehst du alles.", "From up there you see everything."],
      ["Die Burg steht auf einem Felsen.", "The castle stands on a rock."],
      ["Der Turm ist hoch.", "The tower is high."],
    ],
  },
  {
    ...MARKET,
    r: 32,
    ouch: ["Meine Äpfel!", "My apples!"],
    lines: [
      ["Das Wasser im Brunnen ist kalt.", "The water in the fountain is cold."],
      ["Drei Äpfel, bitte.", "Three apples, please."],
      ["Dreh den Ring und wünsch dir etwas!", "Turn the ring and make a wish!"],
      ["Um zwölf Uhr laufen die Männlein.", "At twelve the little men walk."],
      ["Die Kirche hat zwei Türme.", "The church has two towers."],
      ["Was kostet das?", "How much is that?"],
    ],
  },
  {
    x: 506,
    z: 356,
    r: 60,
    ouch: ["In Fürth geht man rechts.", "In Fürth we walk on the right."],
    lines: [
      ["Fürth ist nicht Nürnberg!", "Fürth is not Nuremberg!"],
      [
        "Der Turm kommt aus Florenz. Fast.",
        "The tower comes from Florence. Almost.",
      ],
      ["Im Park blühen die Rosen.", "The roses are in bloom in the park."],
      [
        "Der Adler war die erste Lokomotive hier.",
        "The Adler was the first engine here.",
      ],
    ],
  },
  {
    x: MUSEUM.x + 14,
    z: MUSEUM.z + 16,
    r: 24,
    ouch: ["Ich bin kein Ausstellungsstück!", "I am not an exhibit!"],
    lines: [
      ["Der Eintritt ist frei.", "Admission is free."],
      ["Bitte nicht anfassen! Ach, doch.", "Please don't touch! Oh, go on."],
      ["Das Nashorn gefällt mir.", "I like the rhinoceros."],
      ["Lies mal das Schild!", "Have a look at the sign!"],
      ["Danach gehen wir etwas essen.", "Afterwards we'll go and eat."],
    ],
  },
  {
    x: (CAMPUS.x0 + CAMPUS.x1) / 2,
    z: 390,
    r: 130,
    ouch: ["Ich muss zur Vorlesung!", "I have to get to my lecture!"],
    lines: [
      ["Ich studiere Informatik.", "I study computer science."],
      ["Morgen habe ich eine Prüfung.", "I have an exam tomorrow."],
      ["Die Mensa ist heute voll.", "The canteen is full today."],
      ["Wo ist der Hörsaal?", "Where is the lecture hall?"],
      ["Hast du das Tier gesehen?", "Have you seen the creature?"],
      ["Von oben ist es noch schöner.", "From above it is even nicer."],
    ],
  },
];
export const FELL: Line[] = [
  ["Oh! Was machst du da?", "Oh! What are you doing there?"],
  ["Bauen wir es wieder auf?", "Shall we build it up again?"],
  ["Alles gut. Niemand war zu Hause.", "All is well. Nobody was at home."],
  ["Jetzt ist hier Platz. Wofür?", "Now there is room here. What for?"],
  ["Mich hat niemand gefragt.", "Nobody asked me."],
];
const BUILT: Line[] = [
  ["Das ist schön geworden!", "That turned out beautiful!"],
  ["So machen wir das besser.", "This way we do it better."],
  ["Wer wohnt bald hier?", "Who will live here soon?"],
];
const CAREFUL: Line[] = [
  ["Vorsicht!", "Careful!"],
  ["Langsam, bitte!", "Slowly, please!"],
];
/** You run into somebody. The second time it gets personal. */
const OUCH: Line[][] = [
  [
    ["Hoppla!", "Whoops!"],
    ["Oh, Entschuldigung!", "Oh, sorry!"],
    ["Langsam, langsam!", "Slowly, slowly!"],
    ["Autsch, mein Fuß!", "Ouch, my foot!"],
    ["Nichts passiert.", "No harm done."],
    ["Tanzen wir?", "Shall we dance?"],
  ],
  [
    ["Schon wieder du!", "You again!"],
    ["Augen auf!", "Keep your eyes open!"],
    ["Links ist auch noch Platz.", "There is room on the left, too."],
    ["Jetzt kennen wir uns aber.", "Well, now we know each other."],
  ],
  [
    ["Willst du mir etwas sagen?", "Do you want to tell me something?"],
    ["Ich hole gleich den Bagger.", "I'll get the excavator in a minute."],
    ["Soll ich dir den Weg zeigen?", "Shall I show you the way?"],
    ["Gut, ich gehe ja schon.", "All right, I'm going."],
  ],
];
const DARK: Line = ["Ich sehe dich kaum!", "I can hardly see you!"];

const WAYS = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;
const QUIET: Hands = { gas: 0, steer: 0, lift: 0, dig: false, dump: false };

/** Around here so many people start out, on whatever is paved. */
export interface Home {
  x: number;
  z: number;
  many: number;
  wide: number;
  y: number;
}
const HOMES: Home[] = [
  { x: MARKET.x - 12, z: MARKET.z, many: 36, wide: 95, y: 0 },
  { x: MUSEUM.x + 14, z: MUSEUM.z + 14, many: 6, wide: 24, y: MUSEUM.y + 3 },
  { x: 232, z: 380, many: 20, wide: 105, y: CAMPUS.y + 2 },
  { x: 506, z: 366, many: 14, wide: 48, y: FUERTH.y + 2 },
];
/** Those who were placed in the editor, with what they have to say. */
export function locals(
  e: Earth,
  all: Array<{ npc: NPC; x: number; z: number }>,
  y: number,
): Person[] {
  return all.map(({ npc, x, z }) => {
    const m = start("foot", x, z, e);
    // Not on top of a roof, if somebody built a house around them.
    m.y = e.top(x, z, y);
    const n = parseInt((npc.color ?? "#f6e05e").replace("#", ""), 16) || 0;
    const light = (v: number) => ((v & 255) / 255) ** 2;
    return {
      m,
      name: npc.name.slice(0, 40),
      coat: [light(n >> 16), light(n >> 8), light(n)],
      way: 0,
      rest: 0,
      line: 0,
      until: 0,
      id: npc.id,
      tree: npc.dialogues?.length ? npc.dialogues : undefined,
    };
  });
}
/** Everybody starts on a street, or in a hall with a floor like one. */
export function settle(e: Earth, homes = HOMES, says?: Voices): Person[] {
  const list: Person[] = [];
  homes.forEach((h) => some(e, h, list));
  if (says) list.forEach((p) => (p.says = says));
  return list;
}
function some(e: Earth, home: Home, list: Person[]) {
  const many = home.many + list.length;
  for (let i = 0; i < home.many * 30 && list.length < many; i++) {
    // Spread like the seeds of a sunflower.
    const r = Math.sqrt((i + 1) / (home.many * 12)) * home.wide;
    const x = Math.floor(home.x + Math.cos(i * 2.39996) * r);
    const z = Math.floor(home.z + Math.sin(i * 2.39996) * r);
    if (!inside(x, 0, z)) continue;
    const y = e.top(x, z, home.y || undefined);
    if (!street(e.get(x, y - 1, z))) continue;
    const near = home.wide < 40 ? 4 : 7;
    if (list.some((p) => Math.hypot(p.m.x - x, p.m.z - z) < near)) continue;
    const m = start("foot", x + 0.5, z + 0.5, e);
    m.y = y;
    list.push({
      m,
      name: NAMES[list.length % NAMES.length],
      coat: COATS[(list.length * 7) % COATS.length],
      way: i % 4,
      rest: 0,
      line: 0,
      until: 0,
    });
  }
}

/** They keep to the streets, and indoors to the floorboards. */
const street = (m: number) => m === ROAD || m === PLANK;
/** Could somebody walk on from here, in this direction? */
function clear(e: Earth, m: Machine, way: number) {
  const [dx, dz] = WAYS[way];
  let { y } = m;
  for (let far = 0.8; far < 3; far += 1) {
    const x = Math.floor(m.x + dx * far);
    const z = Math.floor(m.z + dz * far);
    const top = e.top(x, z, y + 2);
    if (Math.abs(top - y) > 1.2 || e.solid(x, y + 2, z)) return false;
    if (!street(e.get(x, top - 1, z))) return false;
    y = top;
  }
  return true;
}

/** They stroll along the streets, and step aside when something rolls by. */
export function stroll(
  people: Person[],
  e: Earth,
  you: Machine,
  time: number,
  dt: number,
) {
  const heavy = you.kind !== "foot" && you.kind !== "drone";
  for (const p of people) {
    const { m } = p;
    const dx = m.x - you.x;
    const dz = m.z - you.z;
    const far = Math.hypot(dx, dz) || 1;
    if (far > 150 && !p.goal) continue;
    let go: [number, number] = [0, 0];
    let jump = false;
    const wide = you.kind === "wheel" ? 16 : 7;
    const back = !!p.aside && p.aside.until > time;
    if (back) go = [p.aside!.x, p.aside!.z];
    else if (
      heavy &&
      far < wide &&
      Math.abs(you.speed) > 4 &&
      Math.abs(you.y - m.y) < 6
    ) {
      // To the side it isn't on.
      const side = Math.sign(dx * Math.cos(you.yaw) - dz * Math.sin(you.yaw));
      const s = side || 1;
      go = [Math.cos(you.yaw) * s, -Math.sin(you.yaw) * s];
      if (time > p.until + 3) say(p, CAREFUL[p.line++ % 2], time, 2);
    } else if (p.glad && p.glad > time) {
      jump = Math.sin(time * 2.4 + m.x * 3) > 0;
      m.yaw += dt * 3;
    } else if (p.goal && p.goal.ways.far(m.x, m.z) > p.goal.near) {
      const [ax, az] = p.goal.ways.next(m.x, m.z);
      go = [ax * 0.62, az * 0.62];
    } else if (p.goal || (you.kind === "foot" && far < 2.6)) {
      // They stop and look at you.
      m.yaw += wrap(Math.atan2(-dx, -dz) - m.yaw) * 0.12;
    } else if (p.id) go = [0, 0];
    else if (p.rest > 0) p.rest -= dt;
    else if (p.stroll) go = p.stroll(m);
    else {
      if (!clear(e, m, p.way)) {
        const first = (Math.floor(m.x * 7 + m.z * 13 + time) & 1) * 2 + 1;
        const next = [first, 4 - first, 2]
          .map((k) => (p.way + k) % 4)
          .find((w) => clear(e, m, w));
        if (next === undefined) p.rest = 2;
        else p.way = next;
      } else if ((m.x * 31 + m.z * 17 + time * 3) % 97 < 0.05) p.rest = 3;
      const [ax, az] = WAYS[p.way];
      go = [ax * 0.32, az * 0.32];
    }
    run(m, e, { ...QUIET, go, jump, hop: !!p.stroll }, dt);
    // One step back, and they look at who it was.
    if (back) m.yaw = Math.atan2(-dx, -dz);
  }
}

/** How close two people can be before they touch. */
const TOUCH = 1.3;
let said = 0;
/**
 * You walk into somebody: they step aside and say what they think of that.
 * Says who it was.
 */
export function bump(
  people: Person[],
  you: Machine,
  time: number,
  night: number,
): Person | null {
  if (you.kind !== "foot" || you.speed < 1) return null;
  for (const p of people) {
    const dx = p.m.x - you.x;
    const dz = p.m.z - you.z;
    const far = Math.hypot(dx, dz);
    if (far > TOUCH || Math.abs(p.m.y - you.y) > 1.6) continue;
    // Walking past somebody, or away, is not running into them.
    if (Math.sin(you.turn) * dx + Math.cos(you.turn) * dz < far * 0.35)
      continue;
    // Out of the way, to the side where they already are.
    const a = Math.atan2(dx, dz) + wrap(Math.atan2(dx, dz) - you.turn) * 0.8;
    p.aside = { x: Math.sin(a), z: Math.cos(a), until: time + 0.45 };
    if (p.bumped !== undefined && time - p.bumped < 1.6) continue;
    p.bumps = time - (p.bumped ?? -99) > 60 ? 1 : (p.bumps ?? 0) + 1;
    p.bumped = time;
    const place = (p.says?.near ?? NEAR).find(
      (q) => Math.hypot(q.x - p.m.x, q.z - p.m.z) < q.r,
    );
    const lines =
      p.bumps > 1
        ? OUCH[Math.min(p.bumps, OUCH.length) - 1]
        : [
            ...(place?.ouch ? [place.ouch] : []),
            ...(p.says?.ouch ?? []),
            ...(night > 0.6 ? [DARK] : []),
            ...OUCH[0],
          ];
    say(p, lines[said++ % lines.length], time, 2.8);
    return p;
  }
  return null;
}

export function say(p: Person, line: Line, time: number, long = 4) {
  p.shout = line;
  p.until = time + long;
}

/** What somebody says next, when you talk to them. */
export function next(p: Person, time: number, built: boolean) {
  const { x, z } = p.m;
  const place = (p.says?.near ?? NEAR).find(
    (q) => Math.hypot(q.x - x, q.z - z) < q.r,
  );
  const all = [
    HELLO[p.name.length % HELLO.length],
    ...(built ? BUILT : []),
    ...(place?.lines ?? []),
    ...(p.says?.any ?? ANY),
  ];
  // The greeting comes once. After that everybody starts somewhere else.
  const i =
    p.line === 0 ? 0 : 1 + ((p.line + p.name.length) % (all.length - 1));
  p.line++;
  say(p, all[i], time, 5);
}
export const inTown = (x: number, z: number) =>
  Math.hypot((x - TOWN.x) / TOWN.rx, (z - TOWN.z) / TOWN.rz) < 1;
