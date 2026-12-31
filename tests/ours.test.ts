import assert from "node:assert/strict";
import test from "node:test";
import { createBuild } from "../app/earth/build";
import * as map from "../app/earth/city";
import { KINDS, pack, type Place } from "../app/earth/houses";
import { AIR, at, Earth, STONE } from "../app/engine/matter";
import { type Change, tidy } from "../app/earth/ours";
import { G } from "../app/earth/works";

const place = (id: string, x: number, y: number, name = id): Place => ({
  ...KINDS.find((k) => k.id === id)!,
  id: name,
  name,
  position: { x, y },
});
/** The map of the editor, and the layer that everybody writes on. */
function world(first: Place[]) {
  const kept = new Map<string, string>();
  const all = new Map<string, Change["v"]>();
  const log: Array<Change & { r: number }> = [];
  const net = { up: true, posts: 0 };
  const write = (id: string, v: Change["v"]) => {
    const c = tidy({ id, v })!;
    all.set(c.id, c.v);
    log.push({ ...c, r: log.length + 1 });
  };
  const since = (from: number) =>
    from
      ? {
          rev: log.length,
          items: log.filter((c) => c.r > from).map(({ id, v }) => ({ id, v })),
        }
      : {
          rev: log.length,
          all: true,
          items: Array.from(all, ([id, v]) => ({ id, v })),
        };
  const base: Record<string, unknown> = {
    map: {
      width: 2000,
      height: 2000,
      zones: [],
      roads: [],
      spawnPosition: { x: 1000, y: 1000 },
    },
    buildings: first,
    npcs: [],
  };
  Object.assign(globalThis, {
    localStorage: {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
    },
    fetch: async (url: string, init?: any) => {
      const say = (body: unknown) =>
        ({ ok: true, json: async () => structuredClone(body) }) as Response;
      if (!url.startsWith("/api/earth/ours"))
        return say(base[url.split("/").pop()!]);
      if (!net.up) throw new Error("no line");
      if (init?.method === "POST") {
        net.posts++;
        const { since: from, changes } = JSON.parse(init.body);
        changes.forEach((c: Change) => write(c.id, c.v));
        return say(since(from));
      }
      return say(
        since(Number(new URL(url, "http://x").searchParams.get("since"))),
      );
    },
  });
  map.choose("ours");
  return { all, log, net, write, base };
}
async function city() {
  await map.open();
  const e = new Earth();
  map.shape(e);
  e.laid = new Set();
  const b = createBuild(e, {
    ray: (x, z) => ({ eye: [x, 95, z], to: [0, -1, 0] }),
    look: { yaw: 0, tilt: 0, zoom: 1 },
    mapped: () => true,
    tell() {},
    say() {},
    happened() {},
    changed() {},
    buzz() {},
  });
  b.open(200, G, 300);
  const meet = (busy = false) => map.meet(e, b.swap, () => busy);
  return { e, b, meet };
}
const find = (id: string) => map.city().buildings.find((b) => b.id === id);
const stands = (e: Earth, b: Place) => {
  const { p, x, y, z } = map.boxOf(b);
  let same = 0;
  p.cells.forEach((m, n) => {
    const [i, j] = [n % p.w, Math.floor(n / p.w) % p.h];
    const k = Math.floor(n / (p.w * p.h));
    if (m && e.get(x + i, y + j, z + k) === m) same++;
  });
  return same / p.cost;
};

test("only what a house is made of gets in", () => {
  const good = tidy({
    id: "b:x",
    v: {
      ...place("house", 10.123, 20),
      name: "Something rude",
      description: "And more of it",
      extra: 1,
    },
  })!;
  assert.deepEqual(Object.keys(good.v!).sort(), [
    "color",
    "floors",
    "height",
    "id",
    "position",
    "type",
    "width",
  ]);
  assert.equal((good.v as Place).position.x, 10.1);
  for (const bad of [
    { id: "x", v: null },
    { id: "b:" + "x".repeat(60), v: null },
    { id: 'b:"]', v: null },
    { id: "b:x", v: { type: "tank", position: { x: 1, y: 1 } } },
    { id: "b:x", v: { type: "house", position: { x: "1", y: null } } },
    { id: "b:x", v: { ...place("house", 1, 1), cells: "%%", size: [1, 1, 1] } },
    { id: "b:x", v: { ...place("house", 1, 1), cells: "AA", size: [999, 1] } },
    { id: "r:x", v: { points: [{ x: 1, y: 1 }] } },
  ])
    assert.equal(tidy(bad), null, JSON.stringify(bad).slice(0, 60));
});

test("what you build goes out, and what the others build comes in", async () => {
  const { all, net, write, base } = world([place("office", 800, 700)]);
  const before = JSON.stringify(base);
  const { e, b, meet } = await city();
  await meet();
  assert.equal(net.posts, 0, "nothing changed, nothing is sent");
  b.add("church");
  const mine = map.city().buildings[1];
  await meet();
  assert.equal((all.get(`b:${mine.id}`) as Place).type, "church");
  // Somebody else puts a shop there, and moves your office.
  write("b:shop", place("shop", 1200, 1200));
  write("b:office", { ...place("office", 800, 1300), turn: 1 });
  const old = map.boxOf(find("office")!);
  const { news } = await meet();
  assert.equal(news.length, 2);
  assert.equal(find("shop")!.name, "Shop", "without a name it says what it is");
  assert.equal(find("office")!.name, "office", "this one is from the editor");
  for (const id of ["shop", "office", mine.id])
    assert.equal(stands(e, find(id)!), 1, id);
  assert.equal(e.get(old.x, old.y, old.z), AIR, "it doesn't stand there twice");
  // Your step back takes your church, and not their shop.
  b.undo();
  assert.equal(find(mine.id), undefined);
  assert.equal(stands(e, find("shop")!), 1);
  await meet();
  assert.equal(all.get(`b:${mine.id}`), null);
  assert.ok(all.get("b:shop"));
  assert.equal(JSON.stringify(base), before, "the editor keeps its own map");
});

test("what you knock down is gone for everybody, and what you lay stays", async () => {
  const { all } = world([place("house", 800, 700), place("shop", 1200, 700)]);
  const { e, meet } = await city();
  const { p, x, y, z } = map.boxOf(find("house")!);
  for (let k = 0; k < p.d; k++)
    for (let j = 0; j < p.h; j++)
      for (let i = 0; i < p.w; i++) e.take(x + i, y + j, z + k);
  // And a small wall, laid by hand in the middle of nowhere.
  for (let i = 0; i < 5; i++) e.give(150 + i, G, 400, STONE);
  await meet();
  assert.equal(all.get("b:house"), null);
  assert.equal(all.has("b:shop"), false, "nobody touched the shop");
  const wall = Array.from(all.values()).find((v) => v && "size" in v) as Place;
  assert.deepEqual(wall.size, [5, 1, 1]);
  // Somebody comes for the first time.
  const { e: other } = await city();
  assert.equal(other.get(x + 1, y, z), AIR);
  assert.equal(other.cells[at(152, G, 400)], STONE);
});

test("a ruin that falls while you only look stays as it was for the others", async () => {
  // Somebody has left the upper half of a house hanging in the air.
  const { all, net, write } = world([place("house", 800, 700)]);
  const first = await city();
  const { p, x, y, z } = map.boxOf(find("house")!);
  const cells = p.cells.map((m, n) => (Math.floor(n / p.w) % p.h < 4 ? 0 : m));
  const ruin = {
    ...find("house")!,
    cells: pack(cells),
    size: [p.w, p.h, p.d] as [number, number, number],
  };
  write("b:house", ruin);
  const kept = JSON.stringify(all.get("b:house"));
  await first.meet();
  // You come, and it comes down before your eyes.
  const { e, meet } = await city();
  for (let k = 0; k < p.d; k++)
    for (let i = 0; i < p.w; i++)
      e.stir(x + i, y + 4, z + k, x + i, y + 4, z + k);
  for (let i = 0; i < 600; i++) e.step();
  assert.ok(e.razed > 0, "it fell");
  const posts = net.posts;
  await meet();
  await meet();
  assert.equal(net.posts, posts, "nothing was sent");
  assert.equal(JSON.stringify(all.get("b:house")), kept);
  assert.equal(map.behind(), false);
  // Clear it away with your own hands, and everybody gets to know.
  for (let j = 0; j < p.h; j++)
    for (let k = 0; k < p.d; k++)
      for (let i = 0; i < p.w; i++) e.take(x + i, y + j, z + k);
  await meet();
  assert.equal(all.get("b:house"), null);
});

test("without a line it waits, and nothing is lost", async () => {
  const { all, net, write } = world([place("house", 800, 700)]);
  const { b, meet } = await city();
  net.up = false;
  b.add("shop");
  const { id } = map.city().buildings[1];
  assert.equal((await meet()).sent, false);
  assert.ok(map.behind());
  // You close it, and come back when there is a line again.
  net.up = true;
  write("b:tree", place("tree", 1500, 1500));
  const back = await city();
  assert.ok(find(id) && find("tree"));
  assert.ok(map.behind());
  await back.meet();
  assert.ok(all.get(`b:${id}`));
  assert.equal(map.behind(), false);
});

test("news wait while you hold something in your hand", async () => {
  const { write } = world([place("house", 800, 700)]);
  const { e, meet } = await city();
  await meet();
  write("b:shop", place("shop", 1200, 1200));
  assert.equal((await meet(true)).news.length, 0);
  assert.equal(find("shop"), undefined);
  assert.equal((await meet()).news.length, 1);
  assert.equal(stands(e, find("shop")!), 1);
});
