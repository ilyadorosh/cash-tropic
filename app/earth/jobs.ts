import type { Level } from "./levels";
import type { Line } from "./people";

/**
 * Work: somebody asks you for something, there is a clock, and it can go wrong.
 * It is still a goal like all the others, with a light and a way there. The
 * hotel and everybody in it are made up.
 */
export interface Job {
  who: Who;
  /** In euros. Whoever is early gets a tip. */
  pay: number;
  /** In seconds, from your first step. */
  limit: number;
  /** What can fall out or lose its nerves, and how many bumps that takes. */
  load?: { icon: string; n: number; bump: string; gone: string };
  says: Line;
  thanks: Line;
}
export type Who = keyof typeof WHO;
export const WHO = {
  wagner: { name: "Frau Wagner", what: "Reception", icon: "🛎️" },
  beck: { name: "Herr Beck", what: "Bakery", icon: "🥐" },
  tereza: { name: "Tereza", what: "Housekeeping", icon: "🧺" },
  kraus: { name: "Herr Kraus", what: "Lives above you", icon: "🚪" },
};
export type Mishap = "late" | "gone" | "wet";

type At = [x: number, z: number];
export const PLACE = {
  hotel: [474, 237] as At,
  station: [308, 184] as At,
  market: [446, 183] as At,
  castle: [473, 114] as At,
  fuerth: [500, 366] as At,
  museum: [341, 193] as At,
  tu: [316, 388] as At,
  erlangen: [230, 388] as At,
  garching: [154, 388] as At,
};
const NAMES: Record<keyof typeof PLACE, string> = {
  hotel: "Hotel",
  station: "Station",
  market: "Hauptmarkt",
  castle: "Castle",
  fuerth: "Fürth",
  museum: "Museum",
  tu: "University",
  erlangen: "Erlangen",
  garching: "Garching",
};
/** Near enough to count, in cells. A car needs a little more room. */
export const THERE = 7;

const job = (
  l: Omit<Level, "at" | "start" | "place"> & {
    start?: string;
    points: At[];
    job: Job;
  },
): Level => ({
  start: "hotel",
  place: "Hotel",
  ...l,
  at: l.points[l.points.length - 1],
});

const ROLLS = {
  icon: "🥐",
  n: 4,
  bump: "A few rolls hop out of the window.",
  gone: "The rolls lie on the street. The pigeons say thank you.",
};
/** The first days. They are cold in the beginning, and that is part of it. */
export const DAYS: Level[] = [
  job({
    id: "late",
    icon: "⏰",
    title: "Be at the hotel in time",
    de: "Sei pünktlich im Hotel!",
    how: "Your first shift. It starts whether you are there or not.",
    start: "yard",
    ride: "car",
    points: [PLACE.hotel],
    job: {
      who: "wagner",
      pay: 12,
      limit: 30,
      says: ["Ihre Schicht beginnt jetzt.", "Your shift starts now."],
      thanks: ["Sie sind da. Gut.", "You are here. Good."],
    },
    after: "That was almost a compliment.",
  }),
  job({
    id: "rolls",
    icon: "🥐",
    title: "Fetch the breakfast rolls",
    de: "Hol die Brötchen!",
    how: "From the Hauptmarkt, and back in one piece. You and the rolls.",
    ride: "car",
    points: [PLACE.market, PLACE.hotel],
    job: {
      who: "beck",
      pay: 18,
      limit: 30,
      load: ROLLS,
      says: ["Vorsicht, die sind noch warm!", "Careful, they are still warm!"],
      thanks: [
        "Oh. Die sind ja noch ganz.",
        "Oh. They are still in one piece.",
      ],
    },
    after: "Somebody takes two, and says nothing.",
  }),
  job({
    id: "guest",
    icon: "🧳",
    title: "Fetch a guest from the station",
    de: "Hol einen Gast vom Bahnhof ab!",
    how: "They have been on trains since yesterday. They don't like bumps.",
    ride: "car",
    points: [PLACE.station, PLACE.hotel],
    job: {
      who: "wagner",
      pay: 30,
      limit: 56,
      load: {
        icon: "🙂",
        n: 4,
        bump: "Your guest holds on to the door.",
        gone: "Your guest gets out, and walks.",
      },
      says: [
        "Fahren Sie bitte langsam. Aber schnell.",
        "Please drive slowly. But fast.",
      ],
      thanks: ["So fährt man hier also.", "So that is how they drive here."],
    },
    after: "They leave a tip, and a book in a language nobody here reads.",
  }),
  job({
    id: "keys",
    icon: "🔑",
    title: "Look for Herr Kraus's keys",
    de: "Such die Schlüssel!",
    how: "He lives above you. In a year all he has said was Grüß Gott.",
    ride: "foot",
    points: [[456, 228] as At, [437, 229] as At, [437, 205] as At, PLACE.hotel],
    job: {
      who: "kraus",
      pay: 0,
      limit: 45,
      says: [
        "Meine Schlüssel. Irgendwo am Fluss.",
        "My keys. Somewhere by the river.",
      ],
      thanks: ["Hm. Danke.", "Hm. Thank you."],
    },
    after: "No money. But he holds the door open for you.",
  }),
  job({
    id: "sheets",
    icon: "🧺",
    title: "Bring the clean sheets from Fürth",
    de: "Hol die Wäsche aus Fürth!",
    how: "Forty beds, and all of them are waiting.",
    ride: "car",
    points: [PLACE.fuerth, PLACE.hotel],
    job: {
      who: "tereza",
      pay: 34,
      limit: 34,
      load: {
        icon: "🧺",
        n: 3,
        bump: "A pillowcase flies over the Pegnitz.",
        gone: "The sheets are on the road. They were white.",
      },
      says: [
        "Kein Laken, kein Bett. Kein Bett, kein Gast!",
        "No sheet, no bed. No bed, no guest!",
      ],
      thanks: [
        "Super! Komm, wir trinken einen Kaffee.",
        "Great! Come on, let's have a coffee.",
      ],
    },
    after:
      "The first person here who asks how you are, and waits for an answer.",
  }),
  job({
    id: "last",
    icon: "🌙",
    title: "Drive the last guest home",
    de: "Fahr den letzten Gast nach Hause!",
    how: "To Erlangen. They are asleep before you turn the key.",
    ride: "car",
    night: true,
    points: [PLACE.erlangen],
    job: {
      who: "wagner",
      pay: 45,
      limit: 42,
      load: {
        icon: "💤",
        n: 3,
        bump: "Your guest mumbles something.",
        gone: "Your guest is wide awake now, and tells you so.",
      },
      says: [
        "Die letzte Bahn ist weg. Der Gast ist noch da.",
        "The last train has gone. The guest is still here.",
      ],
      thanks: [
        "Danke. Ich heiße Renate. Sag ruhig du.",
        "Thank you. I'm Renate. Just say du.",
      ],
    },
    after: "From Sie to du. In German that is a door that opens.",
  }),
  job({
    id: "dinner",
    icon: "🍲",
    title: "Be there for dinner",
    de: "Komm zum Abendessen!",
    how: "Herr Kraus has cooked. Bring apples from the Hauptmarkt.",
    ride: "foot",
    night: true,
    points: [PLACE.market, PLACE.hotel],
    job: {
      who: "kraus",
      pay: 0,
      limit: 60,
      says: ["Um sieben. Und bring Äpfel mit.", "At seven. And bring apples."],
      thanks: [
        "Setz dich. Die Suppe wird kalt.",
        "Sit down. The soup is getting cold.",
      ],
    },
    after: "You came here on your own. Tonight there are three of you.",
  }),
];

const LOADS: Array<{
  title: string;
  de: string;
  icon: string;
  who: Who;
  more: number;
  load: NonNullable<Job["load"]>;
  says: Line;
}> = [
  {
    title: "Rolls from",
    de: "Hol Brötchen!",
    icon: "🥐",
    who: "beck",
    more: 1,
    load: ROLLS,
    says: ["Noch warm. Beeil dich!", "Still warm. Hurry up!"],
  },
  {
    title: "A cake from",
    de: "Hol die Torte!",
    icon: "🎂",
    who: "beck",
    more: 1.7,
    load: {
      icon: "🎂",
      n: 1,
      bump: "",
      gone: "It is a very flat cake now.",
    },
    says: [
      "Eine Torte. Kein Stoß, bitte!",
      "A cake. Not a single bump, please!",
    ],
  },
  {
    title: "A guest from",
    de: "Hol einen Gast ab!",
    icon: "🧳",
    who: "wagner",
    more: 1.2,
    load: {
      icon: "🙂",
      n: 3,
      bump: "Your guest looks for the seat belt.",
      gone: "Your guest would rather walk.",
    },
    says: ["Da wartet jemand auf dich.", "Somebody is waiting for you there."],
  },
  {
    title: "Laundry from",
    de: "Hol die Wäsche!",
    icon: "🧺",
    who: "tereza",
    more: 1.1,
    load: {
      icon: "🧺",
      n: 3,
      bump: "A towel stays behind.",
      gone: "All of it has to be washed again.",
    },
    says: [
      "Schon wieder alles weg! Hilfst du mir?",
      "All gone again! Can you help me?",
    ],
  },
];
/** How long a careful driver needs for it, more or less. */
const takes = (a: At, b: At) =>
  4 + Math.hypot(a[0] - b[0], a[1] - b[1]) * 0.052;
/**
 * And then there is always more to do. Each shift is a little tighter than the
 * last one, and pays a little better.
 */
export function shift(n: number, roll = Math.random): Level {
  const far = Object.keys(PLACE).filter((k) => k !== "hotel") as Array<
    keyof typeof PLACE
  >;
  const to = far[Math.floor(roll() * far.length)];
  const what = LOADS[Math.floor(roll() * LOADS.length)];
  const time = takes(PLACE.hotel, PLACE[to]) * 2;
  const tight = Math.max(1.3, 2 - n * 0.05);
  return job({
    id: `shift-${n}`,
    icon: what.icon,
    title: `${what.title} ${NAMES[to]}`,
    de: what.de,
    how: `Shift ${n + 1}. There and back, and the clock is a little tighter every time.`,
    ride: "car",
    points: [PLACE[to], PLACE.hotel],
    job: {
      who: what.who,
      pay: Math.round((8 + time * 0.7) * what.more * (1 + n * 0.04)),
      limit: Math.round(time * tight),
      load: what.load,
      says: what.says,
      thanks: ["Danke dir!", "Thank you!"],
    },
    after: "The next one is waiting already.",
  });
}

/** What you get in the end: a tip for time to spare, and for a clean job. */
export function paid(j: Job, left: number, hits: number) {
  const tip = j.pay
    ? Math.round(
        j.pay *
          (0.6 * Math.max(0, left / j.limit) + (j.load && !hits ? 0.2 : 0)),
      )
    : 0;
  return { pay: j.pay, tip };
}
/** The tow truck isn't free. But nobody takes what you don't have. */
export const TOW = 8;
export const WHY: Record<Mishap, { title: string; text: string }> = {
  late: { title: "Too late", text: "The clock was faster than you." },
  gone: { title: "Broken on the way", text: "" },
  wet: {
    title: "The car is in the water",
    text: "The tow truck is on its way, and it isn't cheap.",
  },
};
