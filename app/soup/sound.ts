/* A plop, a bell and a chord. Nothing sounds before the first tap, and the
   browser keeps the audio asleep until then. */
let ac: AudioContext | null = null;
let out: GainNode;
let on = true;

export const loud = (yes: boolean) => {
  on = yes;
};

function ready(): AudioContext | null {
  if (!on || typeof window === "undefined") return null;
  if (!ac) {
    try {
      ac = new (window.AudioContext || (window as any).webkitAudioContext)();
    } catch {
      return null;
    }
    out = ac.createGain();
    out.gain.value = 0.5;
    const soft = ac.createDynamicsCompressor();
    out.connect(soft).connect(ac.destination);
  }
  if (ac.state === "suspended") void ac.resume();
  return ac;
}

const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

function tone(
  type: OscillatorType,
  from: number,
  to: number,
  gain: number,
  long: number,
  wait = 0,
) {
  const a = ready();
  if (!a) return;
  const t = a.currentTime + wait;
  const o = a.createOscillator(),
    g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + long * 0.7);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + long);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + long + 0.05);
}

/** Something falls into the soup. Heavy things sound lower. */
export const plop = (grams = 80) => {
  const f = 520 - Math.min(grams, 180) * 1.6;
  tone("sine", f, f * 1.9, 0.5, 0.11);
  tone("sine", f * 0.5, f * 0.35, 0.3, 0.16);
};
export const lift = () => tone("sine", 620, 260, 0.28, 0.12);

const SCALE = [57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84];
/** One of them wakes up. */
export const bell = (i: number, wait = 0) => {
  const f = hz(SCALE[i % SCALE.length] + 12);
  tone("sine", f, f, 0.26, 0.9, wait);
  tone("sine", f * 2.76, f * 2.76, 0.07, 0.35, wait);
};
/** All of them: Am9, the chord the front page begins with, and home. */
export const all = () => {
  [45, 52, 60, 67, 71].forEach((m, i) =>
    tone("triangle", hz(m + 12), hz(m + 12), 0.2, 1.6, i * 0.07),
  );
  [48, 55, 62, 64, 71, 76].forEach((m, i) =>
    tone("triangle", hz(m + 12), hz(m + 12), 0.2, 2.6, 0.9 + i * 0.07),
  );
};
export const click = () => tone("square", 900, 700, 0.05, 0.04);

/** Somebody has come through a door. */
export const pop = (i: number) => {
  const f = hz(SCALE[(i * 2) % SCALE.length]);
  tone("sine", f, f * 1.5, 0.09, 0.14);
};
