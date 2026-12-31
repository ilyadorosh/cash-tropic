/**
 * Everybody's city. The map of the editor lies below and stays as it is. On top
 * lies one layer in the database with everything that somebody changed since:
 * one entry for each building and road, by its name, or null if it is gone.
 * This file is for both sides, the game and the database.
 */
import type { Road } from "../game/types";
import type { Place } from "./houses";

export type Thing = Place | Road;
/** b: a building, r: a road. */
export interface Change {
  id: string;
  v: Thing | null;
}
export interface Layer {
  rev: number;
  /** Everything there is, and not only what is new. */
  all?: boolean;
  items: Change[];
}
/** For one building, cell by cell. A cathedral fits. */
export const MOST_CELLS = 24_000;
/** At once, and altogether. */
export const MOST_CHANGES = 80;
export const MOST_THINGS = 4000;
const TYPES =
  /^(factory|house|church|museum|shop|restaurant|hospital|school|office|historical|tree|piece)$/;
const ROADS = /^(autobahn|hauptstrasse|nebenstrasse|platz)$/;

const num = (v: unknown, least: number, most: number, other: number) => {
  const n = Number(v);
  return typeof v === "number" && Number.isFinite(n)
    ? Math.max(least, Math.min(most, Math.round(n * 10) / 10))
    : other;
};
const spot = (p: any) =>
  Number.isFinite(p?.x) && Number.isFinite(p?.y)
    ? { x: num(p.x, -500, 2500, 0), y: num(p.y, -500, 2500, 0) }
    : null;

/**
 * Takes only what a thing is made of, always in the same order, so two of them
 * can be compared as text. Names don't travel: this is open to everybody, and
 * nobody is there to read what strangers would write on the walls.
 */
export function tidy({ id, v }: { id?: unknown; v?: any }): Change | null {
  if (typeof id !== "string" || !/^[br]:[\w-]{1,48}$/.test(id)) return null;
  if (v === null) return { id, v: null };
  if (!v || typeof v !== "object") return null;
  const name = id.slice(2);
  if (id[0] === "r") {
    const points = (Array.isArray(v.points) ? v.points : [])
      .slice(0, 40)
      .map(spot);
    if (points.length < 2 || points.includes(null)) return null;
    const type = ROADS.test(v.type) ? v.type : "nebenstrasse";
    return {
      id,
      v: { id: name, type, width: num(v.width, 10, 80, 25), points } as Road,
    };
  }
  const position = spot(v.position);
  if (!position || !TYPES.test(v.type)) return null;
  const out: any = {
    id: name,
    type: v.type,
    position,
    width: num(v.width, 1, 700, 60),
    height: num(v.height, 1, 700, 60),
  };
  if (/^#[0-9a-f]{6}$/i.test(v.color ?? "")) out.color = v.color.toLowerCase();
  if (v.floors) out.floors = Math.round(num(v.floors, 1, 24, 2));
  if (v.turn) out.turn = Math.round(num(v.turn, 0, 3, 0));
  if (v.up) out.up = Math.round(num(v.up, -40, 60, 0));
  if (v.cells) {
    const size = Array.isArray(v.size) ? v.size.map(Number) : [];
    const good =
      size.length === 3 &&
      size.every((n: number) => Number.isInteger(n) && n > 0 && n <= 140) &&
      typeof v.cells === "string" &&
      v.cells.length <= MOST_CELLS &&
      /^[A-Za-z0-9+/]+=*$/.test(v.cells);
    // Without its cells it would be a different house.
    if (!good) return null;
    out.size = size;
    out.cells = v.cells;
  }
  return { id, v: out };
}

/** The whole plan as text, thing by thing, to see what is new. */
export function flat(buildings: Place[], roads: Road[]) {
  const all = new Map<string, string>();
  const add = (id: string, v: Thing) => {
    const c = tidy({ id, v });
    if (c) all.set(id, JSON.stringify(c.v));
  };
  buildings.forEach((b) => add(`b:${b.id}`, b));
  roads.forEach((r) => add(`r:${r.id}`, r));
  return all;
}
export function between(was: Map<string, string>, is: Map<string, string>) {
  const out: Change[] = [];
  is.forEach((v, id) => {
    if (was.get(id) !== v) out.push({ id, v: JSON.parse(v) });
  });
  was.forEach((_, id) => {
    if (!is.has(id)) out.push({ id, v: null });
  });
  return out;
}

const URL = "/api/earth/ours";
async function read(res: Response): Promise<Layer> {
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}
/** What is new there. `now` goes past the copies that are a few seconds old. */
export const pull = (since: number, now = false) =>
  fetch(`${URL}?since=${since}${now ? `&now=${Date.now()}` : ""}`, {
    signal: AbortSignal.timeout(7000),
  }).then(read);
/** Sends what is new here, and brings back what is new there. */
export const push = (since: number, changes: Change[]) =>
  fetch(URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ since, changes }),
    signal: AbortSignal.timeout(9000),
  }).then(read);
