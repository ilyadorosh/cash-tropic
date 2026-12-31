import assert from "node:assert/strict";
import test from "node:test";
import { Cosmos } from "../app/cosmos/first/sim";

test("the first sky runs: fly, throw a black hole, get it back", () => {
  const sim = Cosmos.create({ seed: 7 });
  sim.start(false);
  const { w } = sim;
  const start = w.p.m;
  const seen = new Set<string>();
  const run = (n: number, input = {}) => {
    for (let i = 0; i < n; i++)
      for (const e of sim.step(1 / 60, input)) seen.add(e.type);
  };
  run(60, { fly: { x: 1, y: 0, s: 1 } });
  assert.ok(w.p.vx > 40, "flying makes you move");
  assert.ok(start > 0 && Number.isFinite(w.p.m));
  w.p.m = 6;
  assert.equal(sim.cast(-90, 0), true);
  assert.ok(w.p.m < 6, "a black hole is made of your own mass");
  assert.equal(w.holes.filter((h: { wild: boolean }) => !h.wild).length, 1);
  run(60 * 11);
  assert.ok(seen.has("cast") && seen.has("paid"), [...seen].join());
});

test("the same seed gives the same first sky", () => {
  const go = () => {
    const sim = Cosmos.create({ seed: 3 });
    sim.start(false);
    for (let i = 0; i < 200; i++) sim.step(1 / 60, {});
    return [sim.w.p.x, sim.w.p.y, sim.w.motes.length];
  };
  assert.deepEqual(go(), go());
});
