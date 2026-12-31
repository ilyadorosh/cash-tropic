/** What a device makes of the game, and what holds it back. */
export interface Meter {
  /** The whole picture, and in it: land and cars, dust and signs, light, map. */
  ms: number[];
  slow: number;
  all: number;
  size: readonly [number, number];
  screen: readonly [number, number];
  /** Cells of land, one byte each. */
  land: number;
  gpu: string;
}
export type Lap = { pixels: number; ms: number };
export const PARTS = [
  "Land, cars, people",
  "Dust and the way",
  "Orders to the graphics chip",
  "Map and labels",
];
/** At 60 pictures a second there is this much time for each, in ms. */
export const BEAT = 1000 / 60;

/** Which part of the device is the slow one, in plain words. */
export function verdict(m: Meter, laps: Lap[]) {
  const own = m.ms.slice(1).reduce((n, v) => n + v, 0);
  if (own > BEAT)
    return `The processor is the limit. The game itself needs ${own.toFixed(0)} ms for a picture, and 17 would be smooth.`;
  if (laps.length < 2) return "";
  const smooth = laps.filter((l) => l.ms < BEAT * 1.15);
  const [few, many] = [laps[0], laps[laps.length - 1]];
  if (smooth.length === laps.length)
    return "Nothing holds it back. This device could show more than we ask of it.";
  if (!smooth.length && many.ms < few.ms * 1.5)
    return "It is slow, but not because of the number of pixels. Maybe the phone is saving power: is the battery low?";
  if (!smooth.length)
    return "The graphics chip is the limit, even with a coarse picture. The light has to get simpler for this one.";
  return `The graphics chip is the limit, not the memory. It draws ${Math.round(
    smooth[smooth.length - 1].pixels / 1000,
  )},000 pixels smoothly, and more than that makes it slow.`;
}

export interface Device {
  cores?: number;
  memory?: number;
  heap?: number;
}
/** All of it as a text you can send to somebody. */
export function report(m: Meter, laps: Lap[], d: Device) {
  const n = (v: number) => v.toFixed(1);
  return [
    `Picture: ${n(m.ms[0])} ms (${Math.round(1000 / m.ms[0])} per second), ${m.slow} of ${m.all} slow`,
    ...PARTS.map((p, k) => `${p}: ${n(m.ms[k + 1])} ms`),
    `Drawn: ${m.size.join(" × ")}, screen: ${m.screen.join(" × ")}`,
    ...laps.map((l) => `${Math.round(l.pixels / 1000)}k pixels: ${n(l.ms)} ms`),
    `Land: ${(m.land / 1e6).toFixed(0)} MB${d.heap ? `, page: ${d.heap} MB` : ""}`,
    `Chip: ${m.gpu || "unknown"}, ${d.cores ?? "?"} cores, ${d.memory ?? "?"} GB`,
    verdict(m, laps),
  ]
    .filter(Boolean)
    .join("\n");
}
