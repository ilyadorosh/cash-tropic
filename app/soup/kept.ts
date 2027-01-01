import { plant } from "./plants";
import { type Pot, read, write } from "./sum";

/* The same pot on this device, whether you stand in the kitchen or in a field. */
const KEY = "soup";

type Kept = { soup?: string; mute?: boolean };

export function look(): Kept {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "null") ?? {};
  } catch {
    return {};
  }
}
export function keep(what: Kept) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...look(), ...what }));
  } catch {
    // Then only until you leave.
  }
}
export const inside = (): Pot => read(look().soup ?? "")?.pot ?? {};

/** One more of this plant, if a body could still use it. */
export function pick(id: string): Pot {
  const was = read(look().soup ?? "") ?? {
    pot: {},
    help: {},
    way: "soup" as const,
  };
  const n = Math.min(plant(id).max, (was.pot[id] || 0) + 1);
  const pot = { ...was.pot, [id]: n };
  keep({ soup: write(pot, was.help, was.way) });
  return pot;
}
