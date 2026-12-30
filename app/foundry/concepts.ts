/**
 * What a sentence is made of. Words for physical things carry a formula and
 * roughly the energy it takes to make one, as a power of ten in joules. These
 * are orders of magnitude, not measurements. Everything else is an idea: no
 * atoms, only information.
 */
export type Kind = "matter" | "life" | "idea";

export interface Concept {
  word: string;
  kind: Kind;
  formula?: string;
  /** Power of ten, in joules. */
  power: number;
}

const LIFE = "CHON";
/** formula | power of ten | words, in English and German */
const MATTER: [string, number, string][] = [
  ["H2O", 3, "water wasser rain ice"],
  ["C8H10N4O2", 6, "coffee kaffee espresso"],
  ["C8H10N4O2", 5, "tea tee"],
  ["C6H10O5", 7, "bread brot rice reis pasta pizza food essen cake kuchen"],
  ["C6H12O6", 6, "apple apfel fruit obst banana lemon"],
  ["C12H22O11", 6, "sugar zucker chocolate honey"],
  ["C2H5OH", 7, "beer bier wine wein"],
  ["C3H7NO2", 7, "milk milch cheese käse egg ei fish fisch"],
  ["C3H7NO2", 8, "meat fleisch döner steak"],
  ["NaCl", 5, "salt salz"],
  ["C9H8O4", 6, "medicine medizin pill aspirin"],
  ["C6H10O5", 5, "paper papier letter brief postcard ticket"],
  ["C6H10O5", 7, "book buch notebook"],
  ["C6H10O5", 8, "shirt clothes kleidung jacket jacke shoes schuhe dress"],
  ["C6H10O5", 8, "wood holz chair stuhl table tisch door tür shelf regal"],
  ["C6H10O5", 9, "bed bett sofa furniture möbel"],
  ["C6H10O5", 10, "tree baum"],
  ["C6H10O5", 5, "flower blume flowers blumen"],
  ["Si", 8, "chip sensor"],
  ["Si", 9, "phone handy iphone laptop camera kamera screen monitor gpu"],
  ["Si", 10, "computer server pc"],
  ["Li", 8, "battery akku"],
  ["Cu", 7, "cable kabel wire charger"],
  ["Fe", 6, "key schlüssel screw knife messer"],
  ["Fe", 8, "tool tools werkzeug lamp lampe"],
  ["Fe", 10, "steel stahl robot roboter machine maschine fridge"],
  ["Fe", 11, "car auto"],
  ["Fe", 12, "bus truck"],
  ["Fe", 13, "train zug tram ship schiff bridge brücke"],
  ["Al", 9, "bike bicycle fahrrad"],
  ["Al", 13, "plane airplane flugzeug"],
  ["SiO2", 7, "brick glass glas sand"],
  ["SiO2", 9, "window fenster"],
  ["CaCO3", 9, "concrete beton cement"],
  ["CaCO3", 11, "flat apartment wohnung room zimmer"],
  ["CaCO3", 12, "house haus building gebäude"],
  ["Au", 9, "gold ring"],
  ["Ag", 9, "silver silber"],
  ["H", 44, "sun sonne star stern"],
];
const LIVING: [string, number, string][] = [
  [
    LIFE,
    10,
    "friend freund freundin friends freunde mother mutter mom mum mama father vater dad papa brother bruder sister schwester grandma oma grandpa opa child kind kids kinder baby wife husband people person human mensch team family familie professor teacher lehrer doctor arzt mentor neighbour nachbar",
  ],
  ["C43H66N12O12S2", 0, "love liebe hug kiss"],
  [LIFE, 9, "dog hund cat katze"],
  [LIFE, 8, "bird vogel"],
  [LIFE, 8, "heart herz brain gehirn hand body körper"],
];
/** No atoms, yet mining one coin takes about a gigawatt-hour. */
const HEAVY_IDEAS: [string, number][] = [["btc bitcoin bitcoins", 12]];

const WORDS = new Map<string, Omit<Concept, "word">>();
for (const [formula, power, words] of MATTER)
  words
    .split(" ")
    .forEach((w) => WORDS.set(w, { kind: "matter", formula, power }));
for (const [formula, power, words] of LIVING)
  words
    .split(" ")
    .forEach((w) => WORDS.set(w, { kind: "life", formula, power }));
for (const [words, power] of HEAVY_IDEAS)
  words.split(" ").forEach((w) => WORDS.set(w, { kind: "idea", power }));

const lookUp = (w: string) =>
  WORDS.get(w) ??
  WORDS.get(w.replace(/s$/, "")) ??
  WORDS.get(w.replace(/(es|en)$/, "")) ??
  WORDS.get(w.replace(/ies$/, "y"));

/** Least energy to erase one bit at body temperature: k_B · 310 K · ln 2. */
export const BIT = 1.380649e-23 * 310 * Math.LN2;

export const bytes = (text: string) => new TextEncoder().encode(text).length;

export interface Reading {
  kind: Kind;
  concepts: Concept[];
  /** Joules, to an order of magnitude. */
  energy: number;
  /** The element that stands for it on the crate. */
  symbol: string;
}

export function read(text: string): Reading {
  const concepts: Concept[] = [];
  // Links and long codes are addresses, not concepts.
  const plain = text.replace(/\S*:\/\/\S+|\S{25,}/g, " ");
  const words = plain.match(/[\p{L}\p{N}]+/gu) ?? [];
  words.forEach((word, i) => {
    const known = lookUp(word.toLowerCase());
    if (known) return void concepts.push({ word, ...known });
    // Two capitalised words in a row, past the first, are probably a person.
    const name = /^\p{Lu}\p{Ll}+$/u;
    const next = words[i + 1];
    if (
      i &&
      next &&
      name.test(word) &&
      name.test(next) &&
      !lookUp(next.toLowerCase())
    )
      concepts.push({
        word: `${word} ${next}`,
        kind: "life",
        formula: LIFE,
        power: 10,
      });
  });
  const kind = concepts.some((c) => c.kind === "life")
    ? "life"
    : concepts.some((c) => c.kind === "matter")
      ? "matter"
      : "idea";
  const main = concepts
    .filter((c) => c.kind === kind)
    .sort((a, b) => b.power - a.power)[0];
  return {
    kind,
    concepts,
    energy:
      concepts.reduce((sum, c) => sum + 10 ** c.power, 0) +
      bytes(text) * 8 * BIT,
    symbol: main?.formula
      ? (main.formula.match(/[A-Z][a-z]?/)?.[0] ?? "C")
      : "i",
  };
}

const RAISED = "⁰¹²³⁴⁵⁶⁷⁸⁹";
export const joules = (e: number) => {
  const p = Math.round(Math.log10(e));
  const digits = String(Math.abs(p)).replace(/\d/g, (d) => RAISED[+d]);
  return `10${p < 0 ? "⁻" : ""}${digits} J`;
};
export const formula = (f: string) => f.replace(/\d/g, (d) => "₀₁₂₃₄₅₆₇₈₉"[+d]);

const SECRET = "it looks like a secret key";
const HIDDEN = "… (hidden)";
/** The text as anyone may see it: only the start of a secret is shown. */
export const masked = (text: string) =>
  unfit(text) === SECRET && !text.endsWith(HIDDEN)
    ? text.slice(0, 4) + HIDDEN
    : text;

/**
 * Why a text must not be kept forever, if there is a reason. A leaked key can
 * be replaced and an address can be deleted, but not from something permanent.
 */
export function unfit(text: string): string | null {
  if (text.endsWith(HIDDEN)) return SECRET;
  if (
    /-----BEGIN|\b(sk|gsk|ghp|gho|pk|rk|xox[a-z]|tml|hf|AKIA)[-_]?[A-Za-z0-9_-]{16,}/.test(
      text,
    )
  )
    return SECRET;
  for (const word of text.replace(/\S*:\/\/\S+/g, " ").split(/\s+/))
    if (
      word.length >= 24 &&
      /^[\w+/=.-]+$/.test(word) &&
      /\d/.test(word) &&
      /[a-z]/i.test(word)
    )
      return SECRET;
  if (/[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(text))
    return "it contains an email address";
  if (/(\+|00)\d[\d\s()/-]{8,}/.test(text)) return "it contains a phone number";
  if (text.length > 2000) return "it is longer than 2,000 characters";
  return null;
}
