import assert from "node:assert/strict";
import test from "node:test";
import { createCave, H, W } from "../app/cave/sim";
import { STUFF, tidyWish } from "../app/cave/wish";

const count = (type: Uint8Array, t: number) =>
  type.reduce((n, x) => n + +(x === t), 0);

/** An empty box with a floor, and the hero far away from it. */
function room() {
  const h = createCave({ calm: true });
  h.type.fill(0);
  for (let x = 0; x < W; x++)
    for (const y of [0, 200, H - 1]) h.type[y * W + x] = 13;
  for (let y = 0; y < H; y++) h.type[y * W] = h.type[y * W + W - 1] = 13;
  h.enemies.length = 0;
  Object.assign(h.hero, { x: 20, y: 190 });
  h.cam.x = 160;
  h.cam.y = 150;
  return h;
}

test("every cave has a gate that can be reached by digging", () => {
  for (let n = 0; n < 5; n++) {
    const h = createCave({ calm: true });
    assert.ok(h.portal.y > h.hero.y + 300);
    for (let k = 0; k < 9; k++) {
      h.tunnel(110);
      h.hero.x = h.portal.x;
      h.hero.y += 50;
    }
    // Air or a liquid: nothing the hero could get stuck on.
    const at = h.type[h.portal.y * W + h.portal.x];
    assert.ok(![1, 2, 8, 11, 13, 14].includes(at), `material ${at}`);
  }
});

test("a wish for gold falls, lands and is still gold", () => {
  const h = room();
  assert.equal(h.pour(STUFF.gold, 200, 160, 150, 20), 200);
  h.start();
  for (let n = 0; n < 200; n++) h.tick(200, 120);
  assert.equal(count(h.type, STUFF.gold), 200);
  for (let x = 1; x < W - 1; x++) assert.equal(h.type[120 * W + x], 0);
});

test("lava meets water and becomes stone and steam", () => {
  const h = room();
  h.pour(STUFF.water, 300, 160, 190, 20);
  h.pour(STUFF.lava, 200, 160, 160, 12);
  h.start();
  for (let n = 0; n < 150; n++) h.tick(200, 120);
  assert.ok(count(h.type, 14) > 0, "obsidian");
  assert.ok(count(h.type, STUFF.lava) < 200);
});

test("nothing is ever poured on the player", () => {
  const h = room();
  h.pour(STUFF.lava, 900, h.hero.x + 2, h.hero.y + 3, 6);
  for (let y = 0; y < h.hero.h; y++)
    for (let x = 0; x < h.hero.w; x++)
      assert.equal(h.type[(h.hero.y + y) * W + h.hero.x + x], 0);
});

test("only a valid wish leaves the model", () => {
  assert.deepEqual(tidyWish("nonsense"), { say: "" });
  assert.deepEqual(
    tidyWish({ say: " Hm. ", pour: "gold", where: "moon", amount: 1e9 }),
    { say: "Hm.", pour: "gold", where: "above", amount: 900 },
  );
  assert.deepEqual(
    tidyWish({ say: "x", pour: "constructor", amount: 5, heal: "yes" }),
    { say: "x" },
  );
});

test("sand falls on every screen shape, also between two cells", () => {
  const h = room();
  h.pour(STUFF.sand, 200, 160, 150, 20);
  const middle = () => {
    let sum = 0;
    let n = 0;
    h.type.forEach((t, i) => {
      if (t !== STUFF.sand) return;
      sum += Math.floor(i / W);
      n++;
    });
    return sum / n;
  };
  const before = middle();
  h.start();
  for (let n = 0; n < 60; n++) h.tick(84.37, 155.389);
  assert.ok(middle() > before + 20, `${before} to ${middle()}`);
});
