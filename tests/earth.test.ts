import { PIECES } from "../app/earth/pieces";
import assert from "node:assert/strict";
import test from "node:test";
import { RING, ringAt, shape } from "../app/earth/land";
import {
  BORE,
  run,
  spot,
  start,
  tip,
  type Hands,
} from "../app/engine/machines";
import {
  AIR,
  at,
  CONCRETE,
  DIRT,
  Earth,
  NX,
  NZ,
  turned,
  WATER,
} from "../app/engine/matter";

const none: Hands = { gas: 0, steer: 0, lift: 0, dig: false, dump: false };
const wet = (e: Earth) =>
  e.cells.reduce((n, m) => n + (m === WATER ? 1 : 0), 0);
const world = () => {
  const e = new Earth();
  shape(e);
  return e;
};

test("the land rests, and the ring lies under solid ground", () => {
  const e = world();
  for (let i = 0; i < 5; i++) e.step();
  assert.equal(e.step(), 0, "nothing moves until somebody digs");
  for (let i = 0; i < RING.parts; i++) {
    const p = ringAt(i);
    assert.ok(e.solid(p.x, p.y, p.z));
    assert.ok(e.top(p.x, p.z) > RING.y + 9, `part ${i} is covered`);
  }
});

test("dirt falls into a heap, and the slope is no wall", () => {
  const e = new Earth();
  e.load = 3000;
  for (let i = 0; i < 200 && e.load; i++) {
    e.pour(100, 60, 100, 3, 50);
    e.step();
  }
  let n = 0;
  while (e.step() && ++n < 400);
  assert.ok(n < 400, "it comes to rest");
  assert.equal(e.load, 0);
  assert.equal(e.matter(), 3000);
  const peak = e.top(100, 100);
  assert.ok(peak > 8 && peak < 22, `a heap ${peak} high`);
  for (let x = 80; x < 120; x++)
    assert.ok(Math.abs(e.top(x, 100) - e.top(x + 1, 100)) <= 2);
});

test("every machine moves matter, none makes any", () => {
  const e = world();
  const all = e.matter();
  const water = wet(e);
  for (const kind of ["wheel", "dozer", "borer", "lifter"] as const) {
    const m = start(kind, 140, 150, e);
    for (let i = 0; i < 360; i++) {
      run(
        m,
        e,
        {
          gas: 1,
          steer: Math.sin(i / 40) * 0.6,
          lift: kind === "borer" ? -1 : Math.sin(i / 25),
          dig: i % 90 < 60,
          dump: i % 90 >= 60,
        },
        1 / 60,
      );
      e.step();
      assert.ok(m.x > 0 && m.x < NX && m.z > 0 && m.z < NZ && m.y >= 0);
    }
    assert.equal(e.matter(), all, `${kind} keeps the sum`);
    assert.equal(wet(e), water, `${kind} keeps the water`);
  }
});

test("the wheel eats a hill in seconds", () => {
  const e = world();
  const m = start("wheel", 150, 150, e);
  m.pitch = -0.45;
  for (let i = 0; i < 180; i++) {
    run(m, e, { ...none, gas: 0.4, dig: true }, 1 / 60);
    e.step();
  }
  assert.ok(e.load > 2500, `${e.load} cells in three seconds`);
  assert.ok(tip(m).x > 150);
});

test("the dozer leaves a flat way behind it", () => {
  const e = new Earth();
  for (let z = 80; z < 140; z++)
    for (let x = 60; x < 200; x++)
      for (let y = 0; y < 10 + (x > 100 && x < 120 ? 3 : 0); y++)
        e.cells[at(x, y, z)] = DIRT;
  const all = e.matter();
  const m = start("dozer", 80, 110, e);
  for (let i = 0; i < 150; i++) {
    run(m, e, { ...none, gas: 1, dig: true }, 1 / 60);
    e.step();
  }
  assert.ok(m.x > 118, `it came through, to ${m.x.toFixed(0)}`);
  assert.ok(e.top(108, 110) <= 11, "the bump is gone");
  assert.equal(e.matter(), all);
  assert.equal(e.load, 0);
});

test("the borer closes the whole ring by itself, once it is on it", () => {
  const e = world();
  const all = e.matter();
  e.guide = RING;
  const m = start("borer", RING.x + RING.r, RING.z, e);
  m.y = RING.y - BORE;
  m.yaw = 0;
  let steps = 0;
  const done = () => {
    for (let i = 0; i < RING.parts; i++) {
      const p = ringAt(i);
      if (e.solid(p.x, p.y, p.z)) return false;
    }
    return true;
  };
  while (steps < 60 * 60 && !(steps % 30 === 0 && done())) {
    run(m, e, { ...none, gas: 1, dig: true, dump: e.load > 40_000 }, 1 / 60);
    e.step();
    steps++;
  }
  assert.ok(steps < 60 * 50, `closed after ${(steps / 60).toFixed(0)} seconds`);
  assert.equal(e.matter(), all);
  // It is a tube: concrete above it, air within.
  const p = ringAt(30);
  assert.equal(e.get(Math.round(p.x), Math.round(p.y), Math.round(p.z)), AIR);
  let up = Math.round(p.y);
  while (!e.solid(p.x, up, p.z)) up++;
  assert.equal(e.get(Math.floor(p.x), up, Math.floor(p.z)), CONCRETE);
});

test("floors stack, and a tower can be copied and pasted", () => {
  const e = world();
  e.load = 20_000;
  const all = e.matter();
  const m = start("lifter", 185, 160, e);
  m.y = 90;
  const floor = PIECES[0].piece;
  for (let i = 0; i < 6; i++) {
    const s = spot(m, e, floor);
    assert.ok(e.build(floor, s.x, s.y, s.z));
  }
  const base = spot(m, e, floor).y;
  const tower = e.copy(185, base - 9, 160, 14)!;
  assert.equal(tower.h, 36);
  assert.equal(tower.cost, floor.cost * 6);
  m.x = 220;
  const s = spot(m, e, turned(tower));
  assert.ok(e.build(turned(tower), s.x, s.y, s.z));
  assert.equal(e.load, 20_000 - floor.cost * 12);
  assert.equal(e.matter(), all);
  e.load = 3;
  assert.ok(!e.build(floor, 10, 80, 10), "nothing is built from nothing");
});

test("a turned piece turned four times is itself", () => {
  const p = PIECES[1].piece;
  assert.deepEqual(turned(turned(turned(turned(p)))), p);
});

test("a busy moment stays far below a frame", () => {
  const e = world();
  e.load = 20_000;
  for (let i = 0; i < 30; i++) {
    e.pour(150, 80, 150, 12, 500);
    e.step();
  }
  const t = performance.now();
  for (let i = 0; i < 60; i++) e.step();
  const each = (performance.now() - t) / 60;
  console.log(`# ${each.toFixed(2)} ms a step`);
  assert.ok(each < 12);
});
