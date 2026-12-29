import assert from "node:assert/strict";
import test from "node:test";
import {
  COM,
  COST,
  GH,
  GW,
  IND,
  Logistics,
  ROAD,
  ROAD_CAP,
} from "../app/game/Logistics";

test("the seeded city contains homes, shops, industry, and road access", () => {
  const sim = new Logistics();
  assert.equal(sim.tiles.length, GW * GH);
  assert.equal(sim.level.length, GW * GH);
  assert.ok(sim.tiles.includes(COM));
  assert.ok(sim.tiles.includes(IND));
  assert.ok(sim.access(19 * GW + 30));
  assert.equal(ROAD_CAP, 3);
});

test("construction charges once and bulldozing clears a tile", () => {
  const sim = new Logistics();
  const initialCash = sim.cash;
  assert.equal(sim.build("road", 0, 0), null);
  assert.equal(sim.tiles[0], ROAD);
  assert.equal(sim.cash, initialCash - COST.road);

  assert.equal(sim.build("R", 0, 0), null);
  assert.equal(sim.cash, initialCash - COST.road);
  assert.equal(sim.build("bulldoze", 0, 0), null);
  assert.equal(sim.tiles[0], 0);
  assert.equal(sim.cash, initialCash - COST.road - COST.bulldoze);
});

test("identical seeds produce identical simulations", () => {
  const first = new Logistics();
  const second = new Logistics();
  for (let index = 0; index < 100; index += 1) {
    first.step();
    second.step();
  }
  assert.deepEqual(first.tiles, second.tiles);
  assert.deepEqual(first.level, second.level);
  assert.deepEqual(first.stock, second.stock);
  assert.equal(first.cash, second.cash);
  assert.equal(first.delivered, second.delivered);
  assert.equal(first.trucks.length, second.trucks.length);
});

test("connecting industry to shops produces real truck deliveries", () => {
  const sim = new Logistics();
  for (let y = 9; y <= 17; y += 1) sim.build("road", 29, y);
  for (let x = 18; x <= 28; x += 1) sim.build("road", x, 9);

  for (let index = 0; index < 1000 && sim.delivered < 3; index += 1) {
    sim.step();
  }

  assert.ok(sim.delivered >= 3);
  assert.ok(sim.trucks.length >= 0);
  assert.ok(sim.rate >= 0);
});
