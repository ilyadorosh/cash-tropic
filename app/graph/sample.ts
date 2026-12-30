import { HOME, type Say, type Step, type Thing } from "./model";

/** Canadian writers, and how they hold on to one another. */
const PEOPLE: Record<string, string> = {
  moodie: "Susanna Moodie",
  traill: "Catharine Parr Traill",
  marks: "Grace Marks",
  atwood: "Margaret Atwood",
  munro: "Alice Munro",
  johnson: "E. Pauline Johnson",
  montgomery: "L. M. Montgomery",
  roy: "Gabrielle Roy",
  shields: "Carol Shields",
  ondaatje: "Michael Ondaatje",
  brand: "Dionne Brand",
  king: "Thomas King",
};
const BOOKS: Record<string, string> = {
  roughing: "Roughing It in the Bush",
  clearings: "Life in the Clearings",
  backwoods: "The Backwoods of Canada",
  journals: "The Journals of Susanna Moodie",
  alias: "Alias Grace",
  handmaid: "The Handmaid's Tale",
  assassin: "The Blind Assassin",
  shades: "Dance of the Happy Shades",
  lives: "Lives of Girls and Women",
  flint: "Flint and Feather",
  legends: "Legends of Vancouver",
  anne: "Anne of Green Gables",
  flute: "The Tin Flute",
  diaries: "The Stone Diaries",
  patient: "The English Patient",
  land: "Land to Light On",
  grass: "Green Grass, Running Water",
};
const PRIZES: Record<string, string> = {
  gg: "Governor General's Award",
  booker: "Booker Prize",
  pulitzer: "Pulitzer Prize",
  nobel: "Nobel Prize in Literature",
};
const PLACES: Record<string, string> = {
  ottawa: "Ottawa",
  wingham: "Wingham",
  sixnations: "Six Nations",
  pei: "Prince Edward Island",
  boniface: "Saint-Boniface",
};
const SAID = `
moodie sister_of traill
moodie wrote roughing
moodie wrote clearings
traill wrote backwoods
clearings tells_of marks
atwood wrote journals
journals speaks_as moodie
atwood wrote alias
alias tells_of marks
atwood wrote handmaid
atwood wrote assassin
handmaid won gg
assassin won booker
atwood born_in ottawa
munro wrote shades
munro wrote lives
shades won gg
munro won nobel
munro born_in wingham
johnson wrote flint
johnson wrote legends
johnson born_in sixnations
montgomery wrote anne
montgomery born_in pei
anne set_in pei
roy wrote flute
roy born_in boniface
flute won gg
shields wrote diaries
diaries won gg
diaries won pulitzer
ondaatje wrote patient
patient won booker
patient won gg
brand wrote land
land won gg
king wrote grass
`;

const id = (key: string) => HOME + key;
const all = (kind: string, names: Record<string, string>): Thing[] =>
  Object.entries(names).map(([key, label]) => ({ id: id(key), label, kind }));

export const SAMPLE: Step[] = [
  {
    do: "read",
    name: "Canadian writers",
    things: [
      ...all("Writer", { ...PEOPLE, marks: "" }).filter((t) => t.label),
      { id: id("marks"), label: PEOPLE.marks, kind: "Person" },
      ...all("Book", BOOKS),
      ...all("Prize", PRIZES),
      ...all("Place", PLACES),
    ],
    says: SAID.trim()
      .split("\n")
      .map((line): Say => {
        const [s, p, o] = line.split(" ");
        return { s: id(s), p: id(p), o: id(o) };
      }),
  },
  { do: "activate", id: id("moodie") },
  { do: "activate", id: id("atwood") },
  { do: "activate", id: id("marks") },
];
