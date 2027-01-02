import assert from "node:assert/strict";
import test from "node:test";
import { BRIDGE, CUT, FIELD, GLASSHOUSE, HILL, POT } from "../app/earth/field";
import { merge } from "../app/earth/keep";
import { shape, VERSION } from "../app/earth/land";
import { QUARTER } from "../app/earth/quarter";
import { LEVELS } from "../app/earth/levels";
import { waysTo } from "../app/earth/plan";
import { SIGNS, STOPS } from "../app/earth/signs";
import { at, CARROT, Earth, RUBBLE, STEEL } from "../app/engine/matter";
import { createRoute } from "../app/engine/trail";
import { PLANTS } from "../app/soup/plants";

const land = new Earth();
shape(land);
const copy = () => {
  const e = new Earth();
  e.cells.set(land.cells);
  return e;
};

test("whoever built in the second land finds all of it in the third", () => {
  const old = new Earth();
  shape(old, 7, 2);
  const same = new Earth();
  assert.ok(merge(same, old.cells, 2));
  assert.ok(same.cells.every((m, i) => m === land.cells[i]));
  // A mast in the middle of what is a field now, and a hole in the old forest.
  const mine = old.cells.slice();
  const mast = at(349, 75, 300);
  const hole = at(340, 44, 262);
  assert.equal(mine[mast], 0);
  assert.notEqual(mine[hole], 0);
  mine[mast] = STEEL;
  mine[hole] = 0;
  const e = new Earth();
  assert.ok(merge(e, mine, 2));
  assert.equal(e.cells[mast], STEEL);
  assert.equal(e.cells[hole], 0);
  let other = 0;
  e.cells.forEach((m, i) => (other += +(m !== land.cells[i])));
  assert.equal(other, 2, "and everything else is new");
});

test("whoever dug in the third land gets the quarter that turns as well", () => {
  const old = new Earth();
  shape(old, 7, 3);
  // A tower of theirs where the houses are now, and a hole next to it.
  const mine = old.cells.slice();
  const { x, z, y } = QUARTER;
  for (let j = 0; j < 20; j++) mine[at(x, y + j, z)] = STEEL;
  const hole = at(x + 80, y - 6, z + 30);
  assert.notEqual(mine[hole], 0);
  mine[hole] = 0;
  const e = new Earth();
  assert.ok(merge(e, mine, 3));
  for (let j = 0; j < 20; j++) assert.equal(e.cells[at(x, y + j, z)], STEEL);
  assert.equal(e.cells[hole], 0);
  let other = 0;
  e.cells.forEach((m, i) => (other += +(m !== land.cells[i])));
  assert.equal(other, 21, "and everything else is new");
  assert.equal(VERSION, 4, "a new version needs a test like this one");
});

test("everything in the field can go into the soup, and has a sign", () => {
  const here = [...CUT, ...HILL].map(([id]) => id).concat("tomato");
  assert.equal(new Set(here).size, here.length);
  for (const id of here)
    assert.ok(
      PLANTS.some((p) => p.id === id),
      id,
    );
  assert.deepEqual(
    SIGNS.flatMap((s) => s.plant ?? []).sort(),
    here.slice().sort(),
  );
});

test("you get to every plant on foot, from the bridge and from the town", () => {
  const stop = STOPS.find((s) => s.id === "field")!;
  const yard = STOPS.find((s) => s.id === "yard")!;
  assert.ok(stop.x > BRIDGE.x1, "you arrive where you can see all of it");
  const top = land.top(stop.x, stop.z);
  const ways = waysTo(land, Math.floor(stop.x), top, Math.floor(stop.z), 260);
  assert.ok(ways.far(yard.x, yard.z) > 0, "the yard");
  for (const s of SIGNS.filter((q) => q.plant)) {
    // Firm ground below it, and nothing grows through it.
    assert.ok(land.solid(s.x, s.y - 1, s.z), `${s.title} floats`);
    assert.ok(!land.solid(s.x, s.y, s.z), `${s.title} is buried`);
    const far = ways.far(Math.floor(s.x), Math.floor(s.z) + 1);
    assert.ok(far > 0 && far < 200, `${s.title}: ${far}`);
  }
  assert.ok(ways.far(POT.x - 5, POT.z) > 0, "the pot");
  const level = LEVELS.find((l) => l.id === "harvest")!;
  assert.equal(level.when, "pot");
});

test("the garden is no shortcut for cars", () => {
  const route = createRoute(land);
  route.aim(474, land.top(474, 237), 237);
  for (let i = 0; i < 600; i++) route.work(20, 316, 388);
  const way = route.path(316, 388, 900);
  assert.ok(way.length > 300);
  const { x0, z0, z1 } = FIELD;
  assert.ok(
    !way.some(([x, , z]) => x > x0 && x < BRIDGE.x1 && z > z0 && z < z1),
  );
});

test("the knife went straight through: roots show, and nothing hangs out", () => {
  const { cut, y, low, z0, z1 } = FIELD;
  for (let z = z0 + 6; z < z1 - 6; z++)
    for (let h = low; h < y; h++) {
      assert.equal(land.cells[at(cut, h, z)], 0, `${z} ${h}`);
      assert.notEqual(land.cells[at(cut - 1, h, z)], 0, `${z} ${h}`);
    }
  const [, z] = CUT.find(([id]) => id === "carrot")!;
  const root = Array.from(
    { length: y - low },
    (_, h) => land.cells[at(cut - 1, low + h, z + 2)],
  );
  assert.ok(root.filter((m) => m === CARROT).length > 3);
});

test("pot, glasshouse and bridge stand, also when somebody leans on them", () => {
  const e = copy();
  const floor = land.top(POT.x + 5, POT.z);
  assert.ok(e.take(POT.x + 3, floor + 3, POT.z));
  assert.ok(e.take(GLASSHOUSE.x, floor + 3, GLASSHOUSE.z + 7));
  assert.ok(e.take(BRIDGE.x0 + 9, FIELD.low - 1, BRIDGE.z - 1));
  for (let i = 0; i < 500; i++) e.step();
  assert.deepEqual(e.falls, []);
  assert.equal(e.cells.indexOf(RUBBLE), -1);
});
