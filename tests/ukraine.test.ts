import assert from "node:assert/strict";
import test from "node:test";
import { UKRAINE } from "../app/cave/places";
import { createCave, E, GENTLE, H, KIND, LEAF, W } from "../app/cave/sim";

const arrive = (from: number) => {
  const h = createCave({ calm: true, places: UKRAINE, from });
  h.start();
  return h;
};
const wait = (h: ReturnType<typeof arrive>, ticks: number) => {
  for (let n = 0; n < ticks; n++) h.tick(160, 100);
};

test("nothing can burn, bite or blow up on the road", () => {
  assert.deepEqual(
    GENTLE.map((t) => t.id),
    ["dig", "water", "grow"],
  );
  UKRAINE.forEach((_, n) => {
    const h = arrive(n + 1);
    wait(h, 120);
    assert.equal(h.enemies.length, 0);
    assert.equal(h.hero.hp, h.hero.max);
    for (const t of h.type) assert.ok(![5, 6, 7].includes(t), `material ${t}`);
  });
});

UKRAINE.forEach((place, n) => {
  test(`${place.name}: you stand on it, and can dig to the gate`, () => {
    const h = arrive(n + 1);
    assert.equal(h.place, place);
    wait(h, 90);
    assert.ok(h.hero.ground, "stands on something");
    assert.ok(h.hero.y < place.edge(Math.round(h.hero.x)) + 4, "outside");

    // Everything between you and both goals can be dug, poured or swum.
    const seen = new Uint8Array(W * H);
    const todo = [Math.round(h.hero.y) * W + Math.round(h.hero.x)];
    while (todo.length) {
      const i = todo.pop()!;
      if (seen[i] || h.type[i] === 13) continue;
      seen[i] = 1;
      for (const d of [1, -1, W, -W]) todo.push(i + d);
    }
    assert.ok(seen[h.portal.y * W + h.portal.x], "gate");
    assert.ok(seen[h.keep.y * W + h.keep.x], "keepsake");
    assert.ok(h.portal.y > place.start[1] + 300, "deep");
  });

  test(`${place.name}: the keepsake is yours, and the gate leads on`, () => {
    const h = arrive(n + 1);
    Object.assign(h.hero, { x: h.keep.x - 2, y: h.keep.y - 3 });
    wait(h, 3);
    assert.ok(h.keep.taken);
    Object.assign(h.hero, { x: h.portal.x - 2, y: h.portal.y - 3 });
    wait(h, 1);
    if (n === UKRAINE.length - 1) assert.equal(h.state, "won");
    else assert.equal(h.depth, n + 2);
  });
});

test("a tree grows under your feet and carries you up", () => {
  const h = arrive(2);
  wait(h, 60);
  const before = h.hero.y;
  h.select(2);
  h.input.aiming = true;
  const aim = () => Object.assign(h.aim, { x: h.hero.x + 2, y: h.hero.y + 40 });
  aim();
  h.input.fire = true;
  wait(h, 1);
  h.input.fire = false;
  wait(h, 120);
  assert.ok(h.hero.y < before - 12, `${before} to ${h.hero.y}`);
  assert.ok(h.hero.ground, "stands on the crown");
  assert.ok(h.type.includes(LEAF));
});

test("the Poltva keeps running, and never floods its vault", () => {
  const h = arrive(2);
  Object.assign(h.hero, { x: 158, y: 240 });
  const wet = () => h.type.reduce((n, t) => n + +(KIND[t] === 3), 0);
  wait(h, 300);
  const early = wet();
  wait(h, 900);
  assert.ok(wet() > 500, "there is a river");
  assert.ok(wet() < early * 1.6 + 400, `${early} to ${wet()}`);
  assert.equal(h.type[226 * W + 100], E);
});

test("somebody who only walks, floats and digs gets through every town", () => {
  UKRAINE.forEach((place, n) => {
    const h = arrive(n + 1);
    h.input.aiming = h.input.fire = true;
    let ticks = 0;
    let best = 0;
    let mark = 0;
    let stuck = 0;
    while (h.place === place && h.state === "play" && ticks < 60 * 180) {
      const { hero, portal } = h;
      const dx = portal.x - hero.x - 2;
      // Down first, sideways near the bottom. When stuck, first a good push
      // sideways, then a few hops.
      const near = portal.y - hero.y < 70;
      const side = Math.sign(dx) * (near || stuck > 90 ? 1 : 0.4);
      h.input.mx = Math.abs(dx) < 3 ? 0 : side;
      h.input.up = stuck % 480 > 240 && stuck % 60 < 25;
      Object.assign(h.aim, {
        x: hero.x + 2 + (Math.abs(dx) < 3 ? 0 : side * 20),
        // Wedged under a lip, it digs level and above, like anybody would.
        y:
          hero.y +
          (hero.y > portal.y - 4 ? 0 : stuck > 120 ? (stuck % 90) / 5 - 4 : 14),
      });
      h.tick(160, 100);
      // Sinking slowly is getting somewhere, too.
      stuck++;
      if (hero.y > mark + 3) {
        mark = hero.y;
        stuck = 0;
      }
      best = Math.max(best, hero.y);
      ticks++;
    }
    assert.ok(h.place !== place || h.state === "won", `${place.name} ${best}`);
  });
});

test("in water you sink on your own, and dive when you want to", () => {
  const fall = (down: boolean) => {
    const h = arrive(2);
    for (let i = 0; i < W * H; i++) if (h.type[i]) h.type[i] = 3;
    Object.assign(h.hero, { x: 158, y: 240, vx: 0, vy: 0 });
    for (let y = 200; y < 420; y++)
      for (let x = 100; x < 220; x++) h.type[y * W + x] = 3;
    h.input.down = down;
    wait(h, 60);
    return h.hero.y - 240;
  };
  const slow = fall(false);
  assert.ok(slow > 8, `${slow}`);
  assert.ok(fall(true) > slow * 2);
});
