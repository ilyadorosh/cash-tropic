import { run, start, type Hands, type Machine, wrap } from "./machines";
import { type Earth, inside, ROAD } from "./matter";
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
}
export type Line = readonly [german: string, english: string];

const NAMES = [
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
const COATS: Array<[number, number, number]> = [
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
const NEAR: Array<{ x: number; z: number; r: number; lines: Line[] }> = [
  {
    ...CASTLE,
    r: 36,
    lines: [
      ["Von oben siehst du alles.", "From up there you see everything."],
      ["Die Burg steht auf einem Felsen.", "The castle stands on a rock."],
      ["Der Turm ist hoch.", "The tower is high."],
    ],
  },
  {
    ...MARKET,
    r: 32,
    lines: [
      ["Das Wasser im Brunnen ist kalt.", "The water in the fountain is cold."],
      ["Drei Äpfel, bitte.", "Three apples, please."],
      ["Die Kirche hat zwei Türme.", "The church has two towers."],
      ["Was kostet das?", "How much is that?"],
    ],
  },
];
export const FELL: Line[] = [
  ["Oh! Was machst du da?", "Oh! What are you doing there?"],
  ["Bauen wir es wieder auf?", "Shall we build it up again?"],
  ["Alles gut. Niemand war zu Hause.", "All is well. Nobody was at home."],
  ["Jetzt ist hier Platz. Wofür?", "Now there is room here. What for?"],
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

const WAYS = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;
const QUIET: Hands = { gas: 0, steer: 0, lift: 0, dig: false, dump: false };

/** Everybody starts on a street, near the market first. */
export function settle(e: Earth, many = 36): Person[] {
  const list: Person[] = [];
  for (let i = 0; i < many * 30 && list.length < many; i++) {
    // Spread like the seeds of a sunflower.
    const r = Math.sqrt((i + 1) / (many * 12)) * 95;
    const x = Math.floor(MARKET.x - 12 + Math.cos(i * 2.39996) * r);
    const z = Math.floor(MARKET.z + Math.sin(i * 2.39996) * r);
    if (!inside(x, 0, z)) continue;
    const y = e.top(x, z);
    if (e.get(x, y - 1, z) !== ROAD) continue;
    if (list.some((p) => Math.hypot(p.m.x - x, p.m.z - z) < 7)) continue;
    const m = start("foot", x + 0.5, z + 0.5, e);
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
  return list;
}

/** Could somebody walk on from here, in this direction? */
function clear(e: Earth, m: Machine, way: number) {
  const [dx, dz] = WAYS[way];
  let { y } = m;
  for (let far = 0.8; far < 3; far += 1) {
    const x = Math.floor(m.x + dx * far);
    const z = Math.floor(m.z + dz * far);
    const top = e.top(x, z, y + 2);
    if (Math.abs(top - y) > 1.2 || e.solid(x, y + 2, z)) return false;
    if (e.get(x, top - 1, z) !== ROAD) return false;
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
    if (far > 150) continue;
    let go: [number, number] = [0, 0];
    const wide = you.kind === "wheel" ? 16 : 7;
    if (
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
    } else if (you.kind === "foot" && far < 2.6) {
      // They stop and look at you.
      m.yaw += wrap(Math.atan2(-dx, -dz) - m.yaw) * 0.12;
    } else if (p.rest > 0) p.rest -= dt;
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
    run(m, e, { ...QUIET, go }, dt);
  }
}

export function say(p: Person, line: Line, time: number, long = 4) {
  p.shout = line;
  p.until = time + long;
}

/** What somebody says next, when you talk to them. */
export function next(p: Person, time: number, built: boolean) {
  const { x, z } = p.m;
  const place = NEAR.find((q) => Math.hypot(q.x - x, q.z - z) < q.r);
  const all = [
    HELLO[p.name.length % HELLO.length],
    ...(built ? BUILT : []),
    ...(place?.lines ?? []),
    ...ANY,
  ];
  // The greeting comes once. After that everybody starts somewhere else.
  const i =
    p.line === 0 ? 0 : 1 + ((p.line + p.name.length) % (all.length - 1));
  p.line++;
  say(p, all[i], time, 5);
}
export const inTown = (x: number, z: number) =>
  Math.hypot((x - TOWN.x) / TOWN.rx, (z - TOWN.z) / TOWN.rz) < 1;
