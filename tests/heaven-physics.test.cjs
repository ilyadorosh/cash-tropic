const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const vm = require("node:vm");
const path = require("node:path");

const html = readFileSync(
  path.join(__dirname, "../public/heaven/index.html"),
  "utf8",
);
const simulation = html.slice(
  html.indexOf("const rnd=Math.random;"),
  html.indexOf("/* ---------- explosions & audio ---------- */"),
);
const bodies = html.slice(
  html.indexOf("/* ---------- bodies ---------- */"),
  html.indexOf("function hurt(b,a)"),
);

function world() {
  return vm.runInNewContext(
    `(() => { ${simulation}
      ${bodies}
      return { W, H, E, ROCK, SAND, WATER, BED, type, life, shade, stamp,
        hero, step, moveBody, pushHeroSideways };
    })()`,
    { matchMedia: () => ({ matches: false }) },
  );
}

test("sand and water fall four cells without tunneling through a floor", () => {
  for (const material of ["SAND", "WATER"]) {
    const w = world();
    const at = (x, y) => y * w.W + x;
    w.type[at(20, 10)] = w[material];
    w.step(1, w.W - 2, 1, w.H - 2);
    assert.equal(w.type[at(20, 14)], w[material]);
    w.type[at(20, 17)] = w.ROCK;
    w.step(1, w.W - 2, 1, w.H - 2);
    assert.equal(w.type[at(20, 16)], w[material]);
    assert.equal(w.type[at(20, 17)], w.ROCK);
  }
});

test("walking pushes sand and water sideways without losing cells", () => {
  for (const material of ["SAND", "WATER"]) {
    for (const direction of [-1, 1]) {
      const w = world();
      const at = (x, y) => y * w.W + x;
      Object.assign(w.hero, { x: 20, y: 20, vx: direction, vy: 0 });
      const edge = direction > 0 ? 24 : 19;
      w.type[at(edge, 21)] = w[material];
      w.type[at(edge + direction, 21)] = w[material];
      w.moveBody(w.hero);
      assert.equal(w.type[at(edge, 21)], w.E);
      assert.equal(w.type[at(edge + direction, 21)], w[material]);
      assert.equal(w.type[at(edge + 2 * direction, 21)], w[material]);
      assert.ok(direction * (w.hero.x - 20) > 0);
    }
  }
});

test("sand against a wall is not deleted or pushed through it", () => {
  const w = world();
  const at = (x, y) => y * w.W + x;
  Object.assign(w.hero, { x: 20, y: 20, vx: 1, vy: 0 });
  for (let y = 20; y < 26; y++) {
    w.type[at(24, y)] = w.SAND;
    w.type[at(25, y)] = w.ROCK;
  }
  w.moveBody(w.hero);
  assert.ok(w.hero.x < 20.01);
  for (let y = 20; y < 26; y++) {
    assert.equal(w.type[at(24, y)], w.SAND);
    assert.equal(w.type[at(25, y)], w.ROCK);
  }
});

test("water in a full channel moves into the space left behind", () => {
  const w = world();
  const at = (x, y) => y * w.W + x;
  Object.assign(w.hero, { x: 20, y: 20 });
  for (let x = 24; x <= 34; x++) w.type[at(x, 21)] = w.WATER;
  assert.equal(w.pushHeroSideways(w.hero, 21, 1), true);
  assert.equal(w.type[at(24, 21)], w.E);
  assert.equal(w.type[at(20, 21)], w.WATER);
});

test("falling sand stays outside the player and is conserved", () => {
  const w = world();
  const at = (x, y) => y * w.W + x;
  Object.assign(w.hero, { x: 20, y: 20 });
  w.type[at(21, 17)] = w.SAND;
  w.step(1, w.W - 2, 1, w.H - 2);
  assert.equal(w.type[at(21, 19)], w.SAND);
  for (let y = 20; y < 26; y++) {
    for (let x = 20; x < 24; x++) assert.notEqual(w.type[at(x, y)], w.SAND);
  }
});

test("other bodies do not push sand", () => {
  const w = world();
  const at = (x, y) => y * w.W + x;
  const enemy = { x: 20, y: 20, w: 4, h: 6, vx: 1, vy: 0 };
  for (let y = 20; y < 26; y++) w.type[at(24, y)] = w.SAND;
  w.moveBody(enemy);
  assert.ok(enemy.x < 20.01);
  assert.equal(w.type[at(24, 21)], w.SAND);
  assert.equal(w.type[at(25, 21)], w.E);
});

test("particles outside the active area still update after the stamp wraps", () => {
  const w = world();
  const at = (x, y) => y * w.W + x;
  w.type[at(20, 10)] = w.SAND;
  w.stamp[at(20, 10)] = 1;
  for (let i = 0; i < 254; i++) w.step(1, 2, 1, 2);
  w.step(20, 20, 10, 10);
  assert.equal(w.type[at(20, 14)], w.SAND);
});
