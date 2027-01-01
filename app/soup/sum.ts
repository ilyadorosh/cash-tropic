import { AT, NEEDS, WALL } from "./body";
import { HELPERS, type Helper, PLANTS, SUNNED } from "./plants";
import { TABLE } from "./table";

/** Plant id → how many portions. */
export type Pot = Record<string, number>;
export type Help = Partial<Record<Helper["id"], boolean>>;
export type Way = "soup" | "juice";

export type Sum = {
  /** How much of its day every need has got: 1 is enough. In the order of NEEDS. */
  share: number[];
  awake: number;
  kinds: number;
  grams: number;
  kcal: number;
  /** Plants that stay outside, because no press gets juice out of them. */
  out: string[];
};

/* Boiling takes about half of the vitamin C and the folate. Part of it only
   moves into the water, and that is eaten too: a real soup keeps a bit more. */
export const BOILED: Record<string, number> = { C: 0.5, B9: 0.5 };
/* In the table carrot juice has 0.8 g of fibre left of 2.8 g, tomato juice 0.4 of
   1.2. All the rest goes into the glass: that is kind to the juice. */
export const PRESSED: Record<string, number> = { fib: 0.3 };
/** What is left of the mushroom's vitamin D after cooking. Measured: 53 to 95 %. */
const KEPT = 0.6;
const KCAL = NEEDS.length;

export function sum(pot: Pot, help: Help, way: Way): Sum {
  const got = NEEDS.map(() => 0);
  const left = way === "soup" ? BOILED : PRESSED;
  const out: string[] = [];
  let grams = 0,
    kcal = 0,
    kinds = 0;
  for (const p of PLANTS) {
    const n = pot[p.id] || 0;
    if (!n) continue;
    if (way === "juice" && !p.press) {
      out.push(p.id);
      continue;
    }
    const q = (n * p.g) / 100;
    kinds++;
    grams += n * p.g;
    kcal += TABLE[p.id][KCAL] * q;
    NEEDS.forEach((need, i) => {
      got[i] += TABLE[p.id][i] * q * (left[need.id] ?? 1);
    });
    if (p.id === "mushroom" && help.sun) got[AT.D] += q * SUNNED * KEPT;
  }
  for (const h of HELPERS)
    if (help[h.id])
      for (const [id, n] of Object.entries(h.gives)) got[AT[id]] += n;
  // the body makes one part of vitamin B3 out of sixty parts of tryptophan
  got[AT.B3] += got[AT.Trp] / 60;
  const share = got.map((g, i) => g / NEEDS[i].day);
  return {
    share,
    awake: WALL.filter((n) => share[AT[n.id]] >= 1).length,
    kinds,
    grams,
    kcal,
    out,
  };
}

/** How much of a day one portion of this plant brings. */
export function gives(id: string, need: string, way: Way): number {
  const p = PLANTS.find((x) => x.id === id)!;
  if (way === "juice" && !p.press) return 0;
  const row = TABLE[id];
  const left = (way === "soup" ? BOILED : PRESSED)[need] ?? 1;
  const extra = need === "B3" ? row[AT.Trp] / 60 : 0;
  return (((row[AT[need]] + extra) * p.g) / 100 / NEEDS[AT[need]].day) * left;
}

/** One that wakes them all, with twelve plants and a taste. */
export const GOOD: { pot: Pot; help: Help } = {
  pot: {
    carrot: 2,
    onion: 1,
    potato: 2,
    garlic: 1,
    parsley: 2,
    lentil: 3,
    kale: 2,
    mushroom: 4,
    sunflower: 2,
    flax: 2,
    pepper: 1,
    walnut: 1,
  },
  help: { salt: true, nori: true, sun: true, b12: true },
};
/** The fewest plants that still wake all of them. A computer tried them all. */
export const FEWEST = 5;

// ── a soup as a link ──
export function write(pot: Pot, help: Help, way: Way): string {
  return [
    ...PLANTS.filter((p) => pot[p.id]).map((p) => p.id + pot[p.id]),
    ...HELPERS.filter((h) => help[h.id]).map((h) => h.id),
    ...(way === "juice" ? ["juice"] : []),
  ].join("-");
}

export function read(
  text: string,
): { pot: Pot; help: Help; way: Way } | undefined {
  const pot: Pot = {};
  const help: Help = {};
  let way: Way = "soup";
  for (const word of text.replace(/^#/, "").split("-")) {
    const h = HELPERS.find((x) => x.id === word);
    if (h) help[h.id] = true;
    else if (word === "juice") way = "juice";
    else {
      const m = /^([a-z]+)(\d)$/.exec(word);
      const p = m && PLANTS.find((x) => x.id === m[1]);
      if (p) pot[p.id] = Math.min(p.max, Number(m![2]));
    }
  }
  return Object.keys(pot).length || Object.keys(help).length
    ? { pot, help, way }
    : undefined;
}
