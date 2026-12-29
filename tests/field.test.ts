import assert from "node:assert/strict";
import test from "node:test";
import {
  FieldSimulation,
  getFieldHeight,
  parseFieldSample,
} from "../app/game/fieldModel";

test("identical seeds create identical spin fields", () => {
  const first = new FieldSimulation(16, 42);
  const second = new FieldSimulation(16, 42);
  assert.deepEqual(first.spins, second.spins);
  assert.deepEqual(first.metrics, second.metrics);
});

test("a uniform field has minimal energy and full magnetization", () => {
  const sim = new FieldSimulation(8);
  sim.spins.fill(1);
  const metrics = sim.measure();
  assert.equal(metrics.energy, -2);
  assert.equal(metrics.magnetization, 1);
  assert.equal(metrics.domainWall, 0);
  assert.equal(metrics.entropy, 0);
  assert.equal(metrics.freeEnergy, -2);
});

test("digging and seeding update excavation state exactly once", () => {
  const sim = new FieldSimulation(8);
  assert.equal(sim.dig(0), true);
  assert.equal(sim.spins[0], 0);
  assert.equal(sim.excavated, 1);
  assert.equal(sim.dig(0), false);
  assert.equal(sim.excavated, 1);
  assert.equal(sim.seedCell(0, 1), true);
  assert.equal(sim.spins[0], 1);
  assert.equal(sim.excavated, 0);
  assert.equal(sim.seedCell(0, -1), false);
});

test("metropolis steps never refill excavated cells", () => {
  const sim = new FieldSimulation(16, 7);
  for (const index of [0, 1, 17, 40, 100]) sim.dig(index);
  sim.step(4);
  for (const index of [0, 1, 17, 40, 100]) assert.equal(sim.spins[index], 0);
  assert.equal(sim.excavated, 5);
});

test("temperature controls are clamped and quench and heat work", () => {
  const sim = new FieldSimulation(8);
  sim.setTemperature(100);
  assert.equal(sim.temperature, 5);
  sim.setTemperature(0);
  assert.equal(sim.temperature, 0.2);
  sim.quench();
  assert.equal(sim.temperature, 0.4);
  sim.heatShock();
  assert.equal(sim.temperature, 4);
});

test("field samples round-trip with recomputed metrics", () => {
  const sim = new FieldSimulation(16, 99);
  sim.dig(3);
  sim.dig(20);
  sim.setTemperature(1.5);
  sim.step(2);
  const sample = sim.snapshot();
  const parsed = parseFieldSample(JSON.stringify(sample));
  assert.ok(parsed);
  assert.equal(parsed.size, sample.size);
  assert.deepEqual(parsed.spins, sample.spins);
  assert.equal(parsed.temperature, sample.temperature);
  assert.equal(parsed.excavated, 2);
  assert.ok(
    Math.abs(parsed.metrics.freeEnergy - sample.metrics.freeEnergy) < 1e-12,
  );
});

test("invalid or malformed samples are rejected", () => {
  assert.equal(parseFieldSample(null), null);
  assert.equal(parseFieldSample("not json"), null);
  assert.equal(parseFieldSample(JSON.stringify({ version: 2 })), null);
  assert.equal(
    parseFieldSample(
      JSON.stringify({ version: 1, size: 8, spins: [], temperature: 2 }),
    ),
    null,
  );
  assert.equal(
    parseFieldSample(
      JSON.stringify({
        version: 1,
        size: 8,
        spins: Array(64).fill(4),
        temperature: 2,
      }),
    ),
    null,
  );
  assert.equal(
    parseFieldSample(
      JSON.stringify({
        version: 1,
        size: 8,
        spins: Array(64).fill(1),
        temperature: 99,
      }),
    ),
    null,
  );
});

test("excavated cells form lower terrain in the 3D sample", () => {
  const sim = new FieldSimulation(8);
  sim.spins.fill(1);
  sim.measure();
  sim.dig(0);
  const sample = sim.snapshot();
  assert.equal(getFieldHeight(sample, 0), -0.85);
  assert.ok(getFieldHeight(sample, 1) > -0.85);
  assert.equal(getFieldHeight(sample, -1), 0);
  assert.equal(getFieldHeight(sample, 999), 0);
});

test("flow, heat, and score remain bounded during long runs", () => {
  const sim = new FieldSimulation(16, 1234);
  for (let index = 0; index < 100; index += 1) sim.step(2);
  assert.ok(sim.flow >= 0 && sim.flow <= 1);
  assert.ok(sim.heat >= 0 && sim.heat <= 1);
  assert.ok(sim.score >= 0);
  assert.ok(Number.isFinite(sim.metrics.freeEnergy));
});
