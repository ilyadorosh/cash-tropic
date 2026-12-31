import assert from "node:assert/strict";
import test from "node:test";
import {
  AIR,
  at,
  CONCRETE,
  Earth,
  isBuilt,
  RUBBLE,
  SOIL,
  WATER,
} from "../app/engine/matter";

const land = () => {
  const e = new Earth();
  for (let z = 0; z < 464; z++)
    for (let x = 0; x < 576; x++)
      for (let y = 0; y < 20; y++) e.cells[at(x, y, z)] = SOIL;
  return e;
};
const block = (
  e: Earth,
  [x0, y0, z0]: number[],
  [w, h, d]: number[],
  m: number,
) => {
  for (let z = z0; z < z0 + d; z++)
    for (let y = y0; y < y0 + h; y++)
      for (let x = x0; x < x0 + w; x++) e.cells[at(x, y, z)] = m;
};
const built = (e: Earth) => e.cells.reduce((n, m) => n + Number(isBuilt(m)), 0);

test("a house that came out of the save in the air comes down", () => {
  const e = land();
  // One hangs, one stands, and one leans against a hill.
  block(e, [100, 40, 100], [12, 8, 12], CONCRETE);
  block(e, [200, 20, 100], [12, 8, 12], CONCRETE);
  block(e, [300, 20, 100], [10, 20, 10], SOIL);
  block(e, [310, 30, 100], [6, 4, 10], CONCRETE);
  const all = e.matter();
  e.fresh();
  for (let i = 0; i < 400; i++) e.step();
  assert.equal(e.get(105, 44, 105), AIR);
  assert.equal(e.get(205, 24, 105), CONCRETE);
  assert.equal(e.get(311, 31, 105), CONCRETE);
  assert.equal(e.matter(), all, "nothing is lost");
});

test("a ship on the water is not a house in the air", () => {
  const e = land();
  block(e, [100, 14, 100], [60, 6, 60], WATER);
  block(e, [120, 19, 110], [12, 3, 40], CONCRETE);
  e.fresh();
  for (let i = 0; i < 400; i++) e.step();
  assert.equal(built(e), 12 * 3 * 40);
  assert.deepEqual(e.falls, []);
});

test("a whole quarter in the air is not too large to fall", () => {
  const e = land();
  block(e, [100, 50, 100], [60, 9, 60], CONCRETE);
  e.fresh();
  for (let i = 0; i < 500; i++) e.step();
  assert.equal(built(e), 0);
});

test("a house doesn't stand on the rubble inside itself", () => {
  const e = land();
  // Two floors in the air. The rubble on the lower one carries the upper one.
  block(e, [100, 40, 100], [12, 1, 12], CONCRETE);
  block(e, [100, 41, 100], [1, 1, 12], CONCRETE);
  block(e, [101, 41, 100], [11, 1, 12], RUBBLE);
  block(e, [100, 42, 100], [12, 1, 12], CONCRETE);
  // But a hut on a heap that lies on the ground is fine.
  block(e, [200, 20, 100], [16, 2, 16], RUBBLE);
  block(e, [204, 22, 104], [6, 5, 6], CONCRETE);
  e.fresh();
  for (let i = 0; i < 500; i++) e.step();
  assert.equal(e.get(105, 42, 105), AIR);
  assert.equal(e.get(206, 24, 106), CONCRETE);
});

test("a block of flats doesn't hang on its last corner", () => {
  const e = land();
  const hollow = (x: number, z: number) => {
    for (let f = 0; f < 5; f++) {
      block(e, [x, 20 + f * 4, z], [16, 4, 12], CONCRETE);
      block(e, [x + 1, 20 + f * 4, z + 1], [14, 3, 10], AIR);
    }
  };
  hollow(100, 100);
  hollow(200, 100);
  // Of the first one, everything on the ground is taken but two walls' end.
  for (let z = 100; z < 112; z++)
    for (let x = 100; x < 116; x++)
      for (let y = 20; y < 23; y++) if (x > 101 || z > 101) e.take(x, y, z);
  // Of the other, a gate for a car.
  for (let x = 205; x < 210; x++)
    for (let y = 20; y < 23; y++) e.take(x, y, 100);
  for (let i = 0; i < 500; i++) e.step();
  assert.ok(e.razed > 700, `${e.razed} came down`);
  assert.equal(e.get(114, 39, 110), AIR);
  let other = 0;
  for (let x = 200; x < 216; x++)
    other += Number(e.get(x, 39, 106) === CONCRETE);
  assert.equal(other, 16);
});
