import assert from "node:assert/strict";
import test from "node:test";
import { merge } from "../app/earth/keep";
import { shape } from "../app/earth/land";
import { LEVELS } from "../app/earth/levels";
import { type Hands, run, start } from "../app/earth/machines";
import { at, Earth, NX, NY, RUBBLE, STEEL } from "../app/earth/matter";
import { waysTo } from "../app/earth/plan";
import { createRoute } from "../app/earth/trail";
import { CLIMBS, FUERTH, NOON, WISH } from "../app/earth/sights";
import { SIGNS, STOPS } from "../app/earth/signs";
import { CASTLE, MARKET } from "../app/earth/town";

const first = new Earth();
shape(first);
const old = new Earth();
shape(old, 7, 1);

test("the landmarks stand, also when somebody leans on them", () => {
  const e = new Earth();
  e.cells.set(first.cells);
  for (const [x, y, z] of [
    [MARKET.x, 52, MARKET.z + 4],
    [NOON.x + 2, 53, NOON.z - 5],
    [CASTLE.x - 4, 68, CASTLE.z - 9],
    [FUERTH.x0 + 30, FUERTH.y + 2, 359],
    [520, FUERTH.y + 2, 359],
    [440, 49, 236],
    [416, 45, 222],
  ])
    e.take(x, y, z);
  for (let i = 0; i < 500; i++) e.step();
  assert.deepEqual(e.falls, []);
  assert.equal(e.cells.indexOf(RUBBLE), -1);
});

test("an older land gets the new places, and keeps what you built", () => {
  // The land as it was, never touched, becomes the new one.
  const same = new Earth();
  assert.ok(merge(same, old.cells));
  assert.ok(same.cells.every((m, i) => m === first.cells[i]));
  // A mast in the yard, and a cellar dug under the market.
  const mine = old.cells.slice();
  const mast = at(306, 60, 178);
  const cellar = at(452, 44, 178);
  mine[mast] = STEEL;
  mine[cellar] = 0;
  const e = new Earth();
  assert.ok(merge(e, mine));
  assert.equal(e.cells[mast], STEEL);
  assert.equal(e.cells[cellar], 0);
  assert.equal(
    e.cells.reduce((n, m, i) => n + +(m !== first.cells[i]), 0),
    2,
    "and nothing else",
  );
  assert.ok(!merge(new Earth(), new Uint8Array(NX * NY + 1)), "damaged");
});

test("every level can be started, and reached on foot", () => {
  const ids = new Set(LEVELS.map((l) => l.id));
  assert.equal(ids.size, LEVELS.length);
  for (const l of LEVELS) {
    assert.ok(l.near || l.when, `${l.id} can be finished`);
    assert.ok(l.de && l.how && l.after);
    const stop = STOPS.find((s) => s.id === l.start);
    assert.ok(stop, `${l.id} starts at ${l.start}`);
    // The ring lies in the ground, and the bed of the creature is a slope.
    if (l.id === "ring" || l.id === "creature") continue;
    const [x, z] = l.at;
    const y = first.top(x, z, l.under);
    const ways = waysTo(first, Math.floor(x), y, Math.floor(z), 170);
    const far = ways.far(stop.x, stop.z);
    assert.ok(far >= 0 && far < 300, `${l.id}: ${far} from ${stop.name}`);
  }
});

test("you can stand at the ring, and at both ends of every climb", () => {
  assert.ok(!first.solid(WISH.x, first.top(WISH.x, WISH.z), WISH.z));
  for (const c of CLIMBS)
    for (const [x, y, z] of [c.low, c.high]) {
      const t = first.top(x, z, y + 1);
      assert.ok(Math.abs(t - y) <= 1, `${c.name}: ${t} instead of ${y}`);
      assert.ok(!first.solid(x, t + 1, z), `${c.name}: room for a head`);
    }
  for (const s of SIGNS) assert.ok(s.de.length < 90, s.title);
});

const QUIET: Hands = { gas: 0, steer: 0, lift: 0, dig: false, dump: false };
/** A thumb that only points at the next corner, and never brakes. */
function drive(from: [number, number], yaw: number, ways: number[][]) {
  const m = start("car", from[0], from[1], first);
  m.yaw = yaw;
  let t = 0;
  let slow = 0;
  for (const [x, z] of ways)
    while (Math.hypot(m.x - x, m.z - z) > 5 && t < 40) {
      const was = [m.x, m.z];
      const to = Math.atan2(x - m.x, z - m.z);
      run(m, first, { ...QUIET, gas: 1, to }, 1 / 60);
      t += 1 / 60;
      if (t > 1 && Math.hypot(m.x - was[0], m.z - was[1]) * 60 < 2)
        slow += 1 / 60;
    }
  return { t, slow };
}
test("a car goes where the thumb points, and gets around the corners", () => {
  const trips: Array<[string, ReturnType<typeof drive>, number]> = [
    ["yard to market", drive([318, 183.5], Math.PI / 2, [[452, 176]]), 10],
    [
      "market to castle",
      drive([455, 176], 0, [
        [475, 144],
        [476, 126],
      ]),
      12,
    ],
    [
      "market to Fürth",
      drive([455, 176], 0, [
        [476, 183],
        [476, 196],
        [476, 280],
        [476, 360],
        [500, 366],
      ]),
      14,
    ],
    [
      "yard to campus",
      drive([318, 183.5], -1.5, [
        [323, 200],
        [323, 384],
        [230, 388],
      ]),
      16,
    ],
  ];
  for (const [name, { t, slow }, most] of trips) {
    assert.ok(t < most, `${name} takes ${t.toFixed(1)} s`);
    assert.ok(slow < 1, `${name} stands still for ${slow.toFixed(1)} s`);
  }
});

const still: Hands = { gas: 0, steer: 0, lift: 0, dig: false, dump: false };

test("a lazy thumb still finds the gate of the old town", () => {
  // It always points straight at the market, and the gate is a little beside.
  for (let i = 0; i < 6; i++) {
    const car = start("car", 314 + i * 1.5, 184 - i, first);
    car.yaw = 1.2 + i * 0.12;
    let to = 0;
    let t = 0;
    const far = () => Math.hypot(456 - car.x, 178 - car.z);
    for (; t < 900 && far() > 9; t++) {
      if (t % 15 === 0) to = Math.atan2(456 - car.x, 178 - car.z);
      run(car, first, { ...still, gas: 1, to }, 1 / 60);
    }
    assert.ok(far() <= 9, `start ${i} ended at ${car.x | 0},${car.z | 0}`);
  }
});

test("the lights on the ground lead a car to every goal", () => {
  const route = createRoute(first);
  for (const stop of STOPS.filter((s) => ["yard", "fuerth"].includes(s.id)))
    for (const level of LEVELS) {
      const [x, z] = level.at;
      route.aim(x, first.top(x, z, level.under), z);
      const car = start("car", stop.x + 0.5, stop.z + 0.5, first);
      car.yaw = stop.yaw;
      let to: number | null = null;
      let t = 0;
      const far = () => Math.hypot(x - car.x, z - car.z);
      for (; t < 60 * 60 && far() > 10; t++) {
        route.work(2500, car.x, car.z);
        if (t % 15 === 0) to = route.way(car.x, car.y, car.z) ?? to;
        if (to !== null) run(car, first, { ...still, gas: 1, to }, 1 / 60);
      }
      assert.ok(
        far() <= 10,
        `${stop.id} → ${level.id}: ${car.x | 0},${car.z | 0}`,
      );
    }
});

test("a house on the street, and the lights go around it", () => {
  const e = new Earth();
  e.cells.set(first.cells);
  const route = createRoute(e);
  const go = () => {
    route.aim(456, 51, 178);
    for (let i = 0; i < 80; i++) route.work(2500, 400, 182);
    return route.path(400, 182, 200);
  };
  const before = go();
  assert.ok(before.length > 40);
  // Across the whole street, except for a gap on one side.
  for (let z = 174; z < 188; z++)
    for (let y = 51; y < 56; y++) e.cells[at(425, y, z)] = STEEL;
  const after = go();
  assert.ok(after.length > before.length);
  assert.ok(after.every(([x, y, z]) => !e.solid(x, y + 1, z)));
});
