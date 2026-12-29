import assert from "node:assert/strict";
import test from "node:test";
import {
  getWorldSettings,
  parseOsmQuery,
  readOsmPreference,
} from "../app/game/worldSettings";

test("query choices override the saved OSM preference", () => {
  assert.equal(parseOsmQuery("?mode=3d&osm=1"), true);
  assert.equal(parseOsmQuery("?osm=0"), false);
  assert.equal(parseOsmQuery("?mode=3d"), null);
  assert.equal(readOsmPreference("?osm=1", "0"), true);
  assert.equal(readOsmPreference("?osm=0", "1"), false);
  assert.equal(readOsmPreference("", "1"), true);
  assert.equal(readOsmPreference("", null), false);
});

test("curated mode is smaller, denser, and softer than OSM mode", () => {
  const curated = getWorldSettings(false, false);
  const curatedMobile = getWorldSettings(false, true);
  const osm = getWorldSettings(true, false);

  assert.ok(curated.playerScale < osm.playerScale);
  assert.ok(curated.pedestrianScale < osm.pedestrianScale);
  assert.ok(curated.vehicleScale < osm.vehicleScale);
  assert.ok(curated.pedestrianCount > osm.pedestrianCount);
  assert.ok(curated.traffic.maxVehicles > osm.traffic.maxVehicles);
  assert.ok(curated.traffic.initialVehicles > osm.traffic.initialVehicles);
  assert.equal(curated.softTraffic, true);
  assert.equal(osm.softTraffic, false);
  assert.ok(curatedMobile.pedestrianCount < curated.pedestrianCount);
  assert.ok(curatedMobile.traffic.maxVehicles < curated.traffic.maxVehicles);
});

test("OSM mode preserves the existing population defaults", () => {
  const mobile = getWorldSettings(true, true);
  assert.equal(mobile.playerScale, 1);
  assert.equal(mobile.pedestrianScale, 1);
  assert.equal(mobile.vehicleScale, 1);
  assert.equal(mobile.pedestrianCount, 22);
  assert.deepEqual(mobile.traffic, {
    maxVehicles: 32,
    initialVehicles: 6,
    populationBase: 14,
    vehicleScale: 1,
  });
  assert.equal(getWorldSettings(true, false).pedestrianCount, 36);
});
