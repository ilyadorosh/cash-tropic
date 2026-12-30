/** Who is playing on this device. A random name nobody can read you by. */
const PLAYER = "city:player";
const OLD = "player_1";
export const saveKey = (id: string) => `nuernberg_save_${id}`;

export function playerId(): string {
  try {
    const known = localStorage.getItem(PLAYER);
    if (known) return known;
    const id = `p_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
    localStorage.setItem(PLAYER, id);
    // Everybody used to be "player_1". What you did on this device is yours.
    const before = localStorage.getItem(saveKey(OLD));
    if (before)
      localStorage.setItem(
        saveKey(id),
        JSON.stringify({ ...JSON.parse(before), userId: id }),
      );
    return id;
  } catch {
    return "guest";
  }
}

export interface Spot {
  x: number;
  z: number;
  turn: number;
}

/** Where you were: your car, and you if you had got out of it. */
export interface Whereabouts {
  osm: boolean;
  car: Spot;
  me: Spot | null;
}

/** Our own numbers. */
export interface OwnStats {
  /** Words the city's minds have said to you, in tokens (about 4 letters). */
  tokens: number;
  /** Bureaucracy: every form, fine and certificate leaves a stamp. */
  stamps: number;
  /** What the public thinks of you. It can go below zero. */
  trust: number;
}
export const NO_STATS: OwnStats = { tokens: 0, stamps: 0, trust: 0 };

/** The way a step goes when the camera looks along `view`. */
export function stepAlong(view: number, side: number, ahead: number) {
  const far = Math.hypot(side, ahead);
  if (far < 0.08) return null;
  const k = 1 / Math.max(1, far);
  return {
    x: (Math.sin(view) * ahead - Math.cos(view) * side) * k,
    z: (Math.cos(view) * ahead + Math.sin(view) * side) * k,
    push: Math.min(1, far),
  };
}

/** The short way round from one heading to another. */
export const turnTo = (from: number, to: number) =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));
