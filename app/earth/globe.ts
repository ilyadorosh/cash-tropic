import { retouch } from "../engine/map";
import {
  type Earth,
  GRASS,
  NX,
  NY,
  NZ,
  P,
  PX,
  PZ,
  SOIL,
} from "../engine/matter";
import { createRoam, unpack } from "../engine/roam";
import type { Place } from "../engine/keep";
import { shelf } from "./keep";
import type { Tag } from "./lands";
import type { Made, Maker, Old, Tile } from "./make";
import type { Mill } from "./tile";
import { FLAT, type Home, homeAt, HOMES, WORLD } from "./world";

/** Where you are, and what belongs to you, when you come back. */
export interface Here {
  me: Place;
  rest: Place[];
  load: number;
  closed: boolean;
}
type Pieces = Map<number, Uint8Array>;

/** So many tiles around you stay packed in memory. One is half a megabyte. */
const MOST = 16;
/** Your window, and as far as you drive while somebody builds the next tile. */
const LEAD = { x: NX / 2 + 420, z: NZ / 2 + 420 };
/** So many are built at once. Then it can still change its mind. */
const BUSY = 2;

const nameOf = (c: number, r: number) => `${c},${r}`;
const tileAt = (x: number, z: number) =>
  [Math.floor(x / NX), Math.floor(z / NZ)] as const;

/** Somebody in the background who builds what you will see in a moment. */
function builder(): { ask: Maker; stop(): void } {
  const waiting = new Map<
    number,
    { done(m: Made): void; fail(why: Error): void }
  >();
  let n = 0;
  /** If this browser has no such help, the page does it itself. */
  let alone: Promise<Maker> | null = null;
  const w = new Worker(new URL("./world.worker.ts", import.meta.url));
  w.onmessage = ({ data }) => {
    const ask = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.why) ask?.fail(new Error(data.why));
    else ask?.done(data);
  };
  w.onerror = (why) => {
    why.preventDefault();
    alone ??= import("./make").then(({ createMaker }) => createMaker());
    waiting.forEach(({ fail }) => fail(new Error(why.message)));
    waiting.clear();
  };
  const ask: Maker = async (c, r, old) => {
    if (alone) return (await alone)(c, r, old);
    try {
      return await new Promise((done, fail) => {
        waiting.set(++n, { done, fail });
        w.postMessage({ id: n, c, r, old });
      });
    } catch (why) {
      if (!alone) throw why;
      return (await (alone as Promise<Maker>))(c, r, old);
    }
  };
  return { ask, stop: () => w.terminate() };
}

/**
 * The world around your land. What is near is packed in memory, what is around
 * you is unpacked in the one land that is drawn, and everything else is
 * forgotten. What you changed is kept, wherever it is, and only that.
 */
export function createGlobe(e: Earth, by?: Maker) {
  const tiles = new Map<string, Tile>();
  const asked = new Map<string, Promise<void>>();
  /** What you changed, in every tile, piece by piece. */
  const mine = new Map<string, Pieces>();
  /** Tiles whose changes only this page knows. */
  const fresh = new Set<string>();
  /** Counts whenever a tile comes or goes. */
  let news = 0;
  /** Everywhere you have been, from above. Small enough to keep them all. */
  const photos = new Map<string, Uint8Array>();
  /** Where you changed something since the picture was taken. */
  const old = new Set<string>();
  let album: Promise<void> | null = null;
  let worker: ReturnType<typeof builder> | null = null;
  let home: Home = "town";
  let on = false;

  const world = {
    piece(px: number, pz: number) {
      const [c, r] = [Math.floor(px / PX), Math.floor(pz / PZ)];
      const i = px - c * PX + PX * (pz - r * PZ);
      const k = nameOf(c, r);
      const t = tiles.get(k);
      if (!t) return null;
      return mine.get(k)?.get(i) ?? t.all.subarray(t.from[i], t.from[i + 1]);
    },
    keep(px: number, pz: number, p: Uint8Array) {
      const [c, r] = [Math.floor(px / PX), Math.floor(pz / PZ)];
      const k = nameOf(c, r);
      if (!mine.has(k)) mine.set(k, new Map());
      mine.get(k)!.set(px - c * PX + PX * (pz - r * PZ), p);
      fresh.add(k);
      old.add(k);
    },
  };
  interface Photo {
    photo: Uint8Array;
    version: number;
  }
  const roam = createRoam(e, world, { high: FLAT, earth: SOIL, grass: GRASS });
  const read = <T>(land: string, what: string) =>
    shelf.get<T>(land, what).catch(() => undefined);

  /** What you changed there. Once, in a land of its own, or since then. */
  async function yours(c: number, r: number): Promise<Old | undefined> {
    const k = nameOf(c, r);
    if (mine.has(k)) return;
    const own = await read<{ pieces: Pieces }>("town", `tile ${k}`);
    if (own) return void mine.set(k, own.pieces);
    const h = homeAt(c, r);
    return h ? read<Old>(h, "mine") : undefined;
  }
  /** It is built once. After that this browser remembers how it looks. */
  async function bring(c: number, r: number) {
    const k = nameOf(c, r);
    const was = await yours(c, r);
    const [kept, seen] = was
      ? []
      : await Promise.all([
          read<Tile & { version: number }>("town", `made ${k}`),
          photos.has(k) ? undefined : read<Photo>("town", `photo ${k}`),
        ]);
    if (seen?.version === WORLD) frame(k, seen.photo);
    if (kept?.version === WORLD && photos.has(k)) {
      tiles.set(k, kept);
      return void news++;
    }
    const ask = by ?? (worker ??= builder()).ask;
    const { own, whole, photo, ...tile } = await ask(c, r, was);
    tiles.set(k, tile);
    if (own.length) {
      mine.set(k, new Map(own));
      fresh.add(k);
    }
    frame(k, photo);
    news++;
    if (!whole) return;
    const version = WORLD;
    Promise.all([
      shelf.put("town", `made ${k}`, { ...tile, version }),
      shelf.put("town", `photo ${k}`, { photo, version }),
    ]).catch(() => {
      // Then it is built again next time.
    });
  }
  /** A picture for the map, with what you have changed there. */
  function frame(k: string, photo: Uint8Array) {
    photos.set(k, photo);
    if (mine.get(k)?.size) old.add(k);
  }
  function fetchTile(c: number, r: number) {
    const k = nameOf(c, r);
    if (tiles.has(k)) return Promise.resolve();
    let job = asked.get(k);
    if (!job) {
      job = bring(c, r).finally(() => asked.delete(k));
      asked.set(k, job);
    }
    return job;
  }

  /** The corner of your land in the world, in cells. */
  const corner = (h = home) => ({ x: HOMES[h].c * NX, z: HOMES[h].r * NZ });
  const pieces = (h = home) => ({ x: HOMES[h].c * PX, z: HOMES[h].r * PZ });
  const under = (x: number, z: number) => {
    const o = corner();
    return tileAt(o.x + x, o.z + z);
  };

  /** What you will see soon, and first where you are going. */
  function around(x: number, z: number, to: readonly [number, number]) {
    const [c0, r0] = tileAt(x - LEAD.x, z - LEAD.z);
    const [c1, r1] = tileAt(x + LEAD.x, z + LEAD.z);
    const list: Array<[far: number, c: number, r: number]> = [];
    const [ax, az] = [x + to[0] * 200, z + to[1] * 200];
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const k = nameOf(c, r);
        if (tiles.has(k) || asked.has(k)) continue;
        const dx = Math.max(c * NX - ax, 0, ax - (c + 1) * NX);
        const dz = Math.max(r * NZ - az, 0, az - (r + 1) * NZ);
        list.push([Math.hypot(dx, dz), c, r]);
      }
    list.sort((p, q) => p[0] - q[0]);
    for (const [, c, r] of list) {
      if (asked.size >= BUSY) break;
      fetchTile(c, r).catch(() => {});
    }
    if (tiles.size <= MOST) return;
    // The furthest is forgotten. What you changed there is kept.
    let [worst, far] = ["", 0];
    for (const k of tiles.keys()) {
      const [c, r] = k.split(",").map(Number);
      const d = Math.hypot((c + 0.5) * NX - x, (r + 0.5) * NZ - z);
      if (!homeAt(c, r) && d > far) [worst, far] = [k, d];
    }
    if (far > NX * 2 && tiles.delete(worst)) news++;
  }
  function unfold(x: number, z: number, fixed = false) {
    on = true;
    roam.open(pieces(), x, z, fixed);
  }

  return {
    roam,
    world,
    corner,
    get on() {
      return on;
    },
    get home() {
      return home;
    },
    /** Opens the window in this land, or wherever you are around it. */
    async open(h: Home, x: number, z: number) {
      home = h;
      await Promise.all([
        fetchTile(HOMES[h].c, HOMES[h].r),
        fetchTile(...under(x, z)).catch(() => {}),
      ]);
      unfold(x, z);
    },
    /** Is the ground there already? */
    knows: (x: number, z: number) => tiles.has(nameOf(...under(x, z))),
    fetch: (x: number, z: number) => fetchTile(...under(x, z)),
    /** You are somewhere else all at once. */
    jump(x: number, z: number) {
      if (!on) return;
      roam.settle();
      unfold(x, z);
    },
    /** Exactly this one land, with rock around it, for digging together. */
    pin() {
      roam.settle();
      unfold(0, 0, true);
      e.beyond = null;
    },
    /** Some other land is here now. */
    close() {
      if (!on) return;
      on = false;
      roam.settle();
      roam.close();
    },
    /** From now on everything counts from the corner of the other land. */
    move(h: Home) {
      const [a, b] = [pieces(), pieces(h)];
      const [o, p] = [corner(), corner(h)];
      home = h;
      roam.move(b.x - a.x, b.z - a.z);
      return { x: p.x - o.x, z: p.z - o.z };
    },
    /** In every picture a few pieces, and now and then a whole tile. */
    follow(
      x: number,
      z: number,
      most: number,
      look: readonly [number, number] | null,
    ) {
      if (!on) return 0;
      const o = corner();
      if (look) around(o.x + x, o.z + z, look);
      return roam.follow(x, z, most);
    },
    get news() {
      return news;
    },
    /** All the pictures, and which of them are new since you asked. */
    photos() {
      const one = new Uint8Array(P * P * NY);
      const since = [...old];
      old.clear();
      for (const k of since) {
        const photo = photos.get(k);
        if (!photo) continue;
        const now = photo.slice();
        mine.get(k)?.forEach((p, i) => {
          unpack(p, one);
          retouch(now, i, one);
        });
        photos.set(k, now);
      }
      return photos;
    },
    /** Where you were another day, from the shelf. Once is enough. */
    album: () =>
      (album ??= (async () => {
        const all = await shelf.keys("").catch(() => []);
        for (const key of all) {
          const k = /^photo (-?\d+,-?\d+)/.exec(key)?.[1];
          if (!k || photos.has(k)) continue;
          const seen = await read<Photo>("town", `photo ${k}`);
          if (seen?.version === WORLD && !photos.has(k)) frame(k, seen.photo);
        }
      })()),
    /** All streets that begin in the tiles you have, as the world counts. */
    streets: () => Array.from(tiles.values()).flatMap((t) => t.streets),
    /** The sights around here, as you count. */
    tags(x: number, z: number, reach: number): Tag[] {
      const o = corner();
      const all: Tag[] = [];
      tiles.forEach((t) =>
        t.tags.forEach((g) => {
          const p = { ...g, x: g.x - o.x, z: g.z - o.z };
          if (Math.hypot(p.x - x, p.z - z) < reach) all.push(p);
        }),
      );
      return all;
    },
    /** What turns in the wind around here, as you count. */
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
    /** Writes down what you changed since the last time. */
    async save() {
      if (on) roam.settle();
      for (const k of [...fresh]) {
        fresh.delete(k);
        try {
          await shelf.put("town", `tile ${k}`, { pieces: mine.get(k)! });
        } catch (why) {
          fresh.add(k);
          throw why;
        }
      }
    },
    /** The land around this place as it was on the first day. */
    async reset(x: number, z: number) {
      const [c, r] = under(x, z);
      const k = nameOf(c, r);
      const h = homeAt(c, r);
      mine.delete(k);
      fresh.delete(k);
      if (h) await shelf.forget(h, "here").catch(() => {});
      await shelf.drop("town", `tile ${k}`).catch(() => {});
      unfold(x, z);
    },
    stay: (here: Here) => shelf.put(home, "here", here),
    async left(h: Home): Promise<Here | null> {
      const here = await read<Here>(h, "here");
      if (here) return here;
      // From before there was a world.
      const old = await read<Here>(h, "mine");
      const where = await read<Pick<Here, "me" | "rest">>(h, "where");
      const last = where ?? old;
      if (!last) return null;
      return {
        me: last.me,
        rest: last.rest ?? [],
        load: Number(old?.load) || 0,
        closed: !!old?.closed,
      };
    },
    /** For numbers: what is packed, and how much of it is yours. */
    size() {
      let [packed, own] = [0, 0];
      tiles.forEach((t) => (packed += t.all.length));
      mine.forEach((m) => m.forEach((p) => (own += p.length)));
      return { tiles: tiles.size, packed, own, asked: asked.size };
    },
    free() {
      worker?.stop();
      worker = null;
    },
  };
}
export type Globe = ReturnType<typeof createGlobe>;
