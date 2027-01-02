import assert from "node:assert/strict";
import test from "node:test";
import {
  AIR,
  at,
  BRICK,
  Earth,
  GRASS,
  NX,
  NY,
  P,
  PX,
  PZ,
  ROCK,
  SOIL,
  STEEL,
} from "../app/engine/matter";
import { createRoam, pack, unpack } from "../app/engine/roam";

/** A world without an end: every cell of it follows from where it is. */
const high = (x: number, z: number) =>
  34 + Math.round(5 * Math.sin(x / 31) + 4 * Math.sin(z / 23 + x / 90));
const cell = (x: number, y: number, z: number) => {
  const h = high(x, z);
  const [a, b] = [((x % 29) + 29) % 29, ((z % 37) + 37) % 37];
  // Here and there is a house, and some stand across two pieces.
  if (a < 6 && b < 5 && y >= h && y < 46) return BRICK;
  return y < h - 4 ? ROCK : y < h - 1 ? SOIL : y < h ? GRASS : AIR;
};
const bench = new Earth();
const made = new Map<string, Uint8Array>();
function make(px: number, pz: number) {
  for (let z = 0; z < P; z++)
    for (let x = 0; x < P; x++) {
      const [a, c] = [px * P + x, pz * P + z];
      for (let y = 0; y < NY; y++)
        bench.cells[x + NX * (y + NY * z)] =
          y < 20 ? ROCK : y > 50 ? AIR : cell(a, y, c);
    }
  return pack(bench, 0, 0);
}
function createWorld(ready = () => true) {
  const kept = new Map<string, Uint8Array>();
  return {
    piece(px: number, pz: number) {
      if (!ready()) return null;
      const k = `${px} ${pz}`;
      if (!made.has(k)) made.set(k, make(px, pz));
      return kept.get(k) ?? made.get(k)!;
    },
    keep: (px: number, pz: number, p: Uint8Array) => {
      kept.set(`${px} ${pz}`, p);
    },
  };
}
const meadow = { high: 40, earth: SOIL, grass: GRASS };

/** Is every cell in the window what it should be? */
function same(e: Earth, home: { x: number; z: number }, but = new Map()) {
  let wrong = 0;
  for (let z = e.z0; z < e.z1; z += 5)
    for (let x = e.x0; x < e.x1; x += 1)
      for (let y = 26; y < 50; y++) {
        const [a, c] = [x + home.x * P, z + home.z * P];
        const other = but.size ? but.get(`${a} ${y} ${c}`) : undefined;
        const want = other ?? cell(a, y, c);
        if (e.get(x, y, z) !== want) wrong++;
      }
  return wrong;
}

test("a piece of land comes out of its packing as it went in", () => {
  const e = new Earth();
  let s = 5;
  const roll = () => (s = (s * 16807) % 2147483647);
  for (let i = 0; i < 400; i++)
    e.cells.fill(roll() % 9, i * 977, i * 977 + 400);
  const back = new Uint8Array(P * P * NY);
  for (const [x, z] of [
    [0, 0],
    [32, 16],
    [NX - P, 0],
  ]) {
    unpack(pack(e, x, z), back);
    let i = 0;
    for (let y = 0; y < NY; y++)
      for (let k = 0; k < P; k++)
        for (let a = 0; a < P; a++)
          assert.equal(back[i++], e.cells[at(x + a, y, z + k)]);
  }
});

test("you can drive as far as you like, and the land is always there", () => {
  const e = new Earth();
  const roam = createRoam(e, createWorld(), meadow);
  let [x, z] = [300, 200];
  roam.open({ x: 0, z: 0 }, x, z);
  assert.equal(same(e, roam.home), 0);
  let [yaw, most] = [0.4, 0];
  for (let i = 0; i < 2600; i++) {
    // At 150 km/h, and every now and then around a corner.
    if (i % 400 === 399) yaw += 2.1;
    x += Math.sin(yaw) * 0.7;
    z += Math.cos(yaw) * 0.7;
    most = Math.max(most, roam.follow(x, z, 3));
    // Whoever drives into another land counts from its corner.
    for (const [dx, dz] of [
      [x < 0 ? -1 : x >= NX ? 1 : 0, 0],
      [0, z < 0 ? -1 : z >= 464 ? 1 : 0],
    ])
      if (dx || dz) {
        roam.move(dx * PX, dz * PZ);
        x -= dx * NX;
        z -= dz * 464;
      }
    // You never see the edge from near by.
    assert.ok(x - e.x0 > 200 && e.x1 - x > 200, `${x} in ${e.x0}..${e.x1}`);
    assert.ok(z - e.z0 > 150 && e.z1 - z > 150, `${z} in ${e.z0}..${e.z1}`);
    if (i % 500 === 499) assert.equal(same(e, roam.home), 0, `after ${i}`);
  }
  assert.ok(most <= 3);
  const { pieces, ms, worst } = roam.meter;
  console.log(
    `# ${pieces} pieces, ${(ms / pieces).toFixed(2)} ms each, ${worst.toFixed(1)} ms at worst`,
  );
  assert.ok(ms / pieces < 2);
});

test("what you changed is still there when you come back", () => {
  const e = new Earth();
  const roam = createRoam(e, createWorld(), meadow);
  roam.open({ x: 0, z: 0 }, 300, 200);
  const but = new Map<string, number>();
  e.load = 500;
  for (let y = 0; y < 8; y++) {
    const from = high(310, 190);
    assert.ok(e.give(310, from + y, 190, STEEL));
    but.set(`310 ${from + y} 190`, STEEL);
  }
  assert.equal(same(e, roam.home, but), 0);
  let x = 300;
  for (; x < 1400; x += 0.9) roam.follow(x, 200);
  assert.ok(!e.holds(310, 40, 190));
  // Nobody is there, but whoever asks gets an answer.
  assert.equal(e.get(310, high(310, 190) + 3, 190), STEEL);
  assert.equal(e.top(310, 190), high(310, 190) + 8);
  assert.ok(!e.take(310, high(310, 190) + 3, 190), "too far to reach");
  for (; x > 300; x -= 0.9) roam.follow(x, 200);
  assert.equal(same(e, roam.home, but), 0);
});

test("what isn't there yet is a meadow, until it is", () => {
  const e = new Earth();
  let there = false;
  const roam = createRoam(
    e,
    createWorld(() => there),
    meadow,
  );
  roam.open({ x: 0, z: 0 }, 300, 200);
  assert.equal(e.top(300, 200), 40);
  assert.equal(roam.waiting, (PX - 1) * (PZ - 1));
  there = true;
  for (let i = 0; i < 400; i++) roam.follow(300, 200);
  assert.equal(roam.waiting, 0);
  assert.equal(same(e, roam.home), 0);
});

test("a house that is cut by the window stands, and sand falls on the seam", () => {
  const e = new Earth();
  const roam = createRoam(e, createWorld(), meadow);
  roam.open({ x: 0, z: 0 }, 300, 200);
  for (let x = 300; x < 520; x += 0.9) roam.follow(x, 200);
  assert.ok(e.x0 > 0 && e.x1 > NX);
  e.stir(e.x0, 30, e.z0, e.x0 + 30, 50, e.z0 + 30);
  e.stir(NX - 20, 30, 100, NX + 20, 50, 140);
  for (let i = 0; i < 900; i++) e.step();
  assert.equal(e.razed, 0);
  assert.equal(same(e, roam.home), 0);
  // A tower right on the seam of the memory: without its foot it comes down.
  const y = high(NX - 1, 200);
  e.load = 5000;
  for (let j = 0; j < 20; j++)
    for (let a = -3; a < 3; a++)
      for (let c = 0; c < 6; c++)
        assert.ok(e.give(NX + a, y + 2 + j, 203 + c, BRICK));
  for (let i = 0; i < 400; i++) e.step();
  assert.ok(e.razed > 600, `${e.razed} came down`);
});
