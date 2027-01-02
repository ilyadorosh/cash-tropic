import type { Line, Voices } from "./people";
import { DISTRICTS } from "./world";
import { within } from "./streets";

/**
 * What people say out in the world. Simple German, as everywhere in here, and
 * in every city a little different. What they say about their city is true.
 */
const only = (any: Line[], ouch?: Line[]): Voices => ({ any, near: [], ouch });
const CITY: Record<string, Voices> = {
  fuerth: only(
    [
      ["Fürth ist nicht Nürnberg!", "Fürth is not Nuremberg!"],
      [
        "Der erste Zug fuhr 1835 hierher.",
        "The first train came here in 1835.",
      ],
      [
        "Fürth ist über tausend Jahre alt.",
        "Fürth is over a thousand years old.",
      ],
      ["Die Häuser hier sind aus Sandstein.", "The houses here are sandstone."],
      ["Wir treffen uns am Brunnen.", "We are meeting at the fountain."],
      ["Ich gehe ins Theater. Und du?", "I'm going to the theatre. And you?"],
    ],
    [["In Fürth geht man rechts.", "In Fürth we walk on the right."]],
  ),
  nuernberg: only(
    [
      ["Drei im Weggla, bitte!", "Three little sausages in a roll, please!"],
      [
        "Die Burg ist oben. Immer bergauf!",
        "The castle is up there. Always uphill!",
      ],
      ["Albrecht Dürer hat hier gewohnt.", "Albrecht Dürer lived here."],
      [
        "Die Pegnitz fließt durch die Altstadt.",
        "The Pegnitz runs through the old town.",
      ],
      ["Im Advent ist hier der Markt.", "In Advent the market is here."],
      ["Diese Gasse kennt kein Auto.", "No car knows this lane."],
    ],
    [["Ned so schnell!", "Not so fast, the Franconian way!"]],
  ),
  aufsessplatz: only([
    ["Das ist die Südstadt.", "This is the south of the city."],
    ["Hier hörst du viele Sprachen.", "You hear many languages here."],
    ["Der Markt ist um die Ecke.", "The market is round the corner."],
    [
      "Früher haben hier Arbeiter gewohnt.",
      "Factory workers used to live here.",
    ],
    ["Die U-Bahn hält direkt hier.", "The underground stops right here."],
  ]),
  erlangen: only(
    [
      ["In Erlangen fährt man Rad.", "In Erlangen people go by bike."],
      [
        "An Pfingsten gehen alle auf den Berg.",
        "At Pentecost everybody goes up the hill.",
      ],
      ["Ich habe gleich Vorlesung.", "I have a lecture in a minute."],
      [
        "Hugenotten haben die neue Stadt gebaut.",
        "Huguenots built the new town.",
      ],
      ["Mein Garten ist voll mit Äpfeln.", "My garden is full of apples."],
    ],
    [["Vorsicht, mein Fahrrad!", "Careful, my bike!"]],
  ),
  berlin: only(
    [
      ["Ick bin hier jeboren.", "I was born here, the Berlin way."],
      ["Ditt is Berlin.", "That's Berlin."],
      ["Die Museumsinsel ist da vorne.", "The Museum Island is over there."],
      ["Erst mal 'n Kaffe.", "Coffee first."],
      [
        "Unter den Linden stehen wirklich Linden.",
        "There really are lime trees on Unter den Linden.",
      ],
      ["Wo ist denn hier die U-Bahn?", "Where is the underground here?"],
      ["Die Spree hat heute Zeit.", "The Spree has time today."],
    ],
    [["Mach ma hinne!", "Get a move on!"]],
  ),
};
const VILLAGE = only([
  ["Das Brot ist noch warm.", "The bread is still warm."],
  ["Der Hahn ist pünktlich. Leider.", "The rooster is on time. Sadly."],
  ["Zur Stadt? Immer der Straße nach!", "To town? Just follow the road!"],
  ["Hier kennt jeder jeden.", "Everybody knows everybody here."],
  ["Im Frühling blühen die Tulpen.", "In spring the tulips are in bloom."],
]);
/** Who sits in a car has to wait for you, or didn't wait long enough. */
export const WAITS: Line[] = [
  ["Grün wird's nicht mehr!", "It won't get any greener!"],
  ["Fahr doch!", "Go on, drive!"],
  ["Ich habe heute noch etwas vor.", "I still have plans for today."],
  ["Na, schöne Aussicht?", "Well, nice view?"],
  ["Parken kannst du dort drüben.", "You can park over there."],
];
export const DENTS: Line[] = [
  ["Mein Lack!", "My paint!"],
  ["Das zahlt deine Versicherung.", "Your insurance pays for that."],
  ["Der war neu!", "That one was new!"],
  ["Alles gut. Nur Blech.", "All good. Only metal."],
  ["Rechts vor links!", "Right before left!"],
];
export const LENDS: Line[] = [
  ["Klar, nimm ihn!", "Sure, take it!"],
  ["Bring ihn heil zurück!", "Bring it back in one piece!"],
  ["Ich wollte sowieso laufen.", "I wanted to walk anyway."],
  ["Der zweite Gang klemmt ein bisschen.", "Second gear sticks a little."],
];

/** What is talked about here. Everything counts from the corner of the world. */
export const voicesAt = (x: number, z: number) =>
  CITY[DISTRICTS.find((d) => within(d, x, z))?.id ?? ""] ?? VILLAGE;
