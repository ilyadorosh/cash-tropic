import assert from "node:assert/strict";
import test from "node:test";
import { type Meter, report, verdict } from "../app/engine/profile";

const m = (own: number): Meter => ({
  ms: [30, own, 1, 1, 1],
  slow: 3,
  all: 90,
  size: [300, 600],
  screen: [900, 1800],
  land: 25_657_344,
  gpu: "Some chip",
});
const laps = (...ms: number[]) =>
  ms.map((v, i) => ({ pixels: 80_000 * 2 ** i, ms: v }));

test("the profiler says which part is the slow one, and nothing without proof", () => {
  assert.equal(verdict(m(3), []), "");
  assert.match(verdict(m(20), []), /processor is the limit/);
  assert.match(verdict(m(3), laps(16.6, 16.7, 16.7, 16.7)), /Nothing holds/);
  assert.match(verdict(m(3), laps(16.6, 17, 28, 55)), /graphics chip.*160,000/);
  assert.match(verdict(m(3), laps(40, 90)), /even with a coarse picture/);
  assert.match(verdict(m(3), laps(33, 33, 34, 34)), /battery/);
});

test("what you copy has the numbers in it, and nothing about you", () => {
  const text = report(m(3), laps(16.6, 17, 28), { cores: 8 });
  assert.match(text, /33 per second/);
  assert.match(text, /160k pixels: 17.0 ms/);
  assert.match(text, /Land: 26 MB/);
  assert.doesNotMatch(text, /undefined|NaN/);
});
