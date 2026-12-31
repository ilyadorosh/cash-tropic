import assert from "node:assert/strict";
import { test } from "node:test";
import { createBuild, type Grip, NOTHING } from "../app/earth/build";
import * as map from "../app/earth/city";
import {
  KINDS,
  pack,
  pieceOf,
  type Place,
  SCALE,
  unpack,
} from "../app/earth/houses";
import {
  AIR,
  ASPHALT,
  at,
  Earth,
  LANE,
  LEAF,
  NX,
  NY,
  NZ,
  RUBBLE,
  SOIL,
  STEEL,
  STONE,
} from "../app/engine/matter";
import { between, pose } from "../app/engine/tilt";
import { G } from "../app/earth/works";

const kind = (id: string) => KINDS.find((k) => k.id === id)!;
const place = (id: string, x: number, y: number, name = id): Place => ({
  ...kind(id),
  id: name,
  name,
  position: { x, y },
});
const plan = (buildings: Place[]) => ({
  map: {
    id: "t",
    name: "T",
    width: 2000,
    height: 2000,
    zones: [],
    roads: [
      {
        id: "r",
        type: "hauptstrasse",
        width: 40,
        points: [
          { x: 0, y: 1000 },
          { x: 2000, y: 1000 },
        ],
      },
    ],
    spawnPosition: { x: 1000, y: 1000 },
  },
  buildings,
  npcs: [],
});
/** A browser with a database behind it, as far as the city needs one. */
function world(first: Place[]) {
  const kept = new Map<string, string>();
  const db = new Map<string, any>();
  const net = { up: true };
  Object.assign(globalThis, {
    localStorage: {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
    },
    fetch: async (url: string, init?: any) => {
      const say = (body: unknown) =>
        ({ ok: net.up, json: async () => body }) as Response;
      if (!url.startsWith("/api/game/city")) {
        const part = url.split("/").pop() as "map" | "buildings" | "npcs";
        return say(structuredClone(plan(first))[part]);
      }
      if (!net.up) return say(null);
      if (init?.method === "POST") {
        const { userId, cityData } = JSON.parse(init.body);
        db.set(userId, cityData);
        return say({});
      }
      const id = new URL(url, "http://x").searchParams.get("userId")!;
      return say({ city: structuredClone(db.get(id) ?? null) });
    },
  });
  // Here it is about your own one. Everybody's has its own tests.
  map.choose("mine");
  return { kept, db, net };
}
/** Hands above the land, straight down: a point on the screen is a cell. */
function hands(e: Earth, mapped = true) {
  let grip: Grip = NOTHING;
  const b = createBuild(e, {
    ray: (x, z) => ({ eye: [x, 95, z], to: [0, -1, 0] }),
    look: { yaw: 0, tilt: 0, zoom: 1 },
    mapped: () => mapped,
    tell: (g) => (grip = g),
    say() {},
    happened() {},
    changed() {},
    buzz() {},
  });
  b.open(300, G, 260);
  const tap = (x: number, z: number) => {
    b.down(1, x, z, false);
    b.up(1, x, z, true);
  };
  const pull = (x: number, z: number, u: number, w: number) => {
    b.down(1, x, z, false);
    for (let i = 1; i <= 8; i++)
      b.move(1, x + ((u - x) * i) / 8, z + ((w - z) * i) / 8);
    b.up(1, u, w, false);
  };
  return { b, tap, pull, grip: () => grip };
}
const middle = (b: Place) => {
  const { p, x, z } = map.boxOf(b);
  return [x + (p.w >> 1) + 0.5, z + (p.d >> 1) + 0.5] as const;
};
const count = (e: Earth, b: Place) => {
  const { p, x, y, z } = map.boxOf(b);
  let same = 0;
  p.cells.forEach((m, n) => {
    const [i, j] = [n % p.w, Math.floor(n / p.w) % p.h];
    const k = Math.floor(n / (p.w * p.h));
    if (m && e.get(x + i, y + j, z + k) === m) same++;
  });
  return same / p.cost;
};

test("every kind of the editor has a building of its own", () => {
  const seen = new Set<string>();
  for (const k of KINDS) {
    const p = pieceOf(place(k.id, 0, 0));
    assert.ok(p.cost > 50 && p.h < NY - G, k.name);
    const again = unpack(pack(p.cells), [p.w, p.h, p.d])!;
    assert.deepEqual(again.cells, p.cells);
    assert.equal(again.cost, p.cells.filter(Boolean).length);
    seen.add(pack(p.cells));
  }
  assert.equal(seen.size, KINDS.length);
  assert.equal(unpack("!", [2, 2, 2]), null);
  assert.equal(unpack("AAAA", [9, 9, 9]), null);
});

test("the map of the editor stands there, and nothing stands on a road", async () => {
  // Two of them were placed right on it.
  world([place("house", 700, 1000), place("man", 1200, 990)]);
  await map.open();
  const e = new Earth();
  map.shape(e);
  for (const b of map.city().buildings) {
    assert.equal(count(e, b), 1, b.name);
    const { p, x, z } = map.boxOf(b);
    for (let k = 0; k < p.d; k++)
      for (let i = 0; i < p.w; i++)
        assert.ok(![ASPHALT, LANE].includes(e.get(x + i, G - 1, z + k)));
  }
  assert.equal(e.get(300, G - 1, Math.round(map.toZ(1000)) - 2), ASPHALT);
});

test("pull it away, turn it, copy it, and take all of it back", async () => {
  world([place("house", 800, 700), place("shop", 1100, 700)]);
  await map.open();
  const e = new Earth();
  map.shape(e);
  const first = e.cells.slice();
  const { b, tap, pull, grip } = hands(e);
  const house = map.city().buildings[0];
  const [x, z] = middle(house);
  tap(x, z);
  assert.equal(grip().name, "house");
  pull(x, z, x + 30, z + 9);
  // It stands on whole cells, so it can be half of one away from the finger.
  const { x: now } = map.city().buildings[0].position;
  assert.ok(Math.abs(now - (800 + 30 / SCALE)) <= 0.5 / SCALE, `${now}`);
  assert.equal(count(e, map.city().buildings[0]), 1);
  assert.equal(e.get(Math.floor(x), G + 3, Math.floor(z)), AIR);
  b.turn();
  assert.equal(map.city().buildings[0].turn, 1);
  b.copy();
  assert.equal(map.city().buildings.length, 3);
  for (const c of map.city().buildings) assert.equal(count(e, c), 1, c.name);
  b.floors(2);
  assert.equal(map.city().buildings[2].floors, kind("house").floors + 2);
  assert.equal(count(e, map.city().buildings[2]), 1);
  for (let i = 0; i < 4; i++) b.undo();
  assert.equal(grip().back, 0);
  assert.equal(map.city().buildings.length, 2);
  assert.ok(first.every((m, i) => m === e.cells[i]));
});

test("a lamp makes room, and comes back when the house moves on", async () => {
  world([place("house", 800, 700)]);
  await map.open();
  const e = new Earth();
  map.shape(e);
  const [lx, lz] = [330, 200];
  for (let y = G; y < G + 5; y++) e.cells[at(lx, y, lz)] = STEEL;
  const { tap, pull } = hands(e);
  const [x, z] = middle(map.city().buildings[0]);
  tap(x, z);
  pull(x, z, lx + 0.5, lz + 0.5);
  assert.equal(map.city().buildings[0].up, undefined);
  assert.notEqual(e.get(lx, G + 2, lz), STEEL);
  const [u, w] = middle(map.city().buildings[0]);
  pull(u, w, u + 40, w);
  assert.equal(e.get(lx, G + 2, lz), STEEL);
});

test("one house on top of another one is still two houses", async () => {
  world([place("hospital", 800, 700), place("tree", 1100, 700)]);
  await map.open();
  const e = new Earth();
  map.shape(e);
  const { tap, pull } = hands(e);
  const [hospital, tree] = map.city().buildings;
  const [x, z] = middle(tree);
  tap(x, z);
  const [u, w] = middle(hospital);
  pull(x, z, u, w);
  const up = map.city().buildings[1].up!;
  assert.ok(up > 4);
  map.survey(e);
  assert.equal(map.city().buildings.length, 2);
  assert.equal(map.city().buildings[0].cells, undefined);
});

test("what you change by hand is kept, and what you flatten is gone", async () => {
  const { db } = world([place("office", 800, 700), place("shop", 1100, 700)]);
  await map.open();
  const e = new Earth();
  map.shape(e);
  const [office, shop] = map.city().buildings;
  const o = map.boxOf(office);
  for (let j = 4; j < 8; j++)
    for (let i = 2; i < 6; i++) e.cells[at(o.x + i, o.y + j, o.z)] = STONE;
  const s = map.boxOf(shop);
  for (let z = 0; z < s.p.d; z++)
    for (let y = 0; y < s.p.h; y++)
      for (let x = 0; x < s.p.w; x++)
        e.cells[at(s.x + x, s.y + y, s.z + z)] = AIR;
  assert.equal(await map.save(e), true);
  const there = db.get(`earth-${map.key()}`);
  assert.equal(there.buildings.length, 1);
  // On another device it looks the same.
  await map.open();
  const other = new Earth();
  map.shape(other);
  assert.equal(other.get(o.x + 3, o.y + 5, o.z), STONE);
  assert.equal(count(other, map.city().buildings[0]), 1);
});

test("without a line it is kept here, and sent later", async () => {
  const { db, net } = world([place("house", 800, 700)]);
  await map.open();
  const e = new Earth();
  map.shape(e);
  assert.equal(await map.save(e), true);
  net.up = false;
  map.city().buildings[0].name = "Home";
  assert.equal(await map.save(e), false);
  assert.ok(map.behind());
  net.up = true;
  await map.open();
  assert.equal(map.city().buildings[0].name, "Home");
  assert.equal(await map.save(e), true);
  assert.equal(db.get(`earth-${map.key()}`).buildings[0].name, "Home");
});

test("whatever comes out of the database, it doesn't break the city", async () => {
  const { db } = world([]);
  await map.open();
  db.set(`earth-${map.key()}`, {
    map: { zones: [{}], roads: [{ points: [{ x: 1 }] }, null], width: "x" },
    buildings: [
      null,
      { position: { x: "a", y: 1 } },
      { position: { x: 1e9, y: 5 }, type: "house" },
      { position: { x: 900, y: 900 }, type: "?", width: "?", floors: "?" },
      { position: { x: 500, y: 500 }, cells: "%", size: [1e9, 1, 1] },
    ],
    npcs: [{}],
  });
  await map.open();
  const e = new Earth();
  map.shape(e);
  map.survey(e);
  assert.ok(map.labels().every((l) => typeof l.text === "string"));
  assert.ok(map.places().stops.every((s) => Number.isFinite(s.x)));
});

test("in the old town you take a wall, a room or a brick", () => {
  const e = new Earth();
  for (let z = 0; z < NZ; z++)
    for (let x = 0; x < NX; x++) e.cells[at(x, G - 1, z)] = 1;
  for (let i = 0; i < 20; i++)
    for (let y = G; y < G + 6; y++) e.cells[at(300 + i, y, 260)] = STONE;
  // A tree leans on it, and stays where it is.
  for (let y = G; y < G + 6; y++) e.cells[at(312, y, 261)] = LEAF;
  const { b, tap, pull, grip } = hands(e, false);
  tap(310.5, 260.5);
  assert.equal(grip().cells, 120);
  b.grip(-1);
  const less = grip().cells;
  assert.ok(less < 120 && less > 1);
  pull(310.5, 260.5, 310.5, 290.5);
  assert.equal(e.get(310, G + 5, 290), STONE);
  b.undo();
  assert.equal(e.get(310, G + 5, 290), AIR);
  assert.equal(e.get(310, G + 5, 260), STONE);
});

test("from a slope to the plain: it gets foundations and stays whole", () => {
  const e = new Earth();
  // The ground rises by one block every two steps, up to x = 330.
  const high = (x: number) => G + Math.max(0, Math.min(15, (x - 300) >> 1));
  for (let z = 0; z < NZ; z++)
    for (let x = 0; x < NX; x++)
      for (let y = 0; y < high(x); y++) e.cells[at(x, y, z)] = SOIL;
  // Four walls that follow the ground, and a flat roof.
  for (let z = 250; z < 262; z++)
    for (let x = 306; x < 324; x++) {
      const edge = x === 306 || x === 323 || z === 250 || z === 261;
      for (let y = high(x); y < G + 22; y++)
        if (edge || y === G + 21) e.cells[at(x, y, z)] = STONE;
    }
  const { b, tap, grip } = hands(e, false);
  const built = () => {
    let n = 0;
    for (const m of e.cells) if (m === STONE) n++;
    return n;
  };
  const rubble = () => e.cells.reduce((n, m) => n + Number(m === RUBBLE), 0);
  const first = built();
  tap(306.5, 256.5);
  assert.equal(grip().cells, first);
  Object.assign(b.focus, { x: 200, z: 200 });
  b.copy();
  const both = built();
  assert.ok(both > first * 2, "the copy has more, because of its foundations");
  // Now pull it over the slope and back, while time goes on.
  const h = b.marks().held!;
  const [x, z] = [h.x + 0.5, h.z + 5.5];
  b.down(1, x, z, false);
  for (let i = 1; i <= 30; i++) {
    b.move(1, x + i * 3, z + i);
    if (!b.lifting) e.step();
  }
  for (let i = 30; i >= 5; i--) {
    b.move(1, x + i * 3, z + i);
    if (!b.lifting) e.step();
  }
  b.up(1, x + 15, z + 5, false);
  for (let i = 0; i < 90; i++) e.step();
  b.check();
  assert.ok(b.marks().held);
  assert.equal(rubble(), 0);
  assert.equal(built(), both);
});

test("a road is laid, crosses another one, and can be taken away", async () => {
  world([place("house", 800, 700)]);
  await map.open();
  const e = new Earth();
  map.shape(e);
  const { b, tap, pull } = hands(e);
  const first = e.cells.slice();
  b.draw(true);
  pull(240.5, 180.5, 240.5, 280.5);
  assert.equal(map.city().map.roads.length, 2);
  assert.equal(e.get(242, G - 1, 200), ASPHALT);
  b.draw(false);
  tap(242.5, 200.5);
  b.remove();
  assert.equal(map.city().map.roads.length, 1);
  assert.notEqual(e.get(242, G - 1, 200), ASPHALT);
  const cross = Math.round(map.toZ(1000)) + 2;
  assert.equal(e.get(240, G - 1, cross), ASPHALT);
  b.undo();
  b.undo();
  assert.ok(first.every((m, i) => m === e.cells[i]));
});

test("the phone tells how far it was turned, however you hold it", () => {
  const deg = Math.PI / 180;
  const near = (a: number, b: number) =>
    assert.ok(Math.abs(a - b) < 0.004, `${a} ${b}`);
  // Upright, and you turn around on your heels.
  let t = between(pose(10, 90, 0), pose(14, 90, 0), 0);
  near(t.yaw, 4 * deg);
  near(t.tilt, 0);
  // Flat on the table, and you turn it like a plate.
  t = between(pose(350, 0, 0), pose(355, 0, 0), 0);
  near(t.roll, 5 * deg);
  // Over the north, where the angle jumps.
  t = between(pose(359, 60, 0), pose(2, 60, 0), 0);
  near(t.yaw, 3 * deg);
  // Nodding, upright and on its side.
  near(between(pose(0, 60, 0), pose(0, 65, 0), 0).tilt, 5 * deg);
  near(between(pose(0, 0, -60), pose(0, 0, -65), 90).tilt, 5 * deg);
  near(Math.hypot(pose(20, 30, 40)[0], ...pose(20, 30, 40).slice(1)), 1);
});
