/**
 * The levers a language model may pull in the city.
 *
 * The model never sends code. It fills in this short form, `tidy` throws away
 * anything that isn't on it, and the engine does the rest.
 */
export const WEATHERS = ["clear", "rain", "fog", "snow"] as const;
export const CROWDS = ["walk", "follow", "dance", "flee", "freeze"] as const;
export const PLANTS = [
  "tree",
  "flower",
  "heart",
  "lantern",
  "balloon",
  "crystal",
] as const;
export type CityWeather = (typeof WEATHERS)[number];
export type Crowd = (typeof CROWDS)[number];
export type Plant = (typeof PLANTS)[number];

/** How the city is right now. Null means "as the day has it". */
export interface CityState {
  weather: CityWeather | null;
  tint: string | null;
  gravity: number;
  pace: number;
  size: number;
  crowd: Crowd;
}
export const NATURAL: CityState = {
  weather: null,
  tint: null,
  gravity: 1,
  pace: 1,
  size: 1,
  crowd: "walk",
};

/** One answer: some words, and only the levers that move. */
export interface Change extends Partial<CityState> {
  say: string;
  hour?: number;
  plant?: Plant;
  count?: number;
  forgive?: true;
  reset?: true;
}

const nullable = (type: string, rest: object = {}) => ({
  type: [type, "null"],
  ...rest,
});
const oneOf = (list: readonly string[]) =>
  nullable("string", { enum: [...list, null] });

const FORM = {
  say: { type: "string", description: "What you say, at most 25 words." },
  hour: nullable("number", { description: "Time of day, 0 to 24." }),
  weather: oneOf(WEATHERS),
  tint: nullable("string", {
    description: "Colour of sky and haze as #rrggbb. 'none' clears it.",
  }),
  gravity: nullable("number", {
    description: "1 is normal. 0 makes people and cars float.",
  }),
  pace: nullable("number", {
    description: "Speed of life, 0.1 (slow motion) to 3. 1 is normal.",
  }),
  size: nullable("number", {
    description: "Size of the player, 0.3 to 4. 1 is normal.",
  }),
  crowd: oneOf(CROWDS),
  plant: oneOf(PLANTS),
  count: nullable("integer", { description: "How many to grow, 1 to 60." }),
  forgive: nullable("boolean", {
    description: "True clears the police stars and heals the player.",
  }),
  reset: nullable("boolean", {
    description: "True puts the whole city back to normal first.",
  }),
};

export const CHANGE_SCHEMA = {
  type: "object",
  properties: FORM,
  required: Object.keys(FORM),
  additionalProperties: false,
};

const within = (v: unknown, low: number, high: number) =>
  typeof v === "number" && Number.isFinite(v)
    ? Math.min(high, Math.max(low, v))
    : undefined;
const from = <T extends string>(list: readonly T[], v: unknown) =>
  list.find((x) => x === v);

/** Whatever arrives, only a valid change leaves. */
export function tidy(raw: unknown): Change {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  const change: Change = {
    say: typeof r.say === "string" ? r.say.trim().slice(0, 400) : "",
  };
  const set = <K extends keyof Change>(
    key: K,
    value: Change[K] | undefined,
  ) => {
    if (value !== undefined) change[key] = value;
  };
  const hour = within(r.hour, 0, 24);
  set("hour", hour === 24 ? 0 : hour);
  set("weather", from(WEATHERS, r.weather));
  if (typeof r.tint === "string") {
    if (/^#[0-9a-f]{6}$/i.test(r.tint)) change.tint = r.tint.toLowerCase();
    else if (r.tint === "none") change.tint = null;
  }
  set("gravity", within(r.gravity, 0, 1));
  set("pace", within(r.pace, 0.1, 3));
  set("size", within(r.size, 0.3, 4));
  set("crowd", from(CROWDS, r.crowd));
  const plant = from(PLANTS, r.plant);
  if (plant) {
    change.plant = plant;
    change.count = Math.round(within(r.count, 1, 60) ?? 12);
  }
  if (r.forgive === true) change.forgive = true;
  if (r.reset === true) change.reset = true;
  return change;
}

export function apply(state: CityState, change: Change): CityState {
  const next = { ...(change.reset ? NATURAL : state) };
  if (change.weather !== undefined) next.weather = change.weather;
  if (change.tint !== undefined) next.tint = change.tint;
  if (change.gravity !== undefined) next.gravity = change.gravity;
  if (change.pace !== undefined) next.pace = change.pace;
  if (change.size !== undefined) next.size = change.size;
  if (change.crowd !== undefined) next.crowd = change.crowd;
  return next;
}

const PICTURES: Record<CityWeather | Crowd | Plant, string> = {
  clear: "☀️",
  rain: "🌧️",
  fog: "🌫️",
  snow: "❄️",
  walk: "🚶",
  follow: "🧲",
  dance: "💃",
  flee: "🏃",
  freeze: "🧊",
  tree: "🌲",
  flower: "🌷",
  heart: "❤️",
  lantern: "🏮",
  balloon: "🎈",
  crystal: "💎",
};

/** What moved, small enough to read while driving. */
export function badges(c: Change): string[] {
  const list: string[] = [];
  if (c.reset) list.push("↺ normal");
  if (c.hour !== undefined) {
    const h = Math.floor(c.hour);
    const m = Math.floor((c.hour % 1) * 60);
    list.push(`🕐 ${h}:${String(m).padStart(2, "0")}`);
  }
  if (c.weather) list.push(`${PICTURES[c.weather]} ${c.weather}`);
  if (c.tint !== undefined) list.push(c.tint ? `🎨 ${c.tint}` : "🎨 off");
  if (c.gravity !== undefined)
    list.push(`🪐 gravity ${Math.round(c.gravity * 100)}%`);
  if (c.pace !== undefined) list.push(`⏱️ pace ×${+c.pace.toFixed(1)}`);
  if (c.size !== undefined) list.push(`📏 you ×${+c.size.toFixed(1)}`);
  if (c.crowd) list.push(`${PICTURES[c.crowd]} ${c.crowd}`);
  if (c.plant) list.push(`${PICTURES[c.plant]} ×${c.count}`);
  if (c.forgive) list.push("🕊️ forgiven");
  return list;
}

/** What the city can see of you. Only game facts, nothing about the person. */
export interface Sight {
  onFoot: boolean;
  speed: number;
  stars: number;
  health: number;
  money: number;
  bumps: number;
  stillFor: number;
  fastFor: number;
  hour: number;
  place: string;
}
export type Reason = "still" | "bumps" | "fast" | "stars";

/** Seconds the city stays quiet between two ideas of its own. */
export const QUIET = 45;

/** Decides when something you did is worth a remark. */
export class Watcher {
  private last = 0;
  private bumps = 0;
  private stars = 0;
  private idle = false;

  /** `now` is seconds of play. */
  look(s: Sight, now: number): Reason | null {
    if (s.stillFor < 5) this.idle = false;
    if (now - this.last < QUIET) return null;
    const why: Reason | null =
      s.stars >= 1 && s.stars > this.stars
        ? "stars"
        : s.bumps - this.bumps >= 4
          ? "bumps"
          : s.fastFor > 6
            ? "fast"
            : s.stillFor > 30 && !this.idle
              ? "still"
              : null;
    this.stars = Math.min(this.stars, s.stars);
    if (!why) return null;
    this.quiet(s, now);
    if (why === "still") this.idle = true;
    return why;
  }

  /** You just talked to the city, so it has no need to speak up. */
  quiet(s: Sight, now: number) {
    this.last = now;
    this.bumps = s.bumps;
    this.stars = s.stars;
  }
}
