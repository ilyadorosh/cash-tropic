import assert from "node:assert/strict";
import test from "node:test";
import { PHOTO, photograph, retouch } from "../app/engine/map";
import { Earth, GRASS, NX, NY, NZ, P, PX, SOIL } from "../app/engine/matter";
import { pack, unpack } from "../app/engine/roam";
import { createCourse } from "../app/earth/course";
import { beyond, EDGE, SIGHTS, wideOf, within } from "../app/earth/region";
import { createNet } from "../app/earth/streets";

/** What lies there, without the light on it. */
const ground = (photo: Uint8Array, x: number, z: number) =>
  photo[(x >> 1) + PHOTO.w * (z >> 1)] & 63;

test("a photo from the air shows what lies on top, and what you changed", () => {
  const e = new Earth();
  for (let z = 0; z < NZ; z++)
    for (let x = 0; x < NX; x++)
      for (let y = 0; y < 40; y++)
        e.cells[x + NX * (y + NY * z)] = x < 100 ? SOIL : GRASS;
  const before = photograph(e);
  assert.equal(before.length, PHOTO.w * PHOTO.h);
  assert.equal(ground(before, 98, 200), SOIL);
  assert.equal(ground(before, 102, 200), GRASS);

  // A house of soil in the middle of one piece of the meadow.
  const [px, pz] = [20, 11];
  for (let z = pz * P + 4; z < pz * P + 12; z++)
    for (let x = px * P + 4; x < px * P + 12; x++)
      for (let y = 40; y < 52; y++) e.cells[x + NX * (y + NY * z)] = SOIL;
  const one = new Uint8Array(P * P * NY);
  unpack(pack(e, px * P, pz * P), one);
  const now = before.slice();
  retouch(now, px + PX * pz, one);
  const whole = photograph(e);
  for (let z = 0; z < NZ; z += 2)
    for (let x = 0; x < NX; x += 2)
      assert.equal(ground(now, x, z), ground(whole, x, z), `${x} ${z}`);
  // The side towards the sun is brighter than the one behind.
  const light = (x: number) =>
    now[(px * P + x) / 2 + PHOTO.w * ((pz * P + 8) / 2)] >> 6;
  assert.ok(light(4) > light(8) && light(8) > light(12));
});

test("nobody loses themselves on the map, and nothing is named twice", () => {
  const [w, h] = [377, 304];
  for (const k of [0.001, 0.2, 1, 90]) {
    const s = within({ x: 99999, z: -99999, k }, w);
    assert.ok(s.x <= EDGE.x1 && s.z >= EDGE.z0);
    // All of the country fits in from side to side, and it isn't smaller.
    assert.ok(w / s.k <= EDGE.x1 - EDGE.x0 + 1 && s.k <= 5);
  }
  for (const at of SIGHTS) {
    const names = beyond({ x: at.x, z: at.z, k: w / NX }, w, h);
    assert.ok(!names.some((n) => n.id === at.id), `you are in ${at.name}`);
    assert.ok(names.length >= 2, `${at.name}: ${names.length}`);
    names.forEach((a, i) => {
      const side = wideOf(a.name) / 2;
      assert.ok(a.x >= side && a.x <= w - side, a.name);
      assert.ok(a.y >= 0 && a.y <= h, a.name);
      for (const b of names.slice(i + 1))
        assert.ok(
          Math.abs(a.x - b.x) >= side + wideOf(b.name) / 2 ||
            Math.abs(a.y - b.y) >= 18,
        );
    });
  }
});

test("the way to Berlin has no holes, and gets shorter as you drive", () => {
  const net = createNet();
  net.sync([]);
  const course = createCourse(net);
  const berlin = SIGHTS.find((s) => s.id === "berlin")!;
  course.plan("berlin", 300, 180, berlin.x, berlin.z, 0);
  const all = course.rest();
  assert.ok(all.length > 1500, `${all.length} cells`);
  assert.deepEqual(
    [all[all.length - 1].x, all[all.length - 1].z],
    [berlin.x, berlin.z],
  );
  const gaps = all.filter((p) => p.gap).length;
  assert.ok(gaps < all.length / 3, `${gaps} of ${all.length}`);
  all.slice(1).forEach((p, i) => {
    // Only from the last street to the door you find your own way.
    if (p.gap || all[i].gap) return;
    const step = Math.hypot(p.x - all[i].x, p.z - all[i].z);
    assert.ok(step < 3.5, `${step} at ${i} of ${all.length}`);
  });

  // Somebody drives it, a little beside the line, and never asks again.
  let [left, time] = [course.left, 0];
  for (let i = 0; i < all.length; i += 6) {
    time += 0.1;
    const lost = course.follow(all[i].x + 1, all[i].z - 1, time);
    assert.ok(!lost, `lost at ${i}`);
    assert.ok(course.left <= left + 3, "never back again");
    left = course.left;
  }
  assert.ok(left < 20);
  // But whoever turns off gets a new way after a moment.
  course.plan("berlin", 300, 180, berlin.x, berlin.z, time);
  const k = all.findIndex((p, i) => i > 300 && !p.gap);
  for (let i = 0; i <= k; i += 6) course.follow(all[i].x, all[i].z, time);
  course.follow(all[k].x + 40, all[k].z + 40, time + 0.5);
  assert.ok(course.follow(all[k].x + 40, all[k].z + 40, time + 2));
});
