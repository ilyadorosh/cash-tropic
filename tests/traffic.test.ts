import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { start } from "../app/engine/machines";
import { Earth, isPaved, NX, NY, NZ, P, PX, PZ } from "../app/engine/matter";
import { unpack } from "../app/engine/roam";
import { createMaker } from "../app/earth/make";
import { along, createNet } from "../app/earth/streets";
import type { Plan } from "../app/earth/tile";
import { type Around, createTraffic, villages } from "../app/earth/traffic";
import { stroll } from "../app/earth/people";
import { VILLAGES, type Way } from "../app/earth/world";

const maker = createMaker(
  async (id) =>
    JSON.parse(readFileSync(`public/maps/${id}.json`, "utf8")) as Plan,
);
/** The middle of Berlin, and everything you need to drive there. */
const berlin = (async () => {
  const [c, r] = [2, -4];
  const t = await maker(c, r);
  const e = new Earth();
  e.slide(c * NX, r * NZ);
  const one = new Uint8Array(P * P * NY);
  for (let i = 0; i < PX * PZ; i++) {
    unpack(t.all.subarray(t.from[i], t.from[i + 1]), one);
    const [x, z] = [(i % PX) * P, Math.floor(i / PX) * P];
    e.lay(c * NX + x, r * NZ + z, new Uint32Array(one.buffer));
  }
  const net = createNet();
  net.sync(t.streets);
  return { e, net, streets: t.streets, mid: [(c + 0.5) * NX, (r + 0.5) * NZ] };
})();

test("the streets hang together, and lead from town to Berlin", async () => {
  const { net, mid } = await berlin;
  const way = net.way(304, 189, mid[0], mid[1])!;
  const names = way.map((l) => l.path.name);
  for (const name of ["Fürther Straße", "A 73", "Unter den Linden"])
    assert.ok(names.includes(name), `over ${name}: ${names.join(" > ")}`);
  assert.ok(names.includes("A 9") || names.includes("B 2"));
  const sum = (gap: boolean) =>
    way
      .filter((l) => (l.path.kind === "gap") === gap)
      .reduce((n, l) => n + Math.abs(l.to - l.from), 0);
  // Erlangen isn't loaded, so there you have to find your own way.
  assert.ok(sum(true) < sum(false) * 0.3, `${sum(true)} of ${sum(false)}`);
  // One leg ends where the next begins.
  way.slice(1).forEach((l, i) => {
    const a = along(way[i].path, way[i].to);
    const b = along(l.path, l.from);
    assert.ok(
      Math.hypot(a.x - b.x, a.z - b.z) < 9,
      `${names[i]} to ${names[i + 1]}`,
    );
  });
});

test("whoever is on the motorway already just drives on", async () => {
  const { net, mid } = await berlin;
  const a73 = [...net.all()].find((p) => p.name === "A 73")!;
  for (const s of [0.3, 0.5, 0.7]) {
    const at = along(a73, a73.long * s);
    const way = net.way(at.x + 4, at.z, mid[0], mid[1])!;
    const names = way.map((l) => l.path.name || l.path.kind);
    assert.deepEqual(names.slice(0, 2), ["gap", "A 73"], names.join(" > "));
    // And it begins where you are, not at the next junction.
    assert.ok(Math.abs(way[1].from - a73.long * s) < 6, `${way[1].from}`);
  }
  // From a field next to it you take the next road.
  const at = along(a73, a73.long * 0.5);
  const field = net.way(at.x - 60, at.z, mid[0], mid[1])!;
  assert.notEqual(field[1].path.name, "A 73");
});

test("what is forgotten takes its streets along, and they come back", async () => {
  const { streets } = await berlin;
  const net = createNet();
  net.sync([]);
  const only = [...net.all()].length;
  net.sync(streets);
  const all = [...net.all()].length;
  assert.ok(all > only + 80);
  net.sync([]);
  assert.equal([...net.all()].length, only);
  for (const p of net.all())
    for (const t of p.turns) assert.ok([...net.all()].includes(t.to));
  net.sync(streets as Way[]);
  assert.equal([...net.all()].length, all);
});

test("cars keep to their lane, brake for you, and get angry", async () => {
  const { e, net, mid } = await berlin;
  const t = createTraffic(e, net, [13, 15]);
  const on = net.near(mid[0], mid[1], 200, (p) => p.kind === "main")!;
  const q = along(on.path, on.s);
  const you = start("foot", q.x, q.z, e);
  const a: Around = {
    corner: { x: 0, z: 0 },
    you,
    others: [],
    look: [0, 1],
    time: 0,
  };
  const go = (sec: number, each?: () => void) => {
    for (let i = 0; i < sec * 60; i++) {
      a.time += 1 / 60;
      stroll(t.people, e, you, a.time, 1 / 60);
      t.tick(a, 1 / 60);
      each?.();
    }
  };
  go(2);
  const cars = () => t.cars.filter((c) => c.on);
  assert.ok(cars().length > 8, `${cars().length} cars`);
  assert.ok(t.people.filter((p) => p.m.x > -9999).length > 10);

  // Nobody drives through a house, and nobody through each other for long.
  let off = 0;
  let all = 0;
  let inside = 0;
  go(25, () => {
    for (const c of cars()) {
      all++;
      const [x, z] = [Math.floor(c.m.x), Math.floor(c.m.z)];
      if (!e.holds(x, 0, z)) continue;
      if (!isPaved(e.get(x, Math.round(c.m.y) - 1, z))) off++;
      if (e.solid(x, Math.round(c.m.y) + 1, z)) inside++;
    }
  });
  assert.ok(all > 9000);
  assert.ok(
    off / all < 0.04,
    `${((off / all) * 100).toFixed(1)} % off the road`,
  );
  assert.ok(inside / all < 0.004, `${inside} of ${all} in a wall`);

  // You stand in the way of somebody who drives.
  const c = cars()
    .filter((c) => c.make !== "bike" && c.pace > 8)
    .sort((a, b) => b.pace - a.pace)[0];
  const [s, k] = [Math.sin(c.m.yaw), Math.cos(c.m.yaw)];
  Object.assign(you, { x: c.m.x + s * 14, z: c.m.z + k * 14, y: c.m.y });
  const from = { x: you.x, z: you.z };
  go(4, () => {
    Object.assign(you, from);
    t.touch(you, a.time);
  });
  const near = cars().filter(
    (o) => Math.hypot(o.m.x - you.x, o.m.z - you.z) < 12 && o.pace < 1,
  );
  assert.ok(near.length, "somebody waits for you");
  go(3, () => Object.assign(you, from));
  assert.ok(
    cars().some((o) => o.shout),
    "and says so",
  );
});

test("you ask for a car, and its driver walks away", async () => {
  const { e, net, mid } = await berlin;
  const t = createTraffic(e, net, [13, 15]);
  const you = start("foot", mid[0], mid[1], e);
  const a: Around = {
    corner: { x: 0, z: 0 },
    you,
    others: [],
    look: [0, 1],
    time: 0,
  };
  for (let i = 0; i < 120; i++) t.tick(a, 1 / 60);
  const c = t.cars.find((c) => c.on && c.make === "car")!;
  Object.assign(you, { x: c.m.x + 1, y: c.m.y, z: c.m.z + 1 });
  c.pace = 0;
  const offer = t.offer(you);
  assert.equal(offer?.car, c);
  const { coat } = t.lend(c, 3);
  assert.equal(coat, c.coat);
  assert.equal(c.on, false);
  const out = t.people.filter(
    (p) => Math.hypot(p.m.x - c.m.x, p.m.z - c.m.z) < 2 && p.shout,
  );
  assert.equal(out.length, 1);
});

test("the same street counts from another corner, and nobody jumps", async () => {
  const { e, net, mid } = await berlin;
  const t = createTraffic(e, net, [13, 15]);
  const you = start("foot", mid[0], mid[1], e);
  const a: Around = {
    corner: { x: 0, z: 0 },
    you,
    others: [],
    look: [0, 1],
    time: 0,
  };
  for (let i = 0; i < 200; i++) t.tick(a, 1 / 60);
  const where = () => t.cars.map((c) => [c.x, c.z]);
  const before = where();
  // As if you had come over from the works.
  e.recount(0, -928);
  you.z -= 928;
  a.corner = { x: 0, z: 928 };
  t.tick(a, 1 / 60);
  where().forEach(([x, z], i) => {
    if (!t.cars[i].on) return;
    const far = Math.hypot(x - before[i][0], z - before[i][1]);
    assert.ok(far < 1.5, `car ${i} moved ${far}`);
    assert.ok(Math.abs(t.cars[i].m.z - (z - 928)) < 0.01);
  });
  for (const p of t.people)
    if (p.m.x > -9999)
      assert.ok(Math.hypot(p.m.x - you.x, p.m.z - you.z) < 130);
  e.recount(0, 928);
});

test("every village has a name on the map", () => {
  assert.equal(villages().length, VILLAGES.length);
});
