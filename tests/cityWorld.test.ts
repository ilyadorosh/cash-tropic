import assert from "node:assert/strict";
import test from "node:test";
import {
  mergeWorldPacket,
  parseCityWorld,
  parseWorldPacket,
  SIMCITY_CELL_SIZE,
  SIMCITY_ROAD_WIDTH,
  simCityToWorld,
  WORLD_PACKET_KEY,
} from "../app/game/cityWorld";
import { FieldSimulation } from "../app/game/fieldModel";
import { GH, GW, Logistics, ROAD } from "../app/game/Logistics";

test("SimCity converts into the existing GameMap and Building formats", () => {
  const sim = new Logistics();
  const world = simCityToWorld(sim);
  assert.equal(world.version, 1);
  assert.equal(world.map.width, GW * SIMCITY_CELL_SIZE);
  assert.equal(world.map.height, GH * SIMCITY_CELL_SIZE);
  assert.equal(world.map.zones.length, 3);
  assert.equal(world.buildings.length, 10);
  assert.ok(world.map.roads.length > 0);
  assert.ok(Number.isFinite(world.map.spawnPosition.x));
  assert.ok(Number.isFinite(world.map.spawnPosition.y));

  for (const road of world.map.roads) {
    assert.equal(road.width, SIMCITY_ROAD_WIDTH);
    assert.ok(road.points.length >= 2);
    for (const point of road.points) {
      assert.ok(Number.isFinite(point.x));
      assert.ok(Number.isFinite(point.y));
    }
  }
  for (const building of world.buildings) {
    assert.ok(building.width > 0);
    assert.ok(building.height > 0);
    assert.ok(Number.isFinite(building.position.x));
    assert.ok(Number.isFinite(building.position.y));
  }
});

test("player road edits and zone levels appear in the 3D world", () => {
  const sim = new Logistics();
  const initial = simCityToWorld(sim);
  sim.build("road", 0, 0);
  sim.level[19 * GW + 30] = 3;
  const edited = simCityToWorld(sim);

  assert.ok(edited.map.roads.length > initial.map.roads.length);
  assert.ok(
    edited.map.roads.some((road) =>
      road.points.some(
        (point) =>
          Math.abs(point.x - SIMCITY_CELL_SIZE / 2) < 0.001 &&
          Math.abs(point.y - SIMCITY_CELL_SIZE / 2) < 0.001,
      ),
    ),
  );

  const initialFactory = initial.buildings.find(
    (building) => building.id === "simcity-30-19",
  );
  const upgradedFactory = edited.buildings.find(
    (building) => building.id === "simcity-30-19",
  );
  assert.ok(upgradedFactory && initialFactory);
  assert.ok(upgradedFactory.width > initialFactory.width);
});

test("world conversion is deterministic and round-trips safely", () => {
  const sim = new Logistics();
  for (let index = 0; index < 20; index += 1) sim.step();
  const first = simCityToWorld(sim);
  const second = simCityToWorld(sim);
  assert.deepEqual(first, second);

  const parsed = parseCityWorld(JSON.stringify(first));
  assert.ok(parsed);
  assert.deepEqual(parsed.map.roads, first.map.roads);
  assert.deepEqual(parsed.buildings, first.buildings);
});

test("every drawn road reaches the playable 3D district at the existing gate scale", () => {
  const sim = new Logistics();
  const world = simCityToWorld(sim);
  const scale = 300 / Math.max(world.map.width, world.map.height);
  const districtMinX = 340 - (world.map.width / 2) * scale;
  const districtMaxX = 340 + (world.map.width / 2) * scale;

  assert.ok(districtMinX < 192);
  assert.ok(districtMaxX > 192);
  assert.ok(SIMCITY_ROAD_WIDTH * scale > 5);

  for (let index = 0; index < sim.tiles.length; index += 1) {
    if (sim.tiles[index] !== ROAD) continue;
    const x = ((index % GW) + 0.5) * SIMCITY_CELL_SIZE;
    const y = (Math.floor(index / GW) + 0.5) * SIMCITY_CELL_SIZE;
    assert.ok(
      world.map.roads.some((road) =>
        road.points.some(
          (point) =>
            Math.abs(point.x - x) < 0.001 && Math.abs(point.y - y) < 0.001,
        ),
      ),
      `road tile ${index} is missing from the 3D map`,
    );
  }

  for (const building of world.buildings) {
    assert.ok(building.position.x >= 0);
    assert.ok(building.position.y >= 0);
    assert.ok(building.position.x + building.width <= world.map.width);
    assert.ok(building.position.y + building.height <= world.map.height);
  }
});

test("invalid city worlds are rejected", () => {
  assert.equal(parseCityWorld(null), null);
  assert.equal(parseCityWorld("not json"), null);
  assert.equal(parseCityWorld(JSON.stringify({ version: 1 })), null);

  const world = simCityToWorld(new Logistics());
  const invalidRoad = {
    ...world,
    map: { ...world.map, roads: [{ id: "bad", width: 20, points: [] }] },
  };
  assert.equal(parseCityWorld(JSON.stringify(invalidRoad)), null);

  const invalidBuilding = {
    ...world,
    buildings: [
      {
        id: "bad",
        type: "house",
        position: { x: 0, y: 0 },
        width: 0,
        height: 20,
      },
    ],
  };
  assert.equal(parseCityWorld(JSON.stringify(invalidBuilding)), null);
});

test("one world packet preserves both the city and the digging field", () => {
  const city = simCityToWorld(new Logistics());
  const field = new FieldSimulation(8, 42).snapshot();
  const withCity = mergeWorldPacket(null, { city });
  const complete = mergeWorldPacket(withCity, { field });
  const parsed = parseWorldPacket(JSON.stringify(complete));

  assert.ok(parsed?.city);
  assert.ok(parsed.field);
  assert.deepEqual(parsed.city.map.roads, city.map.roads);
  assert.deepEqual(parsed.field.spins, field.spins);

  const updatedCity = simCityToWorld(new Logistics());
  updatedCity.map.name = "Updated city";
  const updated = mergeWorldPacket(parsed, { city: updatedCity });
  assert.equal(updated.field, parsed.field);
  assert.equal(updated.city?.map.name, "Updated city");
  assert.equal(WORLD_PACKET_KEY, "cash-tropic:world-packet");
});

test("invalid world packets are rejected", () => {
  assert.equal(parseWorldPacket(null), null);
  assert.equal(parseWorldPacket("not json"), null);
  assert.equal(parseWorldPacket(JSON.stringify({ version: 1 })), null);
  assert.equal(
    parseWorldPacket(JSON.stringify({ version: 1, city: { version: 1 } })),
    null,
  );
  assert.equal(
    parseWorldPacket(
      JSON.stringify({ version: 1, field: { version: 1, size: 8, spins: [] } }),
    ),
    null,
  );
});

test("an empty grid still produces a valid spawn and no buildings", () => {
  const sim = new Logistics();
  sim.tiles.fill(0);
  sim.level.fill(0);
  const world = simCityToWorld(sim);
  assert.equal(world.buildings.length, 0);
  assert.equal(world.map.roads.length, 0);
  assert.equal(world.map.zones.length, 0);
  assert.equal(world.map.spawnPosition.x, (GW * SIMCITY_CELL_SIZE) / 2);
  assert.equal(world.map.spawnPosition.y, (GH * SIMCITY_CELL_SIZE) / 2);
  assert.equal(sim.tiles[0] === ROAD, false);
});
