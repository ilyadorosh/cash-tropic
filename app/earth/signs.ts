import { BED, CAMPUS, HALL, MUSEUM, TOWER } from "./campus";

/** Something to read. German first, simple enough for the first weeks. */
export interface Sign {
  x: number;
  y: number;
  z: number;
  title: string;
  de: string;
  en: string;
  more?: string;
  links?: Array<[name: string, url: string]>;
  /** Written by somebody who plays here. */
  own?: boolean;
  /** This one tells what the town has built together. */
  book?: boolean;
}

const at = (x: number, z: number) => ({
  x: MUSEUM.x + x + 0.5,
  y: MUSEUM.y,
  z: MUSEUM.z + z + 0.5,
});
const on = (x: number, z: number) => ({ x, y: CAMPUS.y, z });
const wiki = (page: string) => `https://en.wikipedia.org/wiki/${page}`;

export const SIGNS: Sign[] = [
  {
    ...at(18, 4),
    title: "The earth apple",
    de: "Der Globus ist sehr alt. Amerika fehlt.",
    en: "The globe is very old. America is missing.",
    more: "Martin Behaim had it made in Nuremberg around 1492. It is the oldest globe of the Earth that still exists. Columbus was not back yet, so between Europe and Asia there is only sea. The real one is 51 cm wide and stands in the Germanisches Nationalmuseum.",
    links: [["Erdapfel", wiki("Erdapfel")]],
  },
  {
    ...at(9, 5),
    title: "Money that isn't money",
    de: "Das ist kein Geld. Man rechnet damit.",
    en: "This is not money. You do sums with it.",
    more: "Rechenpfennige were tokens for doing accounts on a table. In the 16th century the Krauwinckel family made them in Nuremberg, and sold them as far as France and the Netherlands. They were not coins. They only helped people agree on a number.",
    links: [["A token by Hans Krauwinckel", "https://en.numista.com/67251"]],
  },
  {
    ...at(18, 15),
    title: "The eagle",
    de: "Der Zug fährt nach Fürth. Er ist nicht schnell.",
    en: "The train goes to Fürth. It is not fast.",
    more: "On 7 December 1835 the Adler made its first official run, six kilometres from Nuremberg to Fürth. Robert Stephenson's works in Newcastle had built it. The line is mostly counted as Germany's first railway.",
    links: [
      ["DB Museum", "https://dbmuseum.de/en/nuremberg/vehicles/the-adler"],
    ],
  },
  {
    ...at(9, 16),
    title: "A rhinoceros, from hearsay",
    de: "Dürer hat das Tier nie gesehen.",
    en: "Dürer never saw the animal.",
    more: "In 1515 a rhinoceros arrived in Lisbon. In Nuremberg, Albrecht Dürer had a letter about it and somebody's sketch. He gave it plates like armour and a second horn on its back. Good to remember whenever somebody, or something, describes the world from texts alone.",
    links: [["Dürer's Rhinoceros", wiki("D%C3%BCrer%27s_Rhinoceros")]],
  },
  {
    ...at(9, 28),
    title: "Time for the pocket",
    de: "Wie spät ist es? Zehn nach zehn.",
    en: "What time is it? Ten past ten.",
    more: "Peter Henlein, a locksmith in Nuremberg, was known for clocks small enough to carry, soon after 1500. Which of the old ones is really his, nobody can say for sure: on the famous one, the signature was added later.",
    links: [["Peter Henlein", wiki("Peter_Henlein")]],
  },
  {
    ...at(18, 28),
    title: "How it was",
    de: "Hier war alles kaputt. Die Menschen haben es wieder aufgebaut.",
    en: "Everything here was broken. People built it up again.",
    more: "On 2 January 1945 bombs destroyed most of Nuremberg's old town, and more than 1,800 people died. It was the war that Germany had begun. Afterwards the old town came back along its old streets, simpler than before. Dresden's Frauenkirche was consecrated again in 2005, with many of its own old stones. Frankfurt finished its new old town in 2018. The town outside is a dream of all three, not a copy.",
    links: [
      ["Nuremberg", wiki("Bombing_of_Nuremberg_in_World_War_II")],
      ["Dresden", "https://www.dresden.de/en/05/035/reconstruction.php"],
      ["Frankfurt", wiki("New_Frankfurt_Old_Town")],
    ],
  },
  {
    ...at(13, 15),
    title: "This place is yours",
    de: "Der Platz ist leer. Was zeigst du uns?",
    en: "The place is empty. What will you show us?",
    more: "Build something on it, then write a sign for it. Friends who come here can read it.",
  },
  {
    ...at(13, 26),
    title: "The town's book",
    de: "Das haben wir zusammen gebaut.",
    en: "This is what we built together.",
    book: true,
  },
  {
    ...on(HALL.x + 27, HALL.z + HALL.d + 4),
    title: "Garching",
    de: "Hier lernt man Mathematik. Und man rutscht.",
    en: "People learn mathematics here. And they slide.",
    more: "In the mathematics and informatics building of the Technical University of Munich, two slides swing down from 13 metres, a work by Brunner/Ritz. Their shape is a formula: z = y = h·x²/d². Go in, take the platform, and test it. A small model by a fan, nothing official.",
    links: [
      [
        "Parabola slide, TUM",
        "https://www.cit.tum.de/en/cit/school/locations/parabola-slide/",
      ],
    ],
  },
  {
    ...on(153.5, 399.5),
    title: "The atomic egg",
    de: "Das Ei schläft.",
    en: "The egg is asleep.",
    more: "Garching's first research reactor started on 31 October 1957 and was switched off on 28 July 2000. Gerhard Weber designed the dome. Today it is a listed building.",
    links: [
      [
        "From the atomic egg to FRM II",
        "https://www.frm2.tum.de/frm2/ueber-uns/vom-atom-ei-zum-frm-ii",
      ],
    ],
  },
  {
    ...on(TOWER.x + 11.5, TOWER.z + TOWER.n + 4),
    title: "Erlangen",
    de: "Wo ist die Informatik? Im blauen Hochhaus.",
    en: "Where is computer science? In the blue tower.",
    more: "The way to it is still explained like this: look out for the blue tower. The square in front is called Roter Platz, red square. Take the lift to the roof, and look south. A small model by a fan, nothing official.",
    links: [["The way there", "https://www.ps.tf.fau.de/lehrstuhl/anfahrt"]],
  },
  {
    ...on(256.5, 382.5),
    title: "Small music",
    de: "Die Musik ist klein. Sie passt in jede Tasche.",
    en: "The music is small. It fits in every pocket.",
    more: "In Erlangen, the university and the Fraunhofer Institute learned to make music files small. On 14 July 1995 they chose the ending .mp3. One of the hardest tests was a song without instruments: Tom's Diner, by Suzanne Vega.",
    links: [
      ["The mp3 history", "https://www.mp3-history.com/en/timeline.html"],
    ],
  },
  {
    ...on(270.5, 361.5),
    title: "Left is like right",
    de: "Links ist wie rechts. Nichts geht verloren.",
    en: "Left is like right. Nothing gets lost.",
    more: "Emmy Noether was born in Erlangen in 1882 and got her doctorate here in 1907. In 1918, in Göttingen, she published the theorem that ties symmetry to conservation: because the laws of physics are the same tomorrow as today, energy is neither made nor lost. On this land it is matter that is neither made nor lost.",
    links: [["Emmy Noether", wiki("Emmy_Noether")]],
  },
  {
    ...on(306.5, 378.5),
    title: "Nuremberg",
    de: "Das Haus ist neu und aus Holz.",
    en: "The house is new, and made of wood.",
    more: "The University of Technology Nuremberg is so young that most of it is still being built. Its first house, Cube One, opened in October 2024: timber, many windows, and plants that climb. The frame next door is yours to finish. A small model by a fan, nothing official.",
    links: [["The campus, UTN", "https://www.utn.de/en/about-us/campus/"]],
  },
  {
    ...on(BED.x + BED.n / 2 + 0.5, BED.z - 3),
    title: "A rule nobody wrote",
    de: "Das Tier wächst. Mach ein Loch! Es wird wieder gesund.",
    en: "The creature grows. Make a hole! It heals.",
    more: "Sand falls here because somebody wrote down how. This follows a rule that was learned: every cell looks at its eight neighbours and asks one small neural network what to do. No cell knows the whole picture. Dig into it and watch. It is the network of our own page /nca, after an idea from 2020.",
    links: [
      ["The network", "/nca"],
      [
        "Growing Neural Cellular Automata",
        "https://distill.pub/2020/growing-ca",
      ],
    ],
  },
  {
    ...on(288.5, 396.5),
    title: "Free land",
    de: "Hier fehlt noch etwas. Was?",
    en: "Something is still missing here. What?",
    more: "This lawn belongs to nobody. Ask the people here what they need, and build the institute that isn't there yet.",
  },
];

/** Where the U-Bahn stops. The driver is a computer, as on Nuremberg's U3. */
export interface Stop {
  id: string;
  name: string;
  icon: string;
  x: number;
  z: number;
  /** Where you look when you come up the stairs. */
  yaw: number;
  /** Where it is on the map, if that is somewhere else. */
  pin?: [number, number];
}
export const STOPS: Stop[] = [
  { id: "yard", name: "Yard", icon: "🚧", x: 304, z: 189, yaw: 1.5 },
  { id: "museum", name: "Museum", icon: "🏛️", x: 341.5, z: 190, yaw: 0 },
  { id: "market", name: "Market", icon: "⛲", x: 452, z: 178, yaw: 2.7 },
  { id: "castle", name: "Castle", icon: "🏰", x: 474, z: 126, yaw: 3.14 },
  { id: "village", name: "Village", icon: "🏡", x: 218, z: 221, yaw: 0.9 },
  {
    id: "garching",
    name: "Garching",
    icon: "🛝",
    x: 154,
    z: 384,
    yaw: 3.14,
    pin: [154, 362],
  },
  {
    id: "erlangen",
    name: "Erlangen",
    icon: "🏢",
    x: 233,
    z: 385,
    yaw: 3.14,
    pin: [234, 354],
  },
  {
    id: "creature",
    name: "Creature",
    icon: "🦎",
    x: 226,
    z: 383,
    yaw: 0,
    pin: [226, 424],
  },
  {
    id: "nuremberg",
    name: "Nuremberg",
    icon: "🌿",
    x: 316,
    z: 386,
    yaw: 3.7,
    pin: [304, 364],
  },
];
