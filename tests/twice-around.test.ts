import assert from "node:assert/strict";
import test from "node:test";
import { type Spot, Sim, TILES, WALL, wrap } from "../app/twice-around/sim";

const still = { ahead: 0, side: 0, quiet: false };

/** Walks a spot around the pillar by hand, one small turn at a time. */
function circle(sim: Sim, turns: number) {
  const n = Math.round(turns * 200);
  for (let i = 0; i < n; i++) {
    const p = sim.player;
    // Face along the circle and hold the radius.
    const a = Math.atan2(p.z, p.x);
    const pull = (Math.hypot(p.x, p.z) - 2.4) * 2;
    const dx = -Math.sin(a) - Math.cos(a) * pull;
    const dz = Math.cos(a) - Math.sin(a) * pull;
    sim.yaw = Math.atan2(-dx, -dz);
    sim.step((Math.PI * 2 * 2.4) / 200 / 4.3, { ...still, ahead: 1 });
  }
}

test("once around the pillar is another world, twice is home", () => {
  const sim = new Sim(2);
  Object.assign(sim.player, { x: 2.4, z: 0, phi: 0.0001 });
  const home: Spot = { ...sim.player };
  circle(sim, 1);
  assert.ok(Math.hypot(sim.player.x - home.x, sim.player.z - home.z) < 0.4);
  assert.equal(sim.reach(home, sim.player), Infinity);
  circle(sim, 1);
  assert.ok(sim.reach(home, sim.player) < 0.6);
});

test("steps are two-way and every tile has its neighbours", () => {
  for (const worlds of [2, 3, 4]) {
    const sim = new Sim(worlds);
    const free = new Set<number>([sim.cell(sim.player)]);
    free.forEach((n) => sim.neighbors(n).forEach((m) => free.add(m)));
    assert.equal(free.size + sim.blocks.length, TILES.length * worlds);
    free.forEach((n) => {
      assert.equal(sim.cell(sim.spot(n)), n);
      sim.neighbors(n).forEach((m) => {
        assert.ok(sim.neighbors(m).includes(n));
        assert.ok(Math.abs(sim.sweep(sim.spot(n), sim.spot(m))) < 2);
      });
    });
  }
});

test("A* finds the shortest way through the folded room", () => {
  const sim = new Sim(3, 5);
  const start = sim.cell(sim.player);
  const steps = new Map([[start, 0]]);
  const queue = [start];
  for (const at of queue)
    for (const n of sim.neighbors(at))
      if (!steps.has(n)) {
        steps.set(n, steps.get(at)! + 1);
        queue.push(n);
      }
  queue.forEach((n) =>
    assert.equal(sim.route(start, n)!.length - 1, steps.get(n)),
  );
});

test("the hunter sleeps until a light is taken, then finds you", () => {
  const sim = new Sim(2);
  for (let i = 0; i < 200; i++) sim.step(0.05, still);
  assert.equal(sim.mood, "asleep");
  assert.equal(sim.over, null);
  Object.assign(sim.player, sim.lights[0]);
  for (let i = 0; i < 1200 && !sim.over; i++) sim.step(0.05, still);
  assert.equal(sim.over, "caught");
});

function floods(sim: Sim, start: number) {
  const steps = new Map([[start, 0]]);
  const from = new Map<number, number>();
  const queue = [start];
  for (const at of queue)
    for (const n of sim.neighbors(at))
      if (!steps.has(n)) {
        steps.set(n, steps.get(at)! + 1);
        from.set(n, at);
        queue.push(n);
      }
  return { steps, from };
}

/** Goes for a light when it can get there first, and otherwise keeps away. */
function play(sim: Sim) {
  let to = sim.player;
  for (let i = 0; i < 180 * 20 && !sim.over; i++) {
    if (i % 5 === 0) {
      const at = sim.cell(sim.player);
      const mine = floods(sim, at);
      const its = floods(sim, sim.cell(sim.hunter)).steps;
      const awake = sim.mood !== "asleep";
      const spare = (n: number) =>
        awake ? its.get(n)! - mine.steps.get(n)! : 99;
      const back = (n: number) => {
        const path = [n];
        while (path[0] !== at) path.unshift(mine.from.get(path[0])!);
        return path;
      };
      const goals = sim.open
        ? [{ ...sim.door, z: WALL - 1.2 }]
        : sim.lights.filter((l) => !l.taken);
      const all = Array.from(mine.steps.keys());
      const safe = goals
        .map((g) => sim.cell(g))
        .filter((n) => back(n).every((m) => spare(m) > 1))
        .sort((a, b) => mine.steps.get(a)! - mine.steps.get(b)!)[0];
      const run = () =>
        all
          .filter((n) => back(n).every((m) => m === at || spare(m) > 0))
          .sort((a, b) => its.get(b)! - its.get(a)!)[0] ?? at;
      const path = back(safe ?? run());
      to = sim.spot(path[1] ?? path[0]);
      const close = [...goals, ...(sim.open ? [sim.door] : [])].find(
        (g) => sim.reach(g, sim.player) < 2.2,
      );
      if (close) to = close;
    }
    sim.yaw = Math.atan2(-(to.x - sim.player.x), -(to.z - sim.player.z));
    sim.step(0.05, { ...still, ahead: 1 });
    sim.events.length = 0;
  }
  return `${sim.over} ${Math.round(sim.time)}s`;
}

test("rooms can be escaped, but not by everyone", () => {
  const results = [2, 3, 4].map((worlds) =>
    Array.from({ length: 5 }, (_, i) => play(new Sim(worlds, i + 1))),
  );
  if (process.env.SHOW) console.log(results);
  results.forEach((r) => assert.ok(r.some((x) => x.startsWith("out"))));
  assert.ok(Math.abs(wrap(7) - (7 - Math.PI * 2)) < 1e-9);
});
