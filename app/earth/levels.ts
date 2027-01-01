import { BED, MUSEUM } from "./campus";
import { FIELD } from "./field";
import type { Job } from "./jobs";
import type { Kind } from "../engine/machines";
import { CLIMBS, NOON, WISH } from "./sights";
import { RING } from "./land";
import { CARS, CLIMB, FURNACE, GAP, IRON, LOOP, TRACK } from "./works";

/**
 * One thing to do at a time. They follow each other, and each of them can also
 * be started from the menu, or with a link.
 */
export interface Level {
  id: string;
  icon: string;
  place: string;
  title: string;
  de: string;
  how: string;
  /** Where the light stands. */
  at: [x: number, z: number];
  /** Just above the floor, if there is a roof on top. */
  under?: number;
  /** The stop next to it. */
  start: string;
  /** Done as soon as you are this close, or as soon as this happens. */
  near?: number;
  when?: string;
  /** Several places, one after the other. The light goes ahead of you. */
  points?: Array<[x: number, z: number]>;
  /** How close you have to get to each of them, if 15 cells are too far. */
  within?: number;
  /** What the button says at each of them. Without it, being there will do. */
  verb?: string;
  /** What you sit in when it starts. */
  ride?: Kind;
  night?: boolean;
  /** Only if you choose it. It never comes by itself. */
  side?: boolean;
  /** Somebody pays for it, there is a clock, and it can go wrong. */
  job?: Job;
  after: string;
}
export const LEVELS: Level[] = [
  {
    id: "car",
    icon: "🚗",
    place: "Yard",
    title: "Get into the red car",
    de: "Steig in das rote Auto ein!",
    how: "It stands a few steps ahead of you.",
    at: [318, 183.5],
    start: "yard",
    when: "car",
    after: "It goes wherever you point.",
  },
  {
    id: "market",
    icon: "🏁",
    place: "Hauptmarkt",
    title: "Drive to the Hauptmarkt",
    de: "Fahr zum Hauptmarkt!",
    how: "Through the gate, and then straight on.",
    at: [456, 178],
    start: "yard",
    near: 14,
    after: "You are in the middle of the old town.",
  },
  {
    id: "wish",
    icon: "💍",
    place: "Schöner Brunnen",
    title: "Turn the golden ring",
    de: "Dreh den goldenen Ring!",
    how: "It hangs in the railing of the fountain. Get out and walk up to it.",
    at: [WISH.x, WISH.z],
    start: "market",
    when: "wish",
    after: "Don't tell anybody what you wished for.",
  },
  {
    id: "noon",
    icon: "🕛",
    place: "Frauenkirche",
    title: "Make the clock strike twelve",
    de: "Es ist zwölf Uhr!",
    how: "Stand in front of the church with the gable like stairs, and look up.",
    at: [467, NOON.z],
    start: "market",
    when: "noon",
    after: "The real clock is from 1509, and does this every day at noon.",
  },
  {
    id: "talk",
    icon: "💬",
    place: "Old town",
    title: "Ask somebody a question",
    de: "Frag jemanden etwas!",
    how: "Walk up to anybody. They live here and know their way around.",
    at: [452, 178],
    start: "market",
    when: "talk",
    after: "Now you know somebody here.",
  },
  {
    id: "castle",
    icon: "🏰",
    place: "Kaiserburg",
    title: "Climb the Sinwell Tower",
    de: "Steig auf den Turm!",
    how: "Up the hill behind the market. The door is on the right of the tower.",
    at: [CLIMBS[1].low[0], CLIMBS[1].low[2]],
    under: CLIMBS[1].low[1] + 2,
    start: "castle",
    when: "up the Sinwell Tower",
    after: "From up here the whole town is yours.",
  },
  {
    id: "steg",
    icon: "🌉",
    place: "Henkersteg",
    title: "Cross the Hangman's Bridge",
    de: "Geh über den Henkersteg!",
    how: "The wooden bridge with a roof, down at the river.",
    at: [416, 227],
    under: 45,
    start: "market",
    near: 3,
    after: "Only the hangman lived here. Everybody else kept away.",
  },
  {
    id: "fuerth",
    icon: "🗼",
    place: "Fürth",
    title: "Climb the town hall of Fürth",
    de: "Steig auf das Rathaus in Fürth!",
    how: "Out of the south gate, along the rails of the first railway in Germany.",
    at: [CLIMBS[0].low[0], CLIMBS[0].low[2]],
    under: CLIMBS[0].low[1] + 2,
    start: "fuerth",
    when: "up the tower",
    after: "Is this Fürth or Florence?",
  },
  {
    id: "museum",
    icon: "🏛️",
    place: "Museum",
    title: "Find the missing continent",
    de: "Welcher Kontinent fehlt?",
    how: "Read the sign next to the globe.",
    at: [MUSEUM.x + 18.5, MUSEUM.z + 4.5],
    under: MUSEUM.y + 3,
    start: "museum",
    when: "read",
    after: "Nobody in Nuremberg had heard of it yet.",
  },
  {
    id: "harvest",
    icon: "🥕",
    place: "Garlic land",
    title: "Find five plants for a soup",
    de: "Sammle fünf Pflanzen für die Suppe!",
    how: "The field is cut open like a page in a book. Read a sign, and take one of what grows there.",
    at: [FIELD.cut + 5, 285],
    under: FIELD.low + 2,
    start: "field",
    when: "pot",
    side: true,
    after: "Now cook it! The pot is up on the field.",
  },
  {
    id: "creature",
    icon: "🦎",
    place: "Erlangen",
    title: "Hurt it, and watch it heal",
    de: "Das Tier heilt sich selbst.",
    how: "Every cell of it runs the same small neural network, and knows only its neighbours. Dig a hole into the picture on the ground, step back, and wait.",
    at: [BED.x + BED.n / 2, BED.z + 6],
    start: "creature",
    when: "bite",
    side: true,
    after: "Nobody told it how. It learned that.",
  },
  {
    id: "build",
    icon: "🧱",
    place: "Yard",
    title: "Build something out of ten blocks",
    de: "Bau etwas!",
    how: "Dig first. What you carry is what you build with.",
    at: [306, 178],
    start: "yard",
    when: "built",
    after: "It stays there. This land is saved.",
  },
  {
    id: "plan",
    icon: "📣",
    place: "Old town",
    title: "Build what the neighbours wish for",
    de: "Was wünschen sich die Nachbarn?",
    how: "Look at a house, press Ask in the menu, and listen to everybody.",
    at: [436, 178],
    start: "market",
    when: "plan",
    after: "It is in the town's book now.",
  },
  {
    id: "ring",
    icon: "⚛️",
    place: "Under the meadow",
    title: "Close the ring below the meadow",
    de: "Der Ring ist fast 1,1 Kilometer lang.",
    how: "Take the borer, dive down to the lights, and follow them.",
    at: [RING.x + RING.r, RING.z],
    start: "yard",
    when: "ring",
    after: "Protons are on their way.",
  },
];

/** Nuremberg after dark. */
export const NIGHTS: Level[] = [
  {
    id: "lanterns",
    icon: "🏮",
    place: "Old town",
    title: "Light the five lanterns",
    de: "Mach das Licht an!",
    how: "Every lantern wakes up the windows around it. Follow the light through the old town.",
    at: [452, 183],
    points: [
      [452, 183],
      [470, 176],
      [438, 204],
      [438, 246],
      [474, 128],
    ],
    verb: "Light the lantern",
    start: "market",
    night: true,
    after: "The town is awake. Now look at it from up here.",
  },
  {
    id: "above",
    icon: "✨",
    place: "Kaiserburg",
    title: "See the lights from the tower",
    de: "Von oben ist die Stadt voller Lichter.",
    how: "Climb the Sinwell Tower once more, now that it is dark.",
    at: [CLIMBS[1].low[0], CLIMBS[1].low[2]],
    under: CLIMBS[1].low[1] + 2,
    start: "castle",
    when: "up the Sinwell Tower",
    night: true,
    after: "Every light is somebody who is still awake.",
  },
  {
    id: "river",
    icon: "🌉",
    place: "Pegnitz",
    title: "Find the lights in the river",
    de: "Die Lichter schwimmen im Fluss.",
    how: "Go down to the wooden bridge, and look at the water.",
    at: [416, 227],
    under: 45,
    start: "market",
    near: 5,
    night: true,
    after: "Good night, Nuremberg.",
  },
];

const mid = (a: number, b: number) => Math.round((a + b) / 2);
/** Industrial Bavaria. One thing leads to the next, like on a belt. */
export const SHIFTS: Level[] = [
  {
    id: "rails",
    icon: "🛤️",
    place: "Station",
    title: "Close the gap in the rails",
    de: "Das Gleis hat ein Loch!",
    how: "Four pieces are missing, and without the train nothing works here.",
    at: GAP[0],
    points: GAP,
    verb: "Lay a rail",
    when: "rails",
    start: "station",
    after: "The works wake up. Here comes the train!",
  },
  {
    id: "hop",
    icon: "🚂",
    place: "Station",
    title: "Jump onto the freight train",
    de: "Spring auf den Zug!",
    how: "It stops at every factory. Stand next to a wagon, and jump. Then stay on for a round.",
    at: [330, TRACK.z1 - 2],
    start: "halt",
    when: "hop",
    after: "Stay on. It goes to every factory.",
  },
  {
    id: "iron",
    icon: "🔥",
    place: "Ironworks",
    title: "Tap the furnace",
    de: "Vorsicht, heiß!",
    how: "In at the large door, up to the furnace, and open the hole.",
    at: [FURNACE.x + 3, IRON.z + 4],
    under: 46,
    start: "iron",
    when: "tap",
    night: true,
    after: "About 1,500 degrees. Every car starts like this.",
  },
  {
    id: "belt",
    icon: "🚙",
    place: "Car works",
    title: "Drive the new car off the belt",
    de: "Das neue Auto ist fertig!",
    how: "It stands at the end of the belt, right behind the door.",
    at: [CARS.x + 16.5, CARS.z + 24],
    under: 46,
    start: "cars",
    when: "new car",
    after: "Out of the door, and onto the Autobahn!",
  },
  {
    id: "lap",
    icon: "🏁",
    place: "Autobahn",
    title: "Drive once around everything",
    de: "Freie Fahrt!",
    how: "Three and a half kilometres. Stay on the right, and look out over the fields.",
    at: [mid(LOOP.x0, LOOP.x1) + 60, LOOP.z1 + 4],
    points: [
      [mid(LOOP.x0, LOOP.x1) + 60, LOOP.z1 + 4],
      [LOOP.x1 + 4, mid(LOOP.z0, LOOP.z1) + 60],
      [LOOP.x1 + 4, mid(LOOP.z0, LOOP.z1) - 60],
      [mid(LOOP.x0, LOOP.x1) + 90, LOOP.z0 - 4],
      [mid(LOOP.x0, LOOP.x1) - 90, LOOP.z0 - 4],
      [LOOP.x0 - 4, mid(LOOP.z0, LOOP.z1) - 60],
      [LOOP.x0 - 4, mid(LOOP.z0, LOOP.z1) + 60],
      [mid(LOOP.x0, LOOP.x1) - 20, LOOP.z1 + 4],
      [mid(LOOP.x0, LOOP.x1) + 60, LOOP.z1 + 4],
    ],
    start: "autobahn",
    ride: "car",
    night: false,
    after: "One lap. The road is yours now.",
  },
  {
    id: "pencil",
    icon: "✏️",
    place: "Pencil works",
    title: "Climb the blue pencil",
    de: "Der Bleistift ist höher als ein Haus.",
    how: "The one in the middle. From its balcony you see all of the works.",
    at: [CLIMB[0].from[0], CLIMB[0].from[2]],
    under: CLIMB[0].from[1] + 2,
    start: "pencils",
    when: "up the pencil",
    after: "Ore, steel, engines, cars. All of it at once.",
  },
];

/** In your own city, to find out what your hands can do there. */
export const SITES: Level[] = [
  {
    id: "place",
    icon: "🏠",
    place: "Everybody's city",
    title: "Build a house",
    de: "Bau ein Haus!",
    how: "Tap 🏗️ at the bottom, and then a house.",
    at: [294, 239],
    start: "middle",
    when: "placed",
    after: "It is on your map now.",
  },
  {
    id: "pull",
    icon: "✋",
    place: "Everybody's city",
    title: "Pull it somewhere else",
    de: "Zieh es an einen anderen Ort!",
    how: "Tap it, then pull. A second finger turns it.",
    at: [294, 239],
    start: "middle",
    when: "moved",
    after: "That works with every wall, in the old town too.",
  },
  {
    id: "lane",
    icon: "🛣️",
    place: "Everybody's city",
    title: "Draw a road to it",
    de: "Zeichne eine Straße!",
    how: "Tap 🛣️ and pull over the ground.",
    at: [294, 239],
    start: "middle",
    when: "road",
    after: "Now try the bulldozer on it.",
  },
];
