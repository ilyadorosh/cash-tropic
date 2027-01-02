import { ear } from "./bell";

/**
 * Somebody talks, and you hear how they say it, but not what. Every vowel of the
 * line is two tones that a mouth would make, one after the other, as fast as
 * people talk. No recording and no robot.
 */

/** One syllable: from one vowel to another, like in "nein", and how it begins. */
export interface Beat {
  /** When, counted in syllables. */
  at: number;
  from: string;
  to: string;
  begins: "hiss" | "stop" | "hum" | "";
  /** What comes after it. */
  then: string;
}

/** The two loudest tones of each vowel, in hertz. */
const MOUTH: Record<string, [number, number]> = {
  a: [760, 1250],
  e: [430, 2000],
  i: [300, 2300],
  o: [450, 820],
  u: [330, 760],
  ä: [600, 1850],
  ö: [430, 1450],
  ü: [300, 1700],
};
/** Two letters that are one sound, and letters from further east. */
const PAIRS: Array<[RegExp, string]> = [
  [/^(ei|ai|ey|ay)/, "ai"],
  [/^au/, "au"],
  [/^(eu|äu|oy|oi)/, "oi"],
  [/^ie/, "ii"],
];
const EAST: Record<string, string> = {
  а: "a",
  я: "a",
  о: "o",
  ё: "o",
  у: "u",
  ю: "u",
  е: "e",
  є: "e",
  э: "e",
  и: "i",
  і: "i",
  ї: "i",
  ы: "i",
  y: "ü",
};
const VOWELS = "aeiouyäöüаяоёуюеєэиіїы";
const SYLLABLE = new RegExp(`([^${VOWELS}]*)([${VOWELS}]+)`, "gu");

export function beats(text: string): Beat[] {
  const all: Beat[] = [];
  let at = 0;
  for (const word of text.toLowerCase().match(/\p{L}+|[.,!?…:]/gu) ?? []) {
    if (!/\p{L}/u.test(word)) {
      const last = all[all.length - 1];
      if (last) last.then = word;
      at += word === "," ? 0.7 : 1.2;
      continue;
    }
    for (const [, before, vowels] of Array.from(word.matchAll(SYLLABLE))) {
      const pair = PAIRS.find(([p]) => p.test(vowels))?.[1];
      const own = (c: string) => EAST[c] ?? c;
      const [from, to] = pair ?? [
        own(vowels[0]),
        own(vowels[vowels.length - 1]),
      ];
      const c = before[before.length - 1] ?? "";
      all.push({
        at,
        from,
        to,
        begins: /s|z|ß|f|v|h|с|ш|щ|ч|з|ж|х|ф|ц/.test(before)
          ? "hiss"
          : /[ptkbdgqcxпткбдг]/.test(c)
            ? "stop"
            : c
              ? "hum"
              : "",
        then: "",
      });
      at += pair && pair !== "ii" ? 1.25 : 1;
    }
  }
  return all;
}

let hiss: AudioBuffer | null = null;
/**
 * Says it, as high as this one speaks. Louder when they are close, and from the
 * side they are on, from -1 to 1. Tells how many seconds it takes.
 */
export function babble(text: string, who: number, loud = 1, side = 0): number {
  const all = beats(text).slice(0, 16);
  const air = ear();
  if (!air || air.state !== "running" || !all.length || loud < 0.04) return 0;
  // What comes before the first vowel needs a moment, too.
  const start = air.currentTime + 0.03;
  const beat = 0.098 + ((who * 7) % 5) * 0.008;
  const low = 102 + ((who * 37) % 11) * 12;
  const end = start + (all[all.length - 1].at + 1.6) * beat;

  const out = air.createGain();
  out.gain.value = 0.42 * Math.min(1, loud);
  const pan = air.createStereoPanner();
  pan.pan.value = Math.max(-1, Math.min(1, side));
  out.connect(pan).connect(air.destination);

  const tone = air.createOscillator();
  tone.type = "sawtooth";
  tone.frequency.value = low * 1.16;
  const breath = air.createGain();
  breath.gain.value = 0;
  tone.connect(breath);
  const mouth = [0, 1].map((k) => {
    const f = air.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = k ? 11 : 6;
    f.frequency.value = MOUTH[all[0].from]?.[k] ?? 500;
    const g = air.createGain();
    g.gain.value = k ? 0.55 : 1;
    breath.connect(f).connect(g).connect(out);
    return f;
  });

  if (!hiss) {
    hiss = air.createBuffer(1, air.sampleRate * 0.1, air.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  all.forEach((b, i) => {
    const t = start + b.at * beat;
    const gone = i / all.length;
    // Down towards the end, and up if it is a question.
    let high = low * (1.16 - gone * 0.24) * (0.97 + Math.random() * 0.06);
    if (b.then === "?") high *= 1.34;
    if (b.then === "!") high *= 1.14;
    tone.frequency.setTargetAtTime(high, t, 0.018);
    const soft =
      b.begins === "stop" ? 0.006 : b.begins === "hum" ? 0.03 : 0.016;
    breath.gain.setTargetAtTime(0, t - 0.012, 0.006);
    if (b.begins === "hum") breath.gain.setTargetAtTime(0.22, t - 0.004, 0.006);
    breath.gain.setTargetAtTime(1, t + 0.014, soft);
    mouth.forEach((f, k) => {
      f.frequency.setTargetAtTime(MOUTH[b.from]?.[k] ?? 500, t, 0.012);
      if (b.to !== b.from)
        f.frequency.setTargetAtTime(
          MOUTH[b.to]?.[k] ?? 500,
          t + beat * 0.5,
          0.03,
        );
    });
    if (b.begins === "hiss") {
      const s = air.createBufferSource();
      s.buffer = hiss;
      const f = air.createBiquadFilter();
      f.type = "highpass";
      f.frequency.value = 3600;
      const g = air.createGain();
      g.gain.setValueAtTime(0.1, t - 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      s.connect(f).connect(g).connect(out);
      s.start(Math.max(air.currentTime, t - 0.02));
      s.stop(t + 0.05);
    }
  });
  breath.gain.setTargetAtTime(0, end - 0.6 * beat, 0.02);
  tone.start(start);
  tone.stop(end + 0.1);
  tone.onended = () => pan.disconnect();
  return end - start;
}
