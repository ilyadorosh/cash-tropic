import assert from "node:assert/strict";
import test from "node:test";
import { MAKERS, makeBuilding } from "../app/world/buildings";
import { PLACES } from "../app/world/places";
import { MeshBasicMaterial, Scene } from "three";
import { Car } from "../app/world/car";
import {
  DEPOT,
  HOME_HEX,
  LAND,
  SPACING,
  center,
  connect,
  distance,
  hexAt,
  line,
  neighbors,
  route,
  served,
  starterRoads,
} from "../app/world/roads";
import { Traffic } from "../app/world/traffic";

test("every place has its own building and address", () => {
  const slugs = PLACES.map((p) => p.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  assert.deepEqual(Object.keys(MAKERS).sort(), [...slugs].sort());
  for (const slug of slugs) {
    const b = makeBuilding(slug);
    assert.ok(b.group.children.length > 0, slug);
    b.animate?.(1.5);
  }
});

test("buildings stand on the island without touching", () => {
  PLACES.forEach((a, i) => {
    assert.ok(Math.hypot(a.x, a.z) < 50, a.slug);
    PLACES.slice(i + 1).forEach((b) => {
      const gap = Math.hypot(a.x - b.x, a.z - b.z);
      assert.ok(
        gap > 9.4,
        `${a.slug} and ${b.slug} are ${gap.toFixed(1)}m apart`,
      );
    });
  });
});

test("hex maths: neighbours, lines and rounding agree", () => {
  LAND.forEach((h) => assert.equal(hexAt(...center(h)), h));
  neighbors(HOME_HEX).forEach((n) => {
    assert.equal(distance(HOME_HEX, n), 1);
    assert.ok(Math.abs(Math.hypot(...center(n)) - SPACING) < 1e-9);
  });
  const l = line(hexAt(-30, 5), hexAt(28, -20));
  l.slice(1).forEach((h, i) => assert.equal(distance(h, l[i]), 1));
});

test("a new visitor has three places served and can connect the rest", () => {
  const roads = starterRoads();
  assert.ok(served(roads).size >= 3 && served(roads).size < PLACES.length);
  PLACES.forEach((p) => connect(roads, p.slug));
  assert.equal(served(roads).size, PLACES.length);
  roads.forEach((h) => assert.ok(LAND.has(h)));
});

test("vans avoid traffic and give up when the road is gone", () => {
  const a = hexAt(-6, 30);
  const b = hexAt(6, 30);
  const block = new Set(
    [-1, 0, 1].flatMap((d) => line(a, b).map((h) => h + d)),
  );
  const straight = route(block, a, [b])!;
  assert.equal(straight.length, distance(a, b) + 1);
  const jam = straight[Math.floor(straight.length / 2)];
  const around = route(block, a, [b], (h) => (h === jam ? 9 : 1))!;
  assert.ok(!around.includes(jam));
  assert.equal(route(new Set([a, b]), a, [b]), null);
});

test("vans light every connected place, and only those", () => {
  const roads = starterRoads();
  const lit = new Set<string>();
  const traffic = new Traffic(
    new Scene(),
    () => new MeshBasicMaterial(),
    () => roads,
    (s) => lit.has(s),
    (s) => lit.add(s),
  );
  const run = (seconds: number) => {
    traffic.roadsChanged(served(roads));
    for (let i = 0; i < seconds * 20; i++) traffic.step(0.05);
  };
  run(60);
  assert.deepEqual([...lit].sort(), [...served(roads).keys()].sort());
  PLACES.forEach((p) => connect(roads, p.slug));
  run(120);
  assert.equal(lit.size, PLACES.length);
  // Tearing up every road strands nobody and breaks nothing.
  roads.forEach((h) => DEPOT.has(h) || roads.delete(h));
  run(10);
});

test("the car stays out of buildings and floats at sea", () => {
  const car = new Car(
    { x: 6, z: 6, heading: 0 },
    () => new MeshBasicMaterial(),
  );
  PLACES.forEach((p) => {
    Object.assign(car.pose, {
      x: p.x * 0.5,
      z: p.z * 0.5,
      heading: Math.atan2(p.x, p.z),
    });
    for (let i = 0; i < 80; i++) {
      car.step(0.05, 1, 0, true, []);
      PLACES.forEach((q) =>
        assert.ok(Math.hypot(q.x - car.pose.x, q.z - car.pose.z) > 4.4),
      );
    }
  });
  Object.assign(car.pose, { x: 0, z: 70, heading: 0 });
  assert.ok(car.afloat);
  for (let i = 0; i < 400; i++) car.step(0.05, 1, 0, false, []);
  assert.ok(Math.hypot(car.pose.x, car.pose.z) <= 120.01);
});
