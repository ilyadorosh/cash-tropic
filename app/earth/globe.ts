import { type Earth, GRASS, NX, NZ, P, PX, PZ, SOIL } from "../engine/matter";
import { createRoam } from "../engine/roam";
import { shelf } from "./keep";
import type { Place } from "../engine/keep";
import type { Old, Packed } from "./make";
import type { Mill } from "./tile";
import { FLAT, type Home, homeAt, HOMES } from "./world";

/** Where you are, and what belongs to you, when you come back. */
export interface Here {
  me: Place;
  rest: Place[];
  load: number;
  closed: boolean;
}
/** What you changed in one tile, piece by piece. */
interface Changes {
  /** So it can be read differently, if it ever has to. */
  version: 1;
  pieces: Map<number, Uint8Array>;
}

/** So many tiles around you stay packed in memory. One is half a megabyte. */
const MOST = 16;
/** As far as the window reaches, and a little more. */
const AHEAD = { x: NX / 2 + 110, z: NZ / 2 + 110 };

const nameOf = (c: number, r: number) => `tile ${c},${r}`;
const tileOf = (x: number, z: number) => ({
  c: Math.floor(x / NX),
  r: Math.floor(z / NZ),
});

type Job = (c: number, r: number, old?: Old) => Promise<Packed>;
/** Somebody in the background who builds what you will see in a moment. */
function builder(): { ask: Job; stop(): void } {
  const waiting = new Map<
    number,
    { done(p: Packed): void; fail(why: Error): void }
  >();
  let n = 0;
  const w = new Worker(new URL("./world.worker.ts", import.meta.url));
  w.onmessage = ({ data }) => {
    const ask = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.why) ask?.fail(new Error(data.why));
    else ask?.done(data);
  };
  w.onerror = (why) => {
    why.preventDefault();
    waiting.forEach(({ fail }) => fail(new Error(why.message)));
    waiting.clear();
  };
  return {
    ask: (c, r, old) =>
      new Promise((done, fail) => {
        waiting.set(++n, { done, fail });
        w.postMessage({ id: n, c, r, old });
      }),
    stop: () => w.terminate(),
  };
}

/**
 * The world around your land. What is near is packed in memory, what is around
 * you is unpacked in the one land that is drawn, and everything else is
 * forgotten. What you changed anywhere is kept, and only that.
 */
export function createGlobe(e: Earth, by?: Job) {
  const tiles = new Map<string, Packed>();
  const asked = new Map<string, Promise<void>>();
  const mine = new Map<string, Changes["pieces"]>();
  /** Tiles whose changes only this page knows. */
  const fresh = new Set<string>();
  let worker: ReturnType<typeof builder> | null = null;
  let home: Home = "town";
  let on = false;

  const world = {
    piece(px: number, pz: number) {
      const [c, r] = [Math.floor(px / PX), Math.floor(pz / PZ)];
      const i = px - c * PX + PX * (pz - r * PZ);
      const k = nameOf(c, r);
      const own = mine.get(k)?.get(i);
      if (own) return own;
      const t = tiles.get(k);
      return t ? t.all.subarray(t.from[i], t.from[i + 1]) : null;
    },
    keep(px: number, pz: number, p: Uint8Array) {
      const [c, r] = [Math.floor(px / PX), Math.floor(pz / PZ)];
      const k = nameOf(c, r);
      if (!mine.has(k)) mine.set(k, new Map());
      mine.get(k)!.set(px - c * PX + PX * (pz - r * PZ), p);
      fresh.add(k);
    },
  };
  const roam = createRoam(e, world, { high: FLAT, earth: SOIL, grass: GRASS });

  const ask: Job = (c, r, old) =>
    by ? by(c, r, old) : (worker ??= builder()).ask(c, r, old);

  /** Builds this tile, unless it is there, and puts your changes on top. */
  function fetchTile(c: number, r: number) {
    const k = nameOf(c, r);
    if (tiles.has(k)) return Promise.resolve();
    let job = asked.get(k);
    if (!job) {
      job = (async () => {
        let old: Old | undefined;
        if (!mine.has(k)) {
          const own = await shelf
            .get<Changes>("town", k)
            .catch(() => undefined);
          const h = homeAt(c, r);
          if (own) mine.set(k, own.pieces);
          else if (h)
            // From before there was a world: the whole land in one.
            old = await shelf.get<Old>(h, "mine").catch(() => undefined);
        }
        const t = await ask(c, r, old);
        tiles.set(k, t);
        if (!t.own.length) return;
        const own: Changes["pieces"] = new Map(mine.get(k));
        for (const i of t.own)
          if (!own.has(i)) own.set(i, t.all.slice(t.from[i], t.from[i + 1]));
        mine.set(k, own);
        fresh.add(k);
      })().finally(() => asked.delete(k));
      asked.set(k, job);
    }
    return job;
  }
  const corner = () => ({ x: HOMES[home].c * NX, z: HOMES[home].r * NZ });

  /** Everything that you will see soon, and the nearest first. */
  function around(x: number, z: number) {
    const a = tileOf(x - AHEAD.x, z - AHEAD.z);
    const b = tileOf(x + AHEAD.x, z + AHEAD.z);
    const list: Array<[far: number, c: number, r: number]> = [];
    for (let r = a.r; r <= b.r; r++)
      for (let c = a.c; c <= b.c; c++) {
        const k = nameOf(c, r);
        if (tiles.has(k) || asked.has(k)) continue;
        const dx = Math.max(c * NX - x, 0, x - (c + 1) * NX);
        const dz = Math.max(r * NZ - z, 0, z - (r + 1) * NZ);
        list.push([Math.hypot(dx, dz), c, r]);
      }
    list.sort((p, q) => p[0] - q[0]);
    for (const [, c, r] of list) fetchTile(c, r).catch(() => {});
    if (tiles.size <= MOST) return;
    // The furthest is forgotten. What you changed there is kept.
    const far = [...tiles.keys()]
      .map((k) => {
        const [c, r] = k.slice(5).split(",").map(Number);
        const d = Math.hypot((c + 0.5) * NX - x, (r + 0.5) * NZ - z);
        return { k, d, home: !!homeAt(c, r) };
      })
      .filter((t) => !t.home)
      .sort((p, q) => q.d - p.d)[0];
    if (far && far.d > NX * 1.6) tiles.delete(far.k);
  }

  return {
    roam,
    world,
    get on() {
      return on;
    },
    /** Opens the window in this land, or wherever you are around it. */
    async open(h: Home, x: number, z: number) {
      home = h;
      const o = corner();
      const t = tileOf(o.x + x, o.z + z);
      await Promise.all([
        fetchTile(HOMES[h].c, HOMES[h].r),
        fetchTile(t.c, t.r),
      ]);
      on = true;
      roam.open({ x: HOMES[h].c * PX, z: HOMES[h].r * PZ }, x, z);
      around(o.x + x, o.z + z);
    },
    /** You are somewhere else all at once. Says whether that is known there. */
    async jump(x: number, z: number) {
      const o = corner();
      const t = tileOf(o.x + x, o.z + z);
      await fetchTile(t.c, t.r);
      if (!on) return;
      roam.settle();
      roam.open({ x: HOMES[home].c * PX, z: HOMES[home].r * PZ }, x, z);
    },
    /** Is the ground there already? */
    knows(x: number, z: number) {
      const o = corner();
      const t = tileOf(o.x + x, o.z + z);
      return tiles.has(nameOf(t.c, t.r));
    },
    ready: (h: Home) => tiles.has(nameOf(HOMES[h].c, HOMES[h].r)),
    /** Exactly this one land, with rock around it, for digging together. */
    pin() {
      roam.settle();
      roam.open({ x: HOMES[home].c * PX, z: HOMES[home].r * PZ }, 0, 0, true);
      e.beyond = null;
    },
    /** Some other land is here now. */
    close() {
      if (!on) return;
      on = false;
      roam.close();
    },
    /** From now on everything counts from the corner of the other land. */
    move(to: Home) {
      const [a, b] = [HOMES[home], HOMES[to]];
      home = to;
      roam.move((b.c - a.c) * PX, (b.r - a.r) * PZ);
      return { x: (b.c - a.c) * NX, z: (b.r - a.r) * NZ };
    },
    /** In every picture: a few pieces, and now and then a tile. */
    follow(x: number, z: number, most: number, look: boolean) {
      if (!on) return 0;
      const o = corner();
      if (look) around(o.x + x, o.z + z);
      return roam.follow(x, z, most);
    },
    /** What turns in the wind around here, in cells of your land. */
    mills(x: number, z: number, reach: number): Mill[] {
      const o = corner();
      const all: Mill[] = [];
      tiles.forEach((t) =>
        t.mills.forEach((m) => {
          const p = { ...m, x: m.x - o.x, z: m.z - o.z };
          if (Math.hypot(p.x - x, p.z - z) < reach) all.push(p);
        }),
      );
      return all;
    },
    /** Where the corner of your land lies in the world, in cells. */
    corner,
    /** Writes down what you changed since the last time. */
    async save() {
      if (on) roam.settle();
      for (const k of [...fresh]) {
        fresh.delete(k);
        const own: Changes = { version: 1, pieces: mine.get(k)! };
        try {
          await shelf.put("town", k, own);
        } catch (why) {
          fresh.add(k);
          throw why;
        }
      }
    },
    /** This land as on the first day, and the country around it. */
    async forget(h: Home) {
      const names = await shelf.keys("tile ");
      for (const k of new Set([...names, ...mine.keys()])) {
        const [c, r] = k.slice(5).split(",").map(Number);
        const other = homeAt(c, r);
        if (other && other !== h) continue;
        mine.delete(k);
        fresh.delete(k);
        await shelf.drop("town", k);
        // It may have been built with the old changes in it.
        if (other) tiles.delete(k);
      }
      tiles.delete(nameOf(HOMES[h].c, HOMES[h].r));
    },
    stay: (h: Home, here: Here) => shelf.put(h, "here", here),
    async left(h: Home): Promise<Here | null> {
      const here = await shelf.get<Here>(h, "here").catch(() => undefined);
      if (here) return here;
      const old = await shelf
        .get<Here & Partial<Old>>(h, "mine")
        .catch(() => undefined);
      const where = await shelf
        .get<Pick<Here, "me" | "rest">>(h, "where")
        .catch(() => undefined);
      if (!old && !where) return null;
      return {
        me: where?.me ?? old!.me,
        rest: where?.rest ?? old?.rest ?? [],
        load: old?.load ?? 0,
        closed: old?.closed ?? false,
      };
    },
    /** For numbers: how much is packed, and how much of it is yours. */
    size() {
      let [packed, own] = [0, 0];
      tiles.forEach((t) => (packed += t.all.length));
      mine.forEach((m) => m.forEach((p) => (own += p.length)));
      return { tiles: tiles.size, packed, own };
    },
    free() {
      worker?.stop();
      worker = null;
    },
  };
}
export type Globe = ReturnType<typeof createGlobe>;
void P;
