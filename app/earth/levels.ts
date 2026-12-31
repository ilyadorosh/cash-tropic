import { BED, MUSEUM } from "./campus";
import { CLIMBS, NOON, WISH } from "./sights";
import { RING } from "./land";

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
    id: "creature",
    icon: "🦎",
    place: "Erlangen",
    title: "Take a bite out of the creature",
    de: "Das Tier heilt sich selbst.",
    how: "Dig a hole into it, and wait a moment.",
    at: [BED.x + BED.n / 2, BED.z + 6],
    start: "creature",
    when: "bite",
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
