import { PARTS, plant } from "../soup/plants";
import { BED, CAMPUS, HALL, MUSEUM, TOWER } from "./campus";
import { CUT, FIELD } from "./field";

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
  /** It stands next to a plant, and you can take one for your soup. */
  plant?: string;
}

const at = (x: number, z: number) => ({
  x: MUSEUM.x + x + 0.5,
  y: MUSEUM.y,
  z: MUSEUM.z + z + 0.5,
});
const on = (x: number, z: number) => ({ x, y: CAMPUS.y, z });
const by = (x: number, y: number, z: number) => ({ x, y, z });
const wiki = (page: string) => `https://en.wikipedia.org/wiki/${page}`;

/** Next to something that grows. The facts are the same as in the kitchen. */
const grows = (
  id: string,
  where: Pick<Sign, "x" | "y" | "z">,
  de: string,
  en: string,
  more = "",
): Sign => {
  const p = plant(id);
  return {
    ...where,
    title: p.name,
    de,
    en,
    more: `${p.latin}. You eat ${PARTS[p.part]}. ${more || p.fact}`,
    plant: id,
  };
};
/** Below the cut, in front of its roots. */
const below = (id: string) =>
  by(FIELD.cut + 1.5, FIELD.low, CUT.find((c) => c[0] === id)![1] + 2.5);
const garden: Sign[] = [
  grows(
    "sunflower",
    below("sunflower"),
    "Das ist nicht eine Blume. Das sind Hunderte.",
    "This is not one flower. These are hundreds.",
  ),
  grows(
    "pea",
    below("pea"),
    "Die Erbse hat kleine Freunde an den Wurzeln.",
    "The pea has little friends at its roots.",
    "In the pink knots live bacteria. They catch nitrogen out of the air and give it to the pea, and the pea feeds them sugar. Inside, the knots really are pink: that is a cousin of the red in your blood. And Mendel counted peas in a monastery garden, and found out how we inherit.",
  ),
  grows(
    "beet",
    below("beet"),
    "Die Rote Bete ist rot bis innen.",
    "Beetroot is red all the way in.",
  ),
  grows(
    "garlic",
    below("garlic"),
    "Hier ist das Knoblauchsland.",
    "This is the garlic land.",
    "So the fields between Nuremberg, Fürth and Erlangen are called, and vegetables have grown there since the Middle Ages. Today it is about 110 farms on 1,900 hectares. Each clove is a bud that wants to be a plant.",
  ),
  grows(
    "carrot",
    below("carrot"),
    "Die Möhre ist eine Wurzel.",
    "The carrot is a root.",
  ),
  grows(
    "onion",
    below("onion"),
    "Die Zwiebel besteht aus Blättern.",
    "The onion is made of leaves.",
  ),
  grows(
    "potato",
    below("potato"),
    "Die Kartoffel ist keine Wurzel. Sie ist ein Stängel.",
    "The potato is not a root. It is a stem.",
  ),
  grows(
    "mushroom",
    below("mushroom"),
    "Der Pilz ist keine Pflanze. Er lebt unter der Erde.",
    "The mushroom is not a plant. It lives under the ground.",
    "The white threads are the fungus. What you see above is only its fruit. It makes nothing out of light: it eats what has died, and gives it back to the field.",
  ),
  grows(
    "kohlrabi",
    by(342.5, FIELD.y, 278.5),
    "Vier Gemüse, eine Pflanze.",
    "Four vegetables, one plant.",
  ),
  grows(
    "kale",
    by(356.5, FIELD.y, 279.5),
    "Grünkohl schmeckt im Winter süßer.",
    "Kale tastes sweeter in winter.",
  ),
  grows(
    "cabbage",
    by(342.5, FIELD.y, 285.5),
    "Der Kohl ist eine riesige Knospe.",
    "The cabbage is a giant bud.",
    "One giant bud that never opens. Kale, cabbage, broccoli and kohlrabi are all one species, and all four of them stand here.",
  ),
  grows(
    "broccoli",
    by(356.5, FIELD.y, 286.5),
    "Brokkoli ist ein Blumenstrauß.",
    "Broccoli is a bunch of flowers.",
  ),
  grows(
    "pumpkin",
    by(351.5, FIELD.y, 308.5),
    "Der Kürbis ist eine Beere.",
    "The pumpkin is a berry.",
  ),
  grows(
    "tomato",
    by(351.5, FIELD.y, 268.5),
    "Die Tomate ist auch eine Beere.",
    "The tomato is a berry, too.",
  ),
  grows(
    "walnut",
    by(344.5, FIELD.y, 257.5),
    "Die Walnuss kommt vom Baum.",
    "The walnut comes from a tree.",
  ),
];

export const SIGNS: Sign[] = [
  ...garden,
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
  {
    ...by(456.5, 51, 169.5),
    title: "The Beautiful Fountain",
    de: "Dreh den Ring dreimal und wünsch dir etwas!",
    en: "Turn the ring three times and make a wish!",
    more: "Emperor Charles IV wanted it, and it was built in the last years of the 14th century. It is about 19 metres high, as tall as the tip of a church tower, and that is what it looks like. In its railing hangs a golden ring that turns, although nobody can see how it got in there.",
    links: [
      [
        "Schöner Brunnen",
        "https://www.nuernberg.de/internet/stadtportal/schoener_brunnen.html",
      ],
    ],
  },
  {
    ...by(477.5, 51, 161.5),
    title: "Frauenkirche",
    de: "Hier stand früher eine Synagoge.",
    en: "A synagogue used to stand here.",
    more: "In 1349 Charles IV allowed the city to clear its Jewish quarter for a market. In December, 562 Jewish people were murdered. The synagogue was torn down, and on its place this church was built, by about 1355. Since 1509 the clock has let the seven electors walk around the emperor, every day at noon. Both belong to this square.",
    links: [
      [
        "Frauenkirche",
        "https://www.nuernberg.de/internet/stadtportal/frauenkirche.html",
      ],
      ["Jewish life in Bavaria", "https://hdbg.eu/juedisches_leben/"],
    ],
  },
  {
    ...by(447.5, 51, 159.5),
    title: "St. Sebald",
    de: "Zwei Türme, ein Schutzpatron.",
    en: "Two towers, one patron saint.",
    more: "The older of the two great churches. St. Sebald looks after the north of the old town, and St. Lorenz after the south. The river runs in between. In the real city this one stands a little further up towards the castle.",
    links: [["St. Sebald", wiki("St._Sebaldus_Church,_Nuremberg")]],
  },
  {
    ...by(441.5, 47, 242.5),
    title: "St. Lorenz",
    de: "Das runde Fenster ist neun Meter breit.",
    en: "The round window is nine metres wide.",
    more: "The towers are 81 metres high. In 1943 and 1945 bombs destroyed the roof, the vault and the organ. The rose window could be saved, also because somebody found a box in the Germanisches Nationalmuseum that helped to rebuild it.",
    links: [
      ["St. Lorenz", wiki("St._Lorenz,_Nuremberg")],
      [
        "How it was rebuilt",
        "https://www.sonntagsblatt.de/artikel/bayern/vor-70-jahren-wiederaufbau-der-lorenzkirche-nach-dem-krieg-dauerte-nur-wenige-jahre",
      ],
    ],
  },
  {
    ...by(473.5, 43, 204.5),
    title: "A hospital with wet feet",
    de: "Das Haus steht im Fluss.",
    en: "The house stands in the river.",
    more: "In 1339 the merchant Konrad Groß founded a home for old people and people in need, and it still is one. When there was no more room, it grew out over the Pegnitz. Its church kept the crown jewels of the empire from 1424 to 1796.",
    links: [
      [
        "Heilig-Geist-Spital",
        "https://www.nuernberg.de/internet/stadtportal/heilig_geist_spital.html",
      ],
    ],
  },
  {
    ...by(418.5, 43, 218.5),
    title: "The Hangman's Bridge",
    de: "Hier wohnte der Henker. Er hatte keine Nachbarn.",
    en: "The hangman lived here. He had no neighbours.",
    more: "The executioners of Nuremberg had their house here on the Pegnitz, away from everybody else. One of them, Franz Schmidt, wrote down all his cases in 45 years of work. He was also a healer, and by his own count he saw 15,000 patients.",
    links: [["Franz Schmidt", wiki("Franz_Schmidt_(executioner)")]],
  },
  {
    ...by(440.5, 62, 111.5),
    title: "Dürer lived here",
    de: "Hier hat Albrecht Dürer gewohnt.",
    en: "Albrecht Dürer lived here.",
    more: "From 1509 until he died in 1528. The house was built around 1420, it survived the war with damage, and it is a museum today.",
    links: [
      [
        "Albrecht Dürer's House",
        "https://museums.nuernberg.de/albrecht-duerer-house",
      ],
    ],
  },
  {
    ...by(467.5, 67, 97.5),
    title: "Sinwell",
    de: "Der Turm ist rund. Das alte Wort dafür ist sinwell.",
    en: "The tower is round. The old word for that is sinwell.",
    more: "It was built on the rock in the second half of the 13th century, as the keep of the imperial castle. From the top you see everybody who is coming.",
    links: [
      ["Kaiserburg", "https://www.kaiserburg-nuernberg.de/englisch/castle/"],
    ],
  },
  {
    ...by(519.5, 46, 361.5),
    title: "Rathaus Fürth",
    de: "Dieser Turm war einmal in Florenz.",
    en: "This tower has been to Florence.",
    more: "Not quite. But when the town hall was built between 1840 and 1850, its tower took the Palazzo Vecchio as a model. It is about 55 metres high. In 2025 the building turned 175.",
    links: [["Rathaus Fürth", "https://www.hmdb.org/m.asp?m=295822"]],
  },
  {
    ...by(478.5, 46, 335.5),
    title: "The first railway",
    de: "Am 7. Dezember 1835 fuhr hier der erste Zug.",
    en: "On 7 December 1835 the first train ran here.",
    more: "From Nuremberg to Fürth, with the Adler in front. In 1836 it already carried 475,219 people. The line closed in 1922. Today the U1 takes the same way, and it stops right below the town hall.",
    links: [["Bavarian Ludwig Railway", wiki("Bavarian_Ludwig_Railway")]],
  },
  {
    ...by(483.5, 46, 372.5),
    title: "Jewish Fürth",
    de: "Hier war eine berühmte jüdische Schule.",
    en: "There was a famous Jewish school here.",
    more: "For centuries this was one of the most important Jewish communities in southern Germany, with several synagogues around one courtyard. The Nazis destroyed it, and murdered many of the people who belonged to it. Some still call Fürth the Franconian Jerusalem. The museum in Königstraße asks where that name comes from, and whether life was ever as peaceful as it sounds.",
    links: [["Jüdisches Museum Franken", "https://www.juedisches-museum.org/"]],
  },
  {
    ...by(513.5, 46, 343.5),
    title: "Stadtpark",
    de: "Setz dich. Du musst nichts tun.",
    en: "Sit down. You don't have to do anything.",
    more: "The city park of Fürth, with its pond and its roses. This is a small copy, from love. What would you plant here?",
  },
  {
    ...by(312.5, 50, 385.5),
    title: "Doors that open",
    de: "Du willst wirklich etwas gründen? Klopf hier an!",
    en: "Do you want to found something for real? Knock here!",
    more: "Some places in and around Nuremberg help people who are just starting. For games there is money from FFF Bayern, but talk to them before you apply. The KREATIV Garage in the OM7 goes along with you for a year, free of charge. The XR HUB lends you a room full of headsets. Not an advertisement, just good doors.",
    links: [
      ["FFF Bayern: games", "https://www.fff-bayern.de/en/funded-areas/games/"],
      [
        "KREATIV Garage",
        "https://www.om7.de/kreativ-garage-gruendungsprogramm/bewerbung/",
      ],
      [
        "XR HUB",
        "https://www.bayern-innovativ.de/en/profiles/xr-hub-bavaria-nuernberg/",
      ],
    ],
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
  /** Up is less than nothing. */
  tilt?: number;
  /** Where it is on the map, if that is somewhere else. */
  pin?: [number, number];
}
export const STOPS: Stop[] = [
  { id: "yard", name: "Yard", icon: "🚧", x: 304, z: 189, yaw: 1.95 },
  { id: "museum", name: "Museum", icon: "🏛️", x: 341.5, z: 190, yaw: 0 },
  { id: "market", name: "Market", icon: "⛲", x: 452, z: 178, yaw: 2.7 },
  {
    id: "field",
    name: "Garlic land",
    icon: "🥕",
    x: 407,
    z: 284,
    yaw: -1.57,
    tilt: -0.02,
    pin: [350, 284],
  },
  { id: "castle", name: "Castle", icon: "🏰", x: 474, z: 126, yaw: 3.14 },
  { id: "hotel", name: "Hotel", icon: "🏨", x: 470, z: 236, yaw: 0.9 },
  { id: "lorenz", name: "St. Lorenz", icon: "⛪", x: 440, z: 247, yaw: 1.57 },
  {
    id: "fuerth",
    name: "Fürth",
    icon: "🗼",
    x: 494,
    z: 370,
    yaw: 2.02,
    tilt: -0.11,
    pin: [524, 356],
  },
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
    name: "University",
    icon: "🌿",
    x: 316,
    z: 386,
    yaw: 3.7,
    pin: [304, 364],
  },
];
