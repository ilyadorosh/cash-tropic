import assert from "node:assert/strict";
import test from "node:test";
import map from "../public/maps/aufsessplatz.json";
import { DISTRICTS } from "../app/game/RealDistricts";
import { NEON_GRID_POSITIONS } from "../app/game/neonGridModel";
import { NEON_GRID_ORIGIN } from "../app/game/NeonGridWorld";
import { PLAYER_SPAWN } from "../app/game/NuernbergMap";
import { OSM_PARKED_SPOTS, PLAYER_CAR_OFFSET } from "../app/game/spawnLayout";
import {
  CURATED_MAP_WORLD,
  getMapWorld,
  OSM_MAP_WORLD,
  type MapWorldBounds,
} from "../app/game/worldSettings";

type Point = { x: number; z: number };

const district = DISTRICTS.find((item) => item.id === "aufsessplatz")!;
const spawnLocal = {
  x: PLAYER_SPAWN.position.x - district.offset.x,
  z: PLAYER_SPAWN.position.z - district.offset.z,
};

function segmentDistance(
  px: number,
  pz: number,
  a: readonly number[],
  b: readonly number[],
) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const lengthSq = dx * dx + dz * dz;
  const t = lengthSq
    ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / lengthSq))
    : 0;
  return Math.hypot(px - (a[0] + t * dx), pz - (a[1] + t * dz));
}

function roadClearance(point: Point) {
  let best = Number.POSITIVE_INFINITY;
  for (const street of map.streets) {
    for (let index = 0; index < street.pts.length - 1; index++) {
      best = Math.min(
        best,
        segmentDistance(
          point.x,
          point.z,
          street.pts[index],
          street.pts[index + 1],
        ) -
          street.w / 2,
      );
    }
  }
  return best;
}

function buildingClearance(point: Point) {
  let best = Number.POSITIVE_INFINITY;
  for (const building of map.buildings) {
    let dx = point.x - building.x;
    let dz = point.z - building.z;
    const cosine = Math.cos(-building.rot);
    const sine = Math.sin(-building.rot);
    const rotatedX = dx * cosine - dz * sine;
    const rotatedZ = dx * sine + dz * cosine;
    dx = rotatedX;
    dz = rotatedZ;
    const outsideX = Math.max(Math.abs(dx) - building.w / 2, 0);
    const outsideZ = Math.max(Math.abs(dz) - building.d / 2, 0);
    const outside = Math.hypot(outsideX, outsideZ);
    const inside = Math.max(
      Math.abs(dx) - building.w / 2,
      Math.abs(dz) - building.d / 2,
    );
    best = Math.min(best, outside > 0 ? outside : inside);
  }
  return best;
}

function offset(point: Point, dx: number, dz: number): Point {
  return { x: point.x + dx, z: point.z + dz };
}

function inMap(bounds: MapWorldBounds, point: Point) {
  return (
    point.x >= bounds.minX &&
    point.x <= bounds.maxX &&
    point.z >= bounds.minZ &&
    point.z <= bounds.maxZ
  );
}

test("the OSM spawn and on-foot position have measured breathing room", () => {
  assert.deepEqual(spawnLocal, { x: 25, z: 95 });
  assert.ok(buildingClearance(spawnLocal) >= 25);
  assert.ok(roadClearance(spawnLocal) >= 16);

  const onFoot = offset(spawnLocal, 0, 5);
  assert.ok(buildingClearance(onFoot) >= 22);
  assert.ok(roadClearance(onFoot) >= 17);

  const oldSpawn = { x: -15, z: 15 };
  assert.ok(buildingClearance(spawnLocal) > buildingClearance(oldSpawn) + 10);
  assert.ok(roadClearance(oldSpawn) < 0);
});

test("the player car and two parked cars use clear curb spaces", () => {
  const playerCar = offset(
    spawnLocal,
    PLAYER_CAR_OFFSET.x,
    PLAYER_CAR_OFFSET.z,
  );
  assert.ok(buildingClearance(playerCar) >= 10);
  assert.ok(roadClearance(playerCar) >= -1);
  assert.ok(roadClearance(playerCar) <= 4);

  assert.equal(OSM_PARKED_SPOTS.length, 2);
  for (const [dx, dz] of OSM_PARKED_SPOTS) {
    const parked = offset(spawnLocal, dx, dz);
    assert.ok(buildingClearance(parked) >= 7);
    assert.ok(roadClearance(parked) >= 0);
    assert.ok(roadClearance(parked) <= 4);
  }
});

test("Neon Grid keeps its clear pocket north of the new spawn", () => {
  assert.deepEqual(NEON_GRID_ORIGIN, { x: 710, z: 380 });
  assert.ok(
    Math.hypot(
      NEON_GRID_ORIGIN.x - PLAYER_SPAWN.position.x,
      NEON_GRID_ORIGIN.z - PLAYER_SPAWN.position.z,
    ) > 110,
  );

  const originLocal = {
    x: NEON_GRID_ORIGIN.x - district.offset.x,
    z: NEON_GRID_ORIGIN.z - district.offset.z,
  };
  assert.ok(buildingClearance(originLocal) >= 27);
  assert.ok(roadClearance(originLocal) >= 27);

  const targets = [
    { point: NEON_GRID_POSITIONS.console, building: 16, road: 27 },
    { point: NEON_GRID_POSITIONS.cafe, building: 26, road: 12 },
    { point: NEON_GRID_POSITIONS.market, building: 12, road: 11 },
  ];
  for (const target of targets) {
    const point = offset(originLocal, target.point.x, target.point.z);
    assert.ok(buildingClearance(point) >= target.building);
    assert.ok(roadClearance(point) >= target.road);
  }
});

test("the local map contains spawn and mission while full region stays explicit", () => {
  const local = getMapWorld(true, false, PLAYER_SPAWN.position);
  assert.ok(inMap(local, PLAYER_SPAWN.position));
  assert.ok(inMap(local, NEON_GRID_ORIGIN));
  for (const target of Object.values(NEON_GRID_POSITIONS)) {
    assert.ok(
      inMap(local, {
        x: NEON_GRID_ORIGIN.x + target.x,
        z: NEON_GRID_ORIGIN.z + target.z,
      }),
    );
  }

  const berlin = DISTRICTS.find((item) => item.id === "berlin")!;
  assert.equal(inMap(local, berlin.offset), false);
  assert.deepEqual(
    getMapWorld(true, true, PLAYER_SPAWN.position),
    OSM_MAP_WORLD,
  );
  assert.equal(inMap(OSM_MAP_WORLD, berlin.offset), true);
  assert.deepEqual(
    getMapWorld(false, false, PLAYER_SPAWN.position),
    CURATED_MAP_WORLD,
  );
});
