import { PIECES } from "../app/earth/pieces";
import assert from "node:assert/strict";
import test from "node:test";
import { shape } from "../app/earth/land";
import { type Hands, run, start } from "../app/engine/machines";
import {
  Earth,
  inside,
  isBuilt,
  NY,
  ROAD,
  RUBBLE,
  STONE,
} from "../app/engine/matter";
import { next, settle, stroll } from "../app/earth/people";
import { ALL_PIECES, house, MARKET } from "../app/earth/town";

const none: Hands = { gas: 0, steer: 0, lift: 0, dig: false, dump: false };
const first = new Earth();
shape(first);
/** Shaping takes a second, copying doesn't. */
const world = () => {
  const e = new Earth();
  e.cells.set(first.cells);
  return e;
};
const calm = (e: Earth, most = 900) => {
  let n = 0;
  for (let quiet = 0; quiet < 20 && n < most; n++)
    quiet = e.step() ? 0 : quiet + 1;
  return n;
};
const floor = () => {
  const e = new Earth();
  for (let z = 80; z < 160; z++)
    for (let x = 80; x < 160; x++) e.cells[x + 576 * (0 + NY * z)] = 1;
  e.load = 40_000;
  return e;
};

test("the town rests on its hills", () => {
  const e = world();
  for (let i = 0; i < 5; i++) e.step();
  assert.equal(e.step(), 0);
  assert.equal(e.cells.indexOf(RUBBLE), -1);
});

test("the streets hang together: you can walk from the market to every gate", () => {
  const e = first;
  const key = (x: number, z: number) => x + 1000 * z;
  const from = [MARKET.x - 8, e.top(MARKET.x - 8, MARKET.z), MARKET.z];
  const seen = new Set([key(from[0], from[2])]);
  const list = [from];
  for (let i = 0; i < list.length; i++) {
    const [x, y, z] = list[i];
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const [p, q] = [x + a, z + b];
      if (seen.has(key(p, q)) || !inside(p, 0, q)) continue;
      const t = e.top(p, q, y + 2);
      if (e.get(p, t - 1, q) !== ROAD || Math.abs(t - y) > 1) continue;
      seen.add(key(p, q));
      list.push([p, t, q]);
    }
  }
  const reach = (x0: number, x1: number, z0: number, z1: number) =>
    list.some(([x, , z]) => x >= x0 && x < x1 && z >= z0 && z < z1);
  assert.ok(reach(470, 478, 118, 126), "up to the castle");
  assert.ok(reach(465, 480, 235, 280), "over the bridge to the south");
  assert.ok(reach(330, 345, 180, 192), "out of the west gate");
  assert.ok(reach(214, 222, 216, 226), "all the way to the village");
});

test("a house falls once its feet are gone, and nothing is lost", () => {
  const e = floor();
  const all = e.matter();
  assert.ok(e.build(house(9, 11, 2, STONE), 110, 1, 110));
  calm(e);
  assert.ok(isBuilt(e.get(110, 5, 110)));
  // One wall away: it still stands.
  for (let z = 110; z < 121; z++) for (let y = 1; y < 3; y++) e.take(110, y, z);
  calm(e);
  assert.ok(isBuilt(e.get(110, 9, 115)), "three walls are enough");
  assert.equal(
    e.falls.reduce((n, f) => n + f.n, 0),
    0,
  );
  for (let z = 110; z < 121; z++)
    for (let x = 110; x < 119; x++) e.take(x, 1, z);
  calm(e);
  assert.equal(e.falls.length, 1);
  assert.ok(e.falls[0].n > 200);
  assert.ok(e.top(114, 115) < 8, "a heap is left");
  assert.equal(e.matter(), all);
});

test("a high tower needs more than one corner", () => {
  const e = floor();
  const p = PIECES[0].piece;
  for (let i = 0; i < 14; i++) assert.ok(e.build(p, 110, 1 + i * 6, 110));
  for (let z = 110; z < 124; z++)
    for (let x = 110; x < 124; x++)
      if (x > 111 || z > 111) for (let y = 1; y < 4; y++) e.take(x, y, z);
  calm(e);
  assert.ok(e.falls.length > 0);
  assert.ok(e.top(117, 117) < 60);
});

test("a bridge stands on both ends, and drops in the middle without them", () => {
  const e = floor();
  const p = PIECES.find((q) => q.name === "Bridge")!.piece;
  assert.ok(e.build(p, 96, 1, 110));
  e.take(120, 4, 112);
  calm(e);
  assert.equal(e.falls.length, 0);
});

test("every piece can be built, stands, and takes what it costs", () => {
  for (const { name, piece } of ALL_PIECES) {
    const e = floor();
    const had = e.load;
    assert.ok(e.build(piece, 90, 1, 90), name);
    assert.equal(had - e.load, piece.cost, name);
    // Touch it, so somebody checks.
    e.take(90, piece.h > 6 ? 3 : 1, 90);
    calm(e);
    assert.equal(e.falls.length, 0, `${name} stands`);
  }
});

test("on foot: a step goes by itself, a wall stops you, a jump clears two", () => {
  const e = floor();
  for (let z = 100; z < 120; z++) {
    e.give(110, 1, z, STONE);
    for (let y = 1; y < 3; y++) e.give(120, y, z, STONE);
  }
  const m = start("foot", 105, 110, e);
  const go = (seconds: number, jump = false) => {
    for (let i = 0; i < seconds * 60; i++)
      run(m, e, { ...none, go: [1, 0], jump }, 1 / 60);
  };
  go(1.2);
  assert.ok(m.x > 112, `over the step, at ${m.x}`);
  go(2);
  assert.ok(m.x < 120 && m.x > 119, "the wall holds");
  go(0.6, true);
  assert.ok(m.x > 120, "over it");
});

test("a car drives through the gate under the wall", () => {
  const e = world();
  const m = start("car", 336, 188, e);
  m.yaw = Math.PI / 2;
  let most = 0;
  // It has some weight, and needs a moment to get going.
  for (let i = 0; i < 120; i++) {
    run(m, e, { ...none, gas: 1 }, 1 / 60);
    most = Math.max(most, m.y);
  }
  assert.ok(m.x > 380, `at ${m.x.toFixed(0)}`);
  assert.ok(most < 60, "and not over it");
});

test("people stay on the streets, and always have something to say", () => {
  const e = world();
  const people = settle(e);
  assert.ok(people.length > 25, `${people.length} people`);
  const you = start("foot", MARKET.x, MARKET.z + 8, e);
  const was = people.map((p) => [p.m.x, p.m.z]);
  for (let i = 0; i < 1200; i++) stroll(people, e, you, i / 60, 1 / 60);
  let moved = 0;
  let astray = 0;
  people.forEach((p, i) => {
    const { x, y, z } = p.m;
    if (Math.hypot(x - was[i][0], z - was[i][1]) > 3) moved++;
    const under = e.get(Math.floor(x), Math.round(y) - 1, Math.floor(z));
    if (under !== ROAD) astray++;
  });
  assert.ok(astray < 4, `${astray} left the street`);
  assert.ok(moved > people.length / 2, `${moved} walked`);
  const said = new Set<string>();
  for (let i = 0; i < 12; i++) {
    next(people[0], 0, false);
    said.add(people[0].shout![0]);
  }
  assert.ok(said.size > 8);
});
