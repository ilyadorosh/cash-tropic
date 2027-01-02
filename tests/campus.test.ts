import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createBloom } from "../app/earth/bloom";
import { BED, CAMPUS, MUSEUM, RIDES } from "../app/earth/campus";
import { createHill } from "../app/earth/hill";
import { shape } from "../app/earth/land";
import { start } from "../app/engine/machines";
import {
  at,
  CREAM,
  Earth,
  GLASS,
  inside,
  LAMP,
  LEAF,
  OCHRE,
  placeOf,
  ROAD,
  ROOF,
  RUBBLE,
  SOIL,
} from "../app/engine/matter";
import { settle, stroll } from "../app/earth/people";
import { agreed, ask, measure, waysTo, WISHES } from "../app/earth/plan";
import { SIGNS, STOPS } from "../app/earth/signs";
import { house } from "../app/earth/town";
import { normalizeWeights } from "../app/nca/player/engine";

const first = new Earth();
shape(first);
const world = () => {
  const e = new Earth();
  e.cells.set(first.cells);
  return e;
};
const net = () =>
  JSON.parse(readFileSync("public/nca_weights.q16.json", "utf8"));

test("museum and campus stand still, also when somebody leans on them", () => {
  const e = world();
  for (let i = 0; i < 5; i++) e.step();
  assert.equal(e.step(), 0);
  // One stone out of every house makes everybody check their feet.
  for (const [x, y, z] of [
    [MUSEUM.x, MUSEUM.y + 3, MUSEUM.z + 20],
    [124, CAMPUS.y + 2, 364],
    [226, CAMPUS.y + 9, 355],
    [292, CAMPUS.y + 5, 360],
    [142, CAMPUS.y + 2, 410],
    [270, CAMPUS.y + 9, 357],
  ])
    e.take(x, y, z);
  for (let i = 0; i < 600; i++) e.step();
  assert.deepEqual(e.falls, []);
  assert.equal(e.cells.indexOf(RUBBLE), -1);
});

test("a street leads from the yard into the museum and down to the campus", () => {
  const ways = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  const seen = new Set([341 + 1000 * 190]);
  const list = [[341, first.top(341, 190), 190]];
  for (let i = 0; i < list.length; i++) {
    const [x, y, z] = list[i];
    for (const [a, b] of ways) {
      const key = x + a + 1000 * (z + b);
      if (seen.has(key) || !inside(x + a, 0, z + b)) continue;
      const t = first.top(x + a, z + b, y + 2);
      if (first.get(x + a, t - 1, z + b) !== ROAD || Math.abs(t - y) > 1)
        continue;
      seen.add(key);
      list.push([x + a, t, z + b]);
    }
  }
  const to = (x: number, z: number) =>
    assert.ok(seen.has(x + 1000 * z), `${x} ${z}`);
  to(MUSEUM.x + 13, MUSEUM.z + 20);
  to(150, 388);
  to(153, 366);
  to(233, 380);
  to(320, 388);
});

test("you can stand at every sign, stop and ride", () => {
  const free = (x: number, y: number, z: number, what: string) => {
    const t = first.top(x, z, y + 2);
    assert.ok(Math.abs(t - y) <= 1.01, `${what}: ${t} instead of ${y}`);
  };
  SIGNS.forEach((s) => free(s.x, s.y, s.z, s.title));
  RIDES.forEach((r) => {
    free(r.from[0], r.from[1], r.from[2], r.label);
    free(r.to[0], r.to[1], r.to[2], r.label);
  });
  STOPS.forEach((s) => {
    const y = first.top(s.x, s.z);
    const around = first.top(s.x + 3, s.z);
    assert.ok(y > 40 && y < 70 && Math.abs(y - around) < 5, s.name);
  });
  SIGNS.forEach((s) => assert.ok(s.de && s.en, s.title));
});

test("your network grows a creature, and closes a hole in it", () => {
  const b = createBloom(normalizeWeights(net()));
  b.seed(2);
  while (b.steps() < 110) b.grow(1e9);
  const red = () => {
    let n = 0;
    for (let y = 20; y < 34; y++)
      for (let x = 22; x < 34; x++) {
        const [r, g, , a] = b.look(x, y);
        if (a > 0.5 && r > g + 0.3) n++;
      }
    return n;
  };
  assert.ok(red() > 130, `a heart: ${red()} of 168`);
  for (let y = 22; y < 32; y++) for (let x = 24; x < 32; x++) b.hurt(x, y);
  assert.ok(red() < 100);
  while (b.steps() < 230) b.grow(1e9);
  assert.ok(red() > 130, `healed: ${red()}`);
});

test("on the hill it turns matter, one for one, and grows over a hole", async () => {
  const e = world();
  const all = e.matter();
  const was = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify(net()))) as any;
  const hill = createHill(e);
  hill.tick();
  await new Promise((done) => setTimeout(done, 60));
  globalThis.fetch = was;
  const grow = (moments: number) => {
    for (let i = 0; i < moments; i++) hill.tick();
  };
  const green = () => {
    let n = 0;
    for (let z = BED.z; z < BED.z + BED.n; z++)
      for (let x = BED.x; x < BED.x + BED.n; x++) {
        const m = e.get(x, e.top(x, z) - 1, z);
        if (m === LEAF || m === OCHRE) n++;
      }
    return n;
  };
  grow(900);
  const grown = green();
  assert.ok(grown > 180, `a lizard of ${grown} cells`);
  const mid = [BED.x + 28, BED.z + 28];
  const top = e.top(mid[0], mid[1]);
  e.eat(mid[0], top, mid[1], 5);
  assert.equal(e.get(mid[0], top - 3, mid[1]), 0);
  grow(1200);
  assert.ok(green() > grown * 0.75, `again ${green()}`);
  assert.equal(e.get(mid[0], top - 3, mid[1]), 0, "the hole is still a hole");
  assert.equal(e.matter(), all, "nothing was made or lost");
});

test("everybody finds the way to a meeting", () => {
  const e = world();
  const people = settle(e);
  assert.ok(people.length > 45, `${people.length} people`);
  const near = people.filter((p) => p.m.z > 330);
  assert.ok(near.length > 10, "students");
  const [x, z] = [233, 380];
  const ways = waysTo(e, x, e.top(x, z), z);
  const some = near.filter((p) => ways.far(p.m.x, p.m.z) > 8).slice(0, 5);
  assert.ok(some.length > 3);
  some.forEach((p) => (p.goal = { ways, near: 4 }));
  const you = start("foot", x, z, e);
  for (let i = 0; i < 1500; i++) stroll(people, e, you, i / 60, 1 / 60);
  some.forEach((p) =>
    assert.ok(
      ways.far(p.m.x, p.m.z) <= 5,
      `${p.name} is ${ways.far(p.m.x, p.m.z)} away`,
    ),
  );
});

test("a plan: heard, built, agreed", () => {
  const e = new Earth();
  for (let z = 60; z < 160; z++)
    for (let x = 60; x < 160; x++)
      for (let y = 0; y < 20; y++) e.cells[at(x, y, z)] = SOIL;
  e.load = 9000;
  e.build(house(9, 11, 2, CREAM), 100, 20, 100);
  const p = ask(e, 100, 22, 104, [0, 1, 2, 3, 4], [96, 20, 104]);
  assert.equal(p.what, "house");
  assert.deepEqual(p.box.slice(0, 3), [100, 20, 100]);
  assert.equal(p.wishes.length, 5);
  assert.ok(!agreed(p));
  p.wishes = ["light", "tree", "path", "keep", "low"];
  for (let i = 0; i < 3; i++) e.give(98, 20, 100 + i, LAMP);
  for (let i = 0; i < 10; i++) e.give(97, 20, 100 + i, LEAF);
  for (let i = 0; i < 12; i++) e.give(110, 20, 98 + i, ROAD);
  p.have = measure(e, p);
  assert.ok(!agreed(p), "nobody was heard yet");
  p.heard.fill(true);
  assert.ok(agreed(p));
  // Too much torn down, or built too high, and somebody is sad again.
  for (let y = 28; y < 45; y++) e.give(104, y, 105, ROOF);
  assert.equal(measure(e, p)[4], 0);
  for (let i = 0; i < p.old.length; i += 2)
    e.cells[at(...placeOf(p.old[i]))] = 0;
  assert.equal(measure(e, p)[3], 0);
  p.wishes = ["window", "home", "light", "tree", "low"];
  e.build(house(11, 11, 3, CREAM), 100, 20, 100);
  for (let i = 0; i < 12; i++) e.give(99, 21 + i, 99, GLASS);
  const have = measure(e, p);
  assert.equal(have[0], WISHES.window.need);
  assert.ok(have[1] > 5, `rooms: ${have[1]}`);
});
