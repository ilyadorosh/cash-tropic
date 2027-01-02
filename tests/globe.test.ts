import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createGlobe } from "../app/earth/globe";
import { shelf } from "../app/earth/keep";
import { createMaker, type Maker } from "../app/earth/make";
import { shape as town } from "../app/earth/land";
import { build, type Plan } from "../app/earth/tile";
import { LOCAL } from "../app/earth/works";
import { FLAT, HOMES } from "../app/earth/world";
import {
  AIR,
  ASPHALT,
  at,
  CONCRETE,
  Earth,
  EDGE,
  isBuilt,
  NX,
  NY,
  NZ,
  P,
  PX,
  PZ,
  RAIL,
  ROAD,
} from "../app/engine/matter";
import { decks, put, ride } from "../app/engine/rails";
import { unpack } from "../app/engine/roam";

const map = async (id: string) =>
  JSON.parse(readFileSync(`public/maps/${id}.json`, "utf8")) as Plan;
const made = new Map<string, ReturnType<Maker>>();
const maker = createMaker(map);
/** Every tile is built once, one after the other. */
let last: Promise<unknown> = Promise.resolve();
const by: Maker = (c, r, old) => {
  if (old) return createMaker(map)(c, r, old);
  const k = `${c},${r}`;
  if (!made.has(k)) {
    const next = last.then(() => maker(c, r));
    last = next.catch(() => {});
    made.set(k, next);
  }
  return made.get(k)!;
};
/** One tile, unpacked in a land of its own. */
async function land(c: number, r: number) {
  const t = await by(c, r);
  const e = new Earth();
  const one = new Uint8Array(P * P * NY);
  for (let i = 0; i < PX * PZ; i++) {
    unpack(t.all.subarray(t.from[i], t.from[i + 1]), one);
    e.lay((i % PX) * P, Math.floor(i / PX) * P, new Uint32Array(one.buffer));
  }
  // As in the game, the land goes on behind its edge.
  e.beyond = { get: () => AIR };
  return e;
}

/** The little that is needed of a browser's own database. */
function memory() {
  const all = new Map<string, unknown>();
  const answer = <T>(result: T, then?: () => void) => {
    const ask = { result, onsuccess: null as null | (() => void) };
    queueMicrotask(() => {
      ask.onsuccess?.();
      then?.();
    });
    return ask;
  };
  const store = {
    put: (v: unknown, k: string) => answer(all.set(k, structuredClone(v))),
    get: (k: string) => answer(structuredClone(all.get(k))),
    delete: (k: string) => answer(all.delete(k)),
    getAllKeys: () => answer([...all.keys()]),
  };
  const db = {
    close() {},
    transaction() {
      const t = { objectStore: () => store, oncomplete: null as any };
      queueMicrotask(() => queueMicrotask(() => t.oncomplete?.()));
      return t;
    },
  };
  Object.assign(globalThis, { indexedDB: { open: () => answer(db) } });
  return all;
}

const firm = (e: Earth, x: number, z: number) => {
  // How high the ground is, without trees, houses and whatever stands on it.
  let y = NY - 1;
  while (y > 0 && !(e.get(x, y, z) >= 1 && e.get(x, y, z) <= 4)) y--;
  return y;
};

test("two lands next to each other fit together, and so do their roads", async () => {
  const [town, west, north] = await Promise.all([
    land(0, 0),
    land(-1, 0),
    land(0, -1),
  ]);
  let steps = 0;
  for (let z = 0; z < NZ; z++)
    if (Math.abs(firm(west, NX - 1, z) - firm(town, 0, z)) > 3) steps++;
  for (let x = 0; x < NX; x++)
    if (Math.abs(firm(north, x, NZ - 1) - firm(town, x, 0)) > 3) steps++;
  assert.ok(steps < 30, `${steps} cells of the border don't fit`);
  // The road to the real Fürth goes on where the tile ends, and just as high.
  const road = (e: Earth, x: number) => {
    const on: string[] = [];
    for (let z = 0; z < NZ; z++) {
      const y = e.top(x, z) - 1;
      if ([ASPHALT, EDGE, ROAD].includes(e.get(x, y, z))) on.push(`${y}`);
    }
    return on;
  };
  const [a, b] = [road(west, NX - 1), road(town, 0)];
  assert.ok(a.length >= 7, "there is a road");
  assert.ok(Math.abs(a.length - b.length) < 3);
  assert.ok(Math.abs(Number(a[3]) - Number(b[3])) <= 1, `${a[3]} and ${b[3]}`);
});

test("the same place always looks the same", () => {
  const [a, b] = [new Earth(), new Earth()];
  a.cells.fill(7);
  const [m, n] = [build(a, 0, 1), build(b, 0, 1)];
  assert.deepEqual(m, n);
  assert.equal(Buffer.compare(a.cells, b.cells), 0);
});

test("what was built out there stands, and one stone less is no disaster", async () => {
  // Real Fürth, tulips and mills, the middle of Berlin, and a building site.
  for (const [c, r] of [
    [-1, -1],
    [0, 1],
    [2, -4],
    [1, 2],
  ]) {
    const e = await land(c, r);
    // Everything wakes up at the same time. In the game it never does.
    e.stir(0, 1, 0, NX - 1, NY - 2, NZ - 1);
    const before = e.changes;
    for (let i = 0; i < 2500; i++) e.step();
    assert.equal(e.razed, 0, `something fell in ${c},${r}`);
    assert.ok(e.changes - before < 60, `${e.changes - before} cells moved`);

    let n = 0;
    for (let k = 0; k < 4000 && n < 25; k++) {
      const x = 30 + ((k * 7919) % (NX - 60));
      const z = 30 + ((k * 104729) % (NZ - 60));
      const y = FLAT + 1;
      if (!isBuilt(e.get(x, y, z)) || !isBuilt(e.get(x, y + 1, z))) continue;
      if (e.get(x + 1, y, z) !== AIR && e.get(x, y, z + 1) !== AIR) continue;
      const was = e.razed;
      e.load = 0;
      e.take(x, y, z);
      for (let i = 0; i < 90; i++) e.step();
      assert.ok(e.razed - was < 40, `${e.razed - was} at ${x},${y},${z}`);
      n++;
    }
  }
});

test("the S-Bahn drives on as far as somebody lays the rails", async () => {
  // The edge of the works, and the building site behind it.
  const from = 19 * P;
  const e = new Earth();
  e.slide(from, HOMES.works.r * NZ);
  const one = new Uint8Array(P * P * NY);
  for (const c of [0, 1]) {
    const t = await by(c, HOMES.works.r);
    for (let i = 0; i < PX * PZ; i++) {
      const x = c * NX + (i % PX) * P;
      const z = HOMES.works.r * NZ + Math.floor(i / PX) * P;
      if (!e.holds(x, 0, z)) continue;
      unpack(t.all.subarray(t.from[i], t.from[i + 1]), one);
      e.lay(x, z, new Uint32Array(one.buffer));
    }
  }
  e.beyond = { get: () => AIR };
  const z = HOMES.works.r * NZ + LOCAL.z;
  const train = put(e, "local", [LOCAL.x0 + 60, FLAT - 1, z], [1, 0]);
  /** Until the driver walks to the other end. */
  const end = () => {
    let most = 0;
    for (let i = 0; i < 6000; i++) {
      ride(train, e, [], 1 / 60);
      most = Math.max(most, ...decks(train).map((d) => d.x));
      if (train.wait === 9) break;
    }
    return most;
  };
  const before = end();
  assert.ok(before > NX - 9 && before < NX, `it turns at ${before}`);
  const y = FLAT - 1 + LOCAL.high;
  for (let x = NX; x < NX + 13; x++) {
    assert.equal(e.get(x, y, z), AIR, `nothing in the way at ${x}`);
    assert.equal(e.get(x, y - 1, z), CONCRETE, `the bridge at ${x}`);
    e.paint(at(x, y, z), RAIL);
  }
  // To the other end of the line, and back again.
  end();
  const after = end();
  assert.ok(after > before + 12, `${before}, and then ${after}`);
  for (let i = 0; i < 600; i++) e.step();
  assert.equal(e.razed, 0, "and the bridge holds it");
});

test("you dig far away, drive off until it is forgotten, and come back", async () => {
  const kept = memory();
  const e = new Earth();
  const globe = createGlobe(e, by);
  await globe.open("town", 300, 200);
  const all = () => globe.follow(460, 660, 2000, null);
  await globe.fetch(460, 660);
  globe.jump(460, 660);
  all();
  // A hole, and a tower next to it.
  const [x, z] = [520, 640];
  const top = e.top(x, z);
  for (let y = top - 1; y > top - 6; y--) assert.ok(e.take(x, y, z));
  for (let y = top; y < top + 5; y++) assert.ok(e.give(x + 3, y, z, 6));
  assert.equal(e.top(x, z), top - 5);

  globe.jump(300, 200);
  globe.follow(300, 200, 2000, null);
  assert.equal(e.top(x, z), top - 5, "packed, it is still as you left it");
  await globe.save();
  const mine = [...kept.keys()].filter((k) => k.startsWith("tile "));
  assert.deepEqual(mine, ["tile 0,1"], "only that one was changed");
  const { pieces } = kept.get("tile 0,1") as { pieces: Map<number, any> };
  assert.ok(pieces.size < 4, "and only the pieces that are different");

  // Another day, and the page knows nothing any more.
  const later = new Earth();
  const again = createGlobe(later, by);
  await again.open("town", 300, 200);
  await again.fetch(460, 660);
  again.jump(460, 660);
  again.follow(460, 660, 2000, null);
  assert.equal(later.top(x, z), top - 5);
  assert.equal(later.top(x + 3, z), top + 5);
});

test("over the line between two lands not one cell changes", async () => {
  memory();
  const e = new Earth();
  const globe = createGlobe(e, by);
  await globe.open("town", 460, 420);
  await Promise.all([globe.fetch(460, 700), globe.fetch(460, 980)]);
  globe.jump(460, 700);
  globe.follow(460, 700, 2000, null);
  const line = (shift: number) => {
    const list: number[] = [];
    for (let z = e.z0; z < e.z1; z += 7)
      for (let x = e.x0; x < e.x1; x += 5) list.push(e.top(x, z));
    return [list.length, list.join() + e.get(460, FLAT - 1, 700 - shift)];
  };
  const before = line(0);
  const { x, z } = globe.move("works");
  assert.deepEqual([x, z], [0, HOMES.works.r * NZ]);
  assert.deepEqual(line(z), before);
  const cells = e.cells.slice();
  globe.jump(460, 700 - z);
  globe.follow(460, 700 - z, 2000, null);
  assert.equal(Buffer.compare(cells, e.cells), 0, "and it stays like that");
});

test("what you built before there was a world is still there", async () => {
  const kept = memory();
  const old = new Earth();
  town(old);
  const [x, z] = [200, 250];
  const top = old.top(x, z);
  for (let y = top - 1; y > top - 8; y--) old.take(x, y, z);
  const me = { kind: "foot" as const, x: 210, y: top, z: 250, yaw: 1 };
  await shelf.keep("town", old, me, [], false, undefined);
  // That is how it was counted, before.
  const mine = kept.get("mine") as { version?: number };
  const { VERSION } = await import("../app/earth/land");
  mine.version = VERSION;

  const e = new Earth();
  const globe = createGlobe(e, by);
  const here = await globe.left("town");
  assert.equal(here?.me.x, 210);
  await globe.open("town", 210, 250);
  globe.follow(210, 250, 2000, null);
  assert.equal(e.top(x, z), top - 7);
  await globe.save();
  const { pieces } = kept.get("tile 0,0") as { pieces: Map<number, any> };
  assert.ok(pieces.size < 4, `${pieces.size} pieces are yours`);
  assert.ok(kept.has("mine"), "the old one stays, just in case");
});
