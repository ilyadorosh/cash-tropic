import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  createMissions,
  findSpawn,
  isPositionClear,
  nearestStreetPoint,
  resolveWorldCollisions,
  stepVehicle,
  type DriveInput,
  type VehicleState,
  type ViceMap,
} from "../app/game/vice/model";

const input = (overrides: Partial<DriveInput> = {}): DriveInput => ({
  throttle: 0,
  brake: 0,
  steering: 0,
  handbrake: false,
  ...overrides,
});

const vehicle = (overrides: Partial<VehicleState> = {}): VehicleState => ({
  x: 0,
  z: 0,
  heading: 0,
  speed: 0,
  ...overrides,
});

const map = (overrides: Partial<ViceMap> = {}): ViceMap => ({
  id: "test",
  name: "Test district",
  attribution: "Test map",
  sizeMeters: 200,
  streets: [],
  buildings: [],
  ...overrides,
});

const realMap = JSON.parse(
  readFileSync(
    new URL("../public/maps/nuernberg-mitte.json", import.meta.url),
    "utf8",
  ),
) as ViceMap;

test("throttle accelerates the car along its heading", () => {
  const next = stepVehicle(vehicle(), input({ throttle: 1 }), 0.05);
  assert.ok(next.speed > 0);
  assert.ok(next.z > 0);
  assert.equal(next.x, 0);
});

test("brake changes from forward motion to reverse", () => {
  const reversing = stepVehicle(vehicle(), input({ brake: 1 }), 0.05);
  assert.ok(reversing.speed < 0);
  assert.ok(reversing.z < 0);
  const stopped = stepVehicle(vehicle({ speed: 4 }), input({ brake: 1 }), 0.05);
  assert.ok(stopped.speed < 4);
});

test("steering needs traction and reverse steering changes direction", () => {
  const parked = stepVehicle(vehicle(), input({ steering: 1 }), 0.05);
  assert.equal(parked.heading, 0);
  const forward = stepVehicle(
    vehicle({ speed: 10 }),
    input({ steering: 1 }),
    0.05,
  );
  const reverse = stepVehicle(
    vehicle({ speed: -10 }),
    input({ steering: 1 }),
    0.05,
  );
  assert.ok(forward.heading > 0);
  assert.ok(reverse.heading < 0);
});

test("handbrake slows the car more strongly than coasting", () => {
  const coasting = stepVehicle(vehicle({ speed: 20 }), input(), 0.05);
  const drifting = stepVehicle(
    vehicle({ speed: 20 }),
    input({ handbrake: true }),
    0.05,
  );
  assert.ok(Math.abs(drifting.speed) < Math.abs(coasting.speed));
});

test("building collision pushes the car out and rebounds its speed", () => {
  const result = resolveWorldCollisions(
    vehicle({ speed: 12 }),
    map({
      buildings: [{ x: 0, z: 0, w: 10, d: 20, rot: 0, h: 12 }],
    }),
  );
  assert.equal(result.collided, true);
  assert.ok(result.state.x > 6);
  assert.ok(result.state.speed < 0);
  assert.equal(
    isPositionClear(result.state.x, result.state.z, [
      { x: 0, z: 0, w: 10, d: 20, rot: 0, h: 12 },
    ]),
    true,
  );
});

test("oriented building collision uses the building rotation", () => {
  const buildings = [{ x: 0, z: 0, w: 16, d: 8, rot: Math.PI / 2, h: 10 }];
  const result = resolveWorldCollisions(
    vehicle({ x: 1, z: 1, speed: 8 }),
    map({ buildings }),
  );
  assert.equal(result.collided, true);
  assert.equal(
    isPositionClear(result.state.x, result.state.z, buildings),
    true,
  );
});

test("world bounds keep the car inside the district", () => {
  const result = resolveWorldCollisions(
    vehicle({ x: 500, z: -500, speed: 20 }),
    map(),
  );
  assert.equal(result.collided, true);
  assert.equal(result.state.x, 88);
  assert.equal(result.state.z, -88);
  assert.equal(result.state.speed, 10);
});

test("nearest street point projects onto a segment", () => {
  const point = nearestStreetPoint(
    map({
      streets: [
        {
          n: "Testweg",
          t: "main",
          w: 12,
          speed: 50,
          pts: [
            [0, 0],
            [100, 0],
          ],
        },
      ],
    }),
    25,
    10,
  );
  assert.deepEqual(point, { x: 25, z: 0, distance: 10 });
});

test("Mitte map has real streets, buildings, attribution, and a clear road spawn", () => {
  assert.equal(realMap.name, "Nürnberg Mitte");
  assert.equal(realMap.sizeMeters, 1600);
  assert.match(realMap.attribution, /OpenStreetMap/);
  assert.ok(realMap.streets.length > 800);
  assert.equal(realMap.buildings.length, 600);
  const spawn = findSpawn(realMap);
  assert.equal(Number.isFinite(spawn.heading), true);
  assert.equal(isPositionClear(spawn.x, spawn.z, realMap.buildings, 3.2), true);
  assert.ok(nearestStreetPoint(realMap, spawn.x, spawn.z).distance < 0.001);
});

test("Mitte missions visit four named landmarks at road-accessible checkpoints", () => {
  const missions = createMissions(realMap);
  assert.deepEqual(
    missions.map((mission) => mission.target),
    ["Frauenkirche", "Albrecht-Dürer-Haus", "Kaiserburg", "St. Lorenz"],
  );
  assert.deepEqual(
    missions.map((mission) => mission.reward),
    [250, 400, 600, 1000],
  );
  for (const mission of missions) {
    assert.ok(
      nearestStreetPoint(realMap, mission.x, mission.z).distance < 0.001,
    );
    assert.equal(
      isPositionClear(mission.x, mission.z, realMap.buildings),
      true,
      `${mission.target} checkpoint must be outside building colliders`,
    );
  }
});
