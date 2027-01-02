import { type Ride, RIDES } from "./campus";
import {
  labels,
  open,
  places,
  shape as drawn,
  slot,
  STATION as PLATFORM,
} from "./city";
import { DAYS } from "./jobs";
import { land as repo } from "./repo";
import * as den from "./room";
import { shape as valley } from "./land";
import { type Level, LEVELS, NIGHTS, SHIFTS, SITES } from "./levels";
import type { Bend } from "../engine/light";
import type { Kind } from "../engine/machines";
import type { Earth } from "../engine/matter";
import type { Home, Voices } from "./people";
import { CLIMBS } from "./sights";
import { type Sign, SIGNS, type Stop, STOPS } from "./signs";
import {
  CARS,
  CLIMB,
  CROSS,
  ENGINES,
  FURNACE,
  G,
  IRON,
  LOOP,
  PENCILS,
  shape as plain,
  STATION,
  TOYS,
  TRACK,
} from "./works";

/** A place that has a name. You see it for a moment when you get there. */
export interface Area {
  name: string;
  x: number;
  z: number;
  r: number;
  /** Then it is not round: this far north and south, and r to the sides. */
  d?: number;
}
/** A name that floats over something, and from how far away you can read it. */
export interface Tag {
  text: string;
  x: number;
  y: number;
  z: number;
  far?: number;
}
/** Somewhere to knock. */
export interface Door {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
}
export type Way = Ride & { done?: string };
/** Ground to walk on, and whatever stands and lives there. */
export interface Land {
  id: "town" | "works" | "city" | "repo" | "room";
  shape(e: Earth): void;
  /** Some have to be fetched. Says if what is kept here still belongs to it. */
  open?(): Promise<{ same: boolean }>;
  /** The name it is kept under, if that is not its own. */
  slot?(): string;
  tags?(): Tag[];
  /** How long one cell is. In most lands it is 2 m. */
  cell?: [long: number, unit: string];
  /** What opens when you knock at a door, or tap on a wall. */
  doors?(): Door[];
  wall?(x: number, y: number, z: number): string | null;
  /** Where to stand for this door. */
  way?(id: string): Omit<Stop, "name" | "icon"> | null;
  /** What there is to do, if that depends on what was fetched. */
  levels?(): Level[];
  stops: Stop[];
  signs: Sign[];
  areas: Area[];
  /** Everything that lifts you up, or lets you slide down. */
  ways: Way[];
  homes?: Home[];
  voices?: Voices;
  fleet: Array<[Kind, x: number, z: number, yaw: number]>;
  begin: { x: number; z: number; yaw: number };
  /** Where the S-Bahn stops. */
  station: { x: number; z: number };
  /** Where you stand when you get off, and what you see first. */
  arrive: { x: number; z: number; yaw: number };
  /** How high the country goes on behind the edge, or 0. */
  far: number;
  /** A road that goes all around. */
  ring?: Bend;
  rail?: Bend;
}
/** Cells count from their corner, the middle of a line is half a cell on. */
const bend = (l: typeof LOOP): Bend => [
  (l.x0 + l.x1 + 1) / 2,
  (l.z0 + l.z1 + 1) / 2,
  (l.x1 - l.x0) / 2,
  (l.z1 - l.z0) / 2,
  l.r,
];

const town: Land = {
  id: "town",
  shape: (e) => valley(e),
  stops: STOPS,
  signs: SIGNS,
  areas: [
    { name: "Kaiserburg", x: 470, z: 97, r: 30 },
    { name: "Hauptmarkt", x: 460, z: 168, r: 36 },
    { name: "St. Lorenz", x: 446, z: 250, r: 24 },
    { name: "Fürth", x: 506, z: 360, r: 60 },
    { name: "Museum", x: 341, z: 214, r: 26 },
    { name: "Knoblauchsland", x: 352, z: 284, r: 24, d: 44 },
    { name: "Garching", x: 150, z: 388, r: 44 },
    { name: "Erlangen", x: 226, z: 396, r: 34 },
    { name: "Technische Universität", x: 312, z: 392, r: 40 },
    { name: "Village", x: 246, z: 238, r: 46 },
    { name: "The Yard", x: 306, z: 192, r: 36 },
  ],
  ways: [
    ...RIDES,
    ...CLIMBS.flatMap(({ low, high, name }) => [
      { label: `Climb ${name}`, from: low, to: high, done: `up ${name}` },
      { label: "Climb down", from: high, to: low },
    ]),
  ],
  fleet: [
    ["car", 318, 183.5, Math.PI / 2],
    ["drone", 313, 178, 1.6],
    ["wheel", 282, 206, 2.2],
    ["dozer", 300, 220, 1.2],
    ["borer", 270, 186, -1.8],
    ["lifter", 322, 168, 1.4],
    // Parked in the streets, and yours to take.
    ["car", 398, 150, 0],
    ["car", 440, 184.6, Math.PI / 2],
    ["car", 472, 176, Math.PI],
    ["car", 455, 143, -Math.PI / 2],
  ],
  // Towards the red car.
  begin: { x: 304, z: 189, yaw: 1.95 },
  station: { x: 298, z: 177.4 },
  arrive: { x: 298, z: 178.9, yaw: 1.95 },
  far: 0,
};

const wiki = (page: string) => `https://en.wikipedia.org/wiki/${page}`;
const works: Land = {
  id: "works",
  shape: plain,
  stops: [
    { id: "station", name: "Station", icon: "🚉", x: 300, z: 388, yaw: -2.7 },
    { id: "halt", name: "Freight train", icon: "🚂", x: 330, z: 366, yaw: 0.2 },
    { id: "iron", name: "Ironworks", icon: "🔥", x: 296, z: 170, yaw: -1.57 },
    {
      id: "engines",
      name: "Engine works",
      icon: "⚙️",
      x: 304,
      z: 146,
      yaw: 1.57,
    },
    { id: "cars", name: "Car works", icon: "🚙", x: 406, z: 230, yaw: 0 },
    { id: "pencils", name: "Pencils", icon: "✏️", x: 344, z: 346, yaw: 3.14 },
    { id: "toys", name: "Toys", icon: "🧸", x: 238, z: 294, yaw: 3.14 },
    { id: "harbour", name: "Harbour", icon: "🚢", x: 170, z: 316, yaw: -2 },
    {
      id: "autobahn",
      name: "Autobahn",
      icon: "🏁",
      x: 311,
      z: LOOP.z1 + 4,
      yaw: 1.57,
    },
  ],
  signs: [
    {
      x: 292.5,
      y: G,
      z: 162.5,
      title: "The last furnace",
      de: "Hier wird aus Stein Eisen.",
      en: "Here stone turns into iron.",
      more: "Bavaria had real blast furnaces too. The last one stood in Sulzbach-Rosenberg, east of Nuremberg. More than 9,000 people worked at the Maxhütte in its best years. On 24 September 2002 it made its last steel.",
      links: [
        [
          "Pictures of the Maxhütte",
          "https://www.raoul-kieffer.net/Maxh%C3%BCtte-(Sulzbach-Rosenberg)",
        ],
      ],
    },
    {
      x: 310.5,
      y: G,
      z: 138.5,
      title: "Diesel's engine",
      de: "Dieser Motor braucht keine Zündkerze.",
      en: "This engine needs no spark plug.",
      more: "In February 1897, in Augsburg, Rudolf Diesel's engine turned 26 percent of its fuel into work. A good steam engine of that time managed about 10. It had taken him four years of trying.",
      links: [["Rudolf Diesel", wiki("Rudolf_Diesel")]],
    },
    {
      x: 340.5,
      y: G,
      z: 330.5,
      title: "A forbidden pencil",
      de: "Friedrich darf keine Bleistifte machen. Er macht sie trotzdem.",
      en: "Friedrich is not allowed to make pencils. He makes them anyway.",
      more: "In 1662 the council of Nuremberg told Friedrich Staedtler to stop. The joiners wanted the trade for themselves. He went on, and so did others. In 1731 the pencil makers of Nuremberg got their own rules, and pencils from here still go all over the world.",
      links: [["Staedtler", wiki("Staedtler")]],
    },
    {
      x: 230.5,
      y: G,
      z: 288.5,
      title: "Toys from Nuremberg",
      de: "Das Spielzeug ist aus Blech.",
      en: "The toys are made of tin.",
      more: "Around 1900 Nuremberg was the centre of tin toys: trains, steamers, whole little stations. The largest maker was the company of the brothers Ignaz and Adolf Bing. By 1914 about 5,000 people worked there. The Toy Museum in the old town still shows what they made.",
      links: [["Bing", wiki("Bing_(company)")]],
    },
    {
      x: 174.5,
      y: G,
      z: 336.5,
      title: "From the North Sea to the Black Sea",
      de: "Das Schiff kommt vom Rhein.",
      en: "The ship comes from the Rhine.",
      more: "The canal between the Main and the Danube is 171 kilometres long. It reached Nuremberg in 1972, and the Danube on 25 September 1992. Since then a ship can cross all of Europe.",
      links: [["The canal", wiki("Rhine%E2%80%93Main%E2%80%93Danube_Canal")]],
    },
    {
      x: 292.5,
      y: G,
      z: 208.5,
      title: "Those who had no choice",
      de: "Tausende Menschen mussten hier arbeiten.",
      en: "Thousands of people were forced to work here.",
      more: "During the Second World War, factories in Nuremberg ran on forced labour. Prisoners of war and people taken from their homes had to work here, many of them from the Soviet Union and Poland. Thousands died in this city. At Plärrer in Nuremberg the memorial Transit remembers them.",
      links: [
        [
          "Transit, bpb.de",
          "https://www.bpb.de/themen/holocaust/erinnerungsorte/503444/transit-mahnmal-fuer-zwangsarbeiter/",
        ],
      ],
    },
  ],
  areas: [
    { name: "Ironworks", x: IRON.x + 50, z: IRON.z + 10, r: 56 },
    { name: "Engine Works", x: ENGINES.x + 56, z: ENGINES.z + 54, r: 54 },
    { name: "Car Works", x: CARS.x + 64, z: CARS.z + 50, r: 60 },
    { name: "Pencil Works", x: PENCILS.x, z: PENCILS.z - 22, r: 34 },
    { name: "Toy Works", x: TOYS.x, z: TOYS.z, r: 34 },
    { name: "Harbour", x: 148, z: 302, r: 34 },
    { name: "Village", x: 212, z: 402, r: 40 },
    { name: "Station", x: STATION.x, z: STATION.z + 2, r: 32 },
    { name: "Autobahn", x: 300, z: LOOP.z1, r: 14 },
    { name: "Autobahn", x: LOOP.x1, z: 220, r: 14 },
    { name: "Autobahn", x: LOOP.x0, z: 220, r: 14 },
  ],
  ways: CLIMB,
  homes: [
    { x: STATION.x - 2, z: STATION.z + 2, many: 7, wide: 40, y: 0 },
    { x: CROSS.x, z: CROSS.z, many: 16, wide: 95, y: 0 },
    { x: PENCILS.x, z: PENCILS.z + 6, many: 5, wide: 26, y: 0 },
    { x: TOYS.x + 4, z: TOYS.z + 14, many: 5, wide: 34, y: 0 },
    { x: 216, z: 401, many: 5, wide: 42, y: 0 },
  ],
  voices: {
    any: [
      ["Ich habe heute Frühschicht.", "I am on the early shift today."],
      ["Der Zug kommt gleich.", "The train will be here in a moment."],
      ["Hier ist es laut!", "It is loud here!"],
      ["Um zwölf Uhr gehen wir essen.", "At twelve we go and eat."],
      ["Mein Kollege kommt aus Lwiw.", "My colleague comes from Lviv."],
      ["Wo ist mein Helm?", "Where is my helmet?"],
      ["Das Schiff bringt Erz.", "The ship brings ore."],
      ["Morgen habe ich frei.", "Tomorrow I have the day off."],
    ],
    ouch: [
      ["Zum Glück habe ich einen Helm.", "Luckily I have a helmet."],
      ["Augen auf, hier fahren Züge!", "Eyes open, trains run here!"],
    ],
    near: [
      {
        x: FURNACE.x + 40,
        z: FURNACE.z + 50,
        r: 70,
        lines: [
          ["Vorsicht, heiß!", "Careful, hot!"],
          [
            "Aus Erz wird Eisen. Aus Eisen wird Stahl.",
            "Ore becomes iron. Iron becomes steel.",
          ],
          ["Der Ofen geht nie aus.", "The furnace never goes out."],
        ],
      },
      {
        x: CARS.x + 60,
        z: CARS.z,
        r: 60,
        lines: [
          ["Das nächste Auto ist rot.", "The next car is red."],
          ["Jede Minute ist ein Auto fertig.", "Every minute a car is done."],
          ["Hast du einen Führerschein?", "Do you have a driving licence?"],
        ],
      },
      {
        x: PENCILS.x,
        z: PENCILS.z,
        r: 34,
        lines: [
          [
            "Ein Bleistift ist nicht aus Blei.",
            "A pencil is not made of lead.",
          ],
          ["Schreib mir einen Brief!", "Write me a letter!"],
        ],
      },
      {
        x: 216,
        z: 404,
        r: 40,
        lines: [
          ["Die Kirche hat eine Zwiebel.", "The church has an onion."],
          ["Am Sonntag ist es hier still.", "On Sundays it is quiet here."],
        ],
      },
    ],
  },
  fleet: [
    ["car", 318, 384, Math.PI / 2],
    ["drone", 292, 402, 0.4],
    ["wheel", 70, 236, 1.2],
    ["dozer", 74, 196, 1.2],
    ["borer", 60, 260, 1.4],
    ["lifter", 78, 250, 1.4],
    // The new one, at the end of the belt.
    ["car", CARS.x + 15.5, CARS.z + 21, Math.PI],
    ["car", 306, LOOP.z1 - 12, Math.PI],
    ["car", 310, 180, 0],
    ["car", 284, 226, -Math.PI / 2],
  ],
  begin: { x: 296, z: 393, yaw: -2.7 },
  station: { x: 306, z: 394.5 },
  arrive: { x: 303, z: 388, yaw: 3.32 },
  far: G,
  ring: bend(LOOP),
  rail: bend(TRACK),
};

/** What was placed on the map in the editor. It is filled in once it is here. */
const city: Land = {
  id: "city",
  shape: drawn,
  async open() {
    const found = await open();
    Object.assign(city, places());
    return found;
  },
  slot,
  tags: labels,
  ...places(),
  signs: [],
  ways: [],
  homes: [{ x: 288, z: 232, many: 14, wide: 110, y: G + 2 }],
  voices: {
    any: [
      ["Hier wird viel gebaut.", "There is a lot of building going on here."],
      ["Baust du auch ein Haus?", "Are you building a house, too?"],
      ["Gestern war hier noch nichts.", "Yesterday there was nothing here."],
      ["Ich suche eine Wohnung.", "I am looking for a flat."],
      ["Wann kommt der Bus?", "When does the bus come?"],
    ],
    near: [],
  },
  fleet: [
    ["car", 312, 436, Math.PI],
    ["drone", 286, 436, 0.4],
    ["wheel", 340, 420, 2.6],
    ["dozer", 326, 436, Math.PI],
    ["borer", 360, 430, 2.6],
    ["lifter", 262, 432, 0.4],
    ["car", 316, 436, Math.PI],
  ],
  // In front of the station, with the city before you and the train behind.
  begin: { x: PLATFORM.x - 10, z: PLATFORM.z - 15, yaw: Math.PI },
  station: PLATFORM,
  arrive: { x: PLATFORM.x - 10, z: PLATFORM.z - 15, yaw: Math.PI },
  far: G,
};

/** A room, a hundred times as large as it is. */
const room: Land = {
  id: "room",
  shape: den.shape,
  tags: () => den.TAGS_HERE,
  cell: [1, "cm"],
  stops: den.STOPS_HERE,
  signs: den.SIGNS_HERE,
  areas: den.AREAS_HERE,
  ways: den.WAYS_HERE,
  homes: [
    { x: 262, z: 98, many: 5, wide: 46, y: den.F },
    { x: 352, z: 150, many: 4, wide: 60, y: den.F },
    { x: 470, z: 190, many: 3, wide: 40, y: den.F },
  ],
  voices: den.VOICES_HERE,
  fleet: den.FLEET,
  begin: { x: 251, z: 104, yaw: 0.3 },
  station: den.PLATFORM,
  arrive: { x: 251, z: 104, yaw: 0.3 },
  far: 0,
  rail: bend(den.CURVE),
};

export const LANDS = { town, works, city, repo, room };

/** Where the S-Bahn goes. Some places are worth going to twice. */
export interface Trip {
  id: "town" | "night" | "works" | "city" | "days" | "repo" | "room";
  land: Land["id"];
  icon: string;
  name: string;
  /** The same, next to a small dot on the map. */
  short: string;
  de: string;
  line: string;
  night: boolean;
  levels: Level[];
}
export const TRIPS: Trip[] = [
  {
    id: "town",
    land: "town",
    icon: "🏰",
    name: "Nuremberg",
    short: "Nuremberg",
    de: "Nürnberg Hauptbahnhof",
    line: "The old town, the castle, Fürth and a campus",
    night: false,
    levels: LEVELS,
  },
  {
    id: "night",
    land: "town",
    icon: "🌙",
    name: "Nuremberg at night",
    short: "At night",
    de: "Nürnberg bei Nacht",
    line: "The same streets, and only the lanterns",
    night: true,
    levels: NIGHTS,
  },
  {
    id: "days",
    land: "town",
    icon: "🏨",
    name: "Day one",
    short: "Day one",
    de: "Der erste Tag",
    line: "A job in a hotel, a clock, and neighbours",
    night: false,
    levels: DAYS,
  },
  {
    id: "works",
    land: "works",
    icon: "🏭",
    name: "Industrial Bavaria",
    short: "Industry",
    de: "Werksbahnhof",
    line: "Trains, a furnace, a car works and an Autobahn",
    night: false,
    levels: SHIFTS,
  },
  {
    id: "city",
    land: "city",
    icon: "🏗️",
    name: "Everybody's city",
    short: "Our city",
    de: "Unsere Stadt",
    line: "What you build or break here stays, for everybody",
    night: false,
    levels: SITES,
  },
  {
    id: "room",
    land: "room",
    icon: "🛏️",
    name: "A room in Nuremberg",
    short: "A room",
    de: "Ein Zimmer in Nürnberg",
    line: "The carpet is a meadow, and the S-Bahn ends in a slipper",
    night: false,
    levels: den.ROOM_LEVELS,
  },
  {
    id: "repo",
    land: "repo",
    icon: "🐙",
    name: "Code as a city",
    short: "Code city",
    de: "Stadt aus Dateien",
    line: "Any public repository: folders are districts, files are houses",
    night: false,
    levels: [],
  },
];
export const ALL_LEVELS = TRIPS.flatMap((t) => t.levels);
/** Where the S-Bahn stops: every land once, however many stories it has. */
export const STATIONS = TRIPS.filter(
  (t, i) => TRIPS.findIndex((o) => o.land === t.land) === i,
);
