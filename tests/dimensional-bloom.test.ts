import assert from "node:assert/strict";
import test from "node:test";
import {
  BLOOM_STORAGE_KEY,
  DIMENSION_THRESHOLDS,
  WIN_LIFETIME_VALUE,
  createDimensionalState,
  currentRadius,
  loadBloomProgress,
  saveBloomProgress,
  tickDimensionalBloom,
  type BloomInput,
} from "../app/game/DimensionalBloom";

const idle: BloomInput = {
  dx: 0,
  dy: 0,
  pulse: false,
  build: false,
  timeWarp: false,
  enter: false,
};

const pulse: BloomInput = { ...idle, pulse: true };

function tickSeconds(
  state: ReturnType<typeof createDimensionalState>,
  seconds: number,
  input: BloomInput = idle,
) {
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) tickDimensionalBloom(state, input, dt);
}

function farQuanta(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: 10_000 + index,
    pos: { x: index % 2 === 0 ? 0.95 : -0.95, y: 0.95 },
    value: 8,
  }));
}

test("the reverse battle royale zone expands with lifetime value", () => {
  const state = createDimensionalState("expand");
  const start = currentRadius(state);
  assert.equal(state.dimension, 0);
  assert.ok(start < 0.08);

  state.dimension = 5;
  state.lifetimeValue = DIMENSION_THRESHOLDS[5];
  assert.ok(currentRadius(state) > 0.85);
});

test("0D is intentional: idle observation does not create value", () => {
  const state = createDimensionalState("intentional");
  tickSeconds(state, 3);
  assert.equal(state.value, 0);
  assert.equal(state.lifetimeValue, 0);
  assert.equal(state.dimension, 0);
});

test("0D pulse condenses a quantum into value and unlocks 1D", () => {
  const state = createDimensionalState("pulse");
  state.quanta = [
    { id: 999, pos: { x: 0.03, y: 0 }, value: 24 },
    ...farQuanta(4),
  ];
  tickDimensionalBloom(state, pulse, 1 / 60);
  assert.equal(state.value, 24);
  assert.equal(state.lifetimeValue, 24);
  assert.equal(state.dimension, 1);
  assert.equal(state.quanta.length > 0, true, "new quanta refill the line");
});

test("a pulse is one blast, not a self-feeding vacuum", () => {
  const state = createDimensionalState("single-blast");
  state.quanta = [{ id: 999, pos: { x: 0.03, y: 0 }, value: 8 }];
  tickDimensionalBloom(state, pulse, 1 / 60);
  const afterPulse = state.value;
  assert.ok(afterPulse > 0);
  tickSeconds(state, 0.6);
  assert.equal(state.value, afterPulse);
});

test("1D constrains movement to the line; 2D opens the field", () => {
  const state = createDimensionalState("dimensions");
  state.dimension = 1;
  state.quanta = farQuanta(7);
  state.pos = { x: 0, y: 0.2 };
  tickSeconds(state, 0.5, { ...idle, dx: 1, dy: 1 });
  assert.ok(state.pos.x > 0.05);
  assert.ok(Math.abs(state.pos.y) < 0.03, "1D pulls y back to the line");

  state.dimension = 2;
  tickSeconds(state, 0.5, { ...idle, dx: 0, dy: 1 });
  assert.ok(state.pos.y > 0.05, "2D allows vertical movement");
});

test("pulse destroys entropy before it can collapse the point", () => {
  const state = createDimensionalState("entropy");
  state.quanta = farQuanta(5);
  state.entropy = [{ id: 1, pos: { x: 0.1, y: 0 }, vel: { x: 0, y: 0 } }];
  tickDimensionalBloom(state, pulse, 1 / 60);
  assert.equal(state.entropy.length, 0);
  assert.equal(state.value, 4);
  assert.equal(state.coherence, 100);
});

test("3D anchors cost value and harvest nearby quanta", () => {
  const state = createDimensionalState("anchors");
  state.dimension = 3;
  state.value = 50;
  state.lifetimeValue = DIMENSION_THRESHOLDS[3];
  state.quanta = farQuanta(11);
  tickDimensionalBloom(state, { ...idle, build: true }, 1 / 60);
  assert.equal(state.anchors.length, 1);
  assert.equal(state.value, 25);

  const anchor = state.anchors[0];
  anchor.pulseIn = 0;
  state.quanta = [
    { id: 2, pos: { x: anchor.pos.x + 0.03, y: anchor.pos.y }, value: 8 },
  ];
  tickDimensionalBloom(state, idle, 1 / 60);
  assert.equal(state.quanta.length > 0, true, "quanta refill after harvest");
  assert.equal(state.value >= 33, true);
});

test("4D time warp spends value and slows entropy", () => {
  const state = createDimensionalState("time");
  state.dimension = 4;
  state.value = 20;
  state.lifetimeValue = DIMENSION_THRESHOLDS[4];
  state.quanta = farQuanta(13);
  state.entropy = [{ id: 1, pos: { x: 0.6, y: 0 }, vel: { x: -0.2, y: 0 } }];
  tickDimensionalBloom(state, { ...idle, timeWarp: true }, 1 / 60);
  assert.equal(state.value, 5);
  assert.ok(state.timeWarp > 3.9);
  assert.ok(
    state.entropy[0].pos.x > 0.598 && state.entropy[0].pos.x < 0.5995,
    `entropy should barely move while warped, got ${state.entropy[0].pos.x}`,
  );
});

test("5D future gates convert possibility into a completed bloom", () => {
  const state = createDimensionalState("future");
  state.dimension = 5;
  state.value = 120;
  state.lifetimeValue = WIN_LIFETIME_VALUE;
  state.quanta = farQuanta(15);

  state.gates = [
    { id: 1, kind: "city", pos: { x: 0, y: 0 } },
    { id: 2, kind: "atlas", pos: { x: 0.8, y: 0.8 } },
    { id: 3, kind: "kaivos", pos: { x: -0.8, y: -0.8 } },
  ];
  tickDimensionalBloom(state, { ...idle, enter: true }, 1 / 60);
  assert.deepEqual(state.futuresVisited, ["city"]);
  assert.equal(state.lifetimeValue, WIN_LIFETIME_VALUE + 80);

  state.gates = [{ id: 4, kind: "atlas", pos: { x: 0, y: 0 } }];
  state.coherence = 50;
  tickDimensionalBloom(state, { ...idle, enter: true }, 1 / 60);
  assert.deepEqual(state.futuresVisited, ["city", "atlas"]);
  assert.equal(state.coherence, 85);

  state.gates = [{ id: 5, kind: "kaivos", pos: { x: 0, y: 0 } }];
  tickDimensionalBloom(state, { ...idle, enter: true }, 1 / 60);
  assert.deepEqual(state.futuresVisited, ["city", "atlas", "kaivos"]);
  assert.equal(state.won, true);
});

test("bloom progress round-trips through storage", () => {
  const state = createDimensionalState("save");
  state.value = 44;
  state.lifetimeValue = 230;
  state.coherence = 77;
  state.collected = 18;
  state.futuresVisited = ["city", "atlas"];
  const memory = new Map<string, string>();
  const storage = {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => void memory.set(key, value),
  };

  saveBloomProgress(state, storage);
  assert.ok(memory.has(BLOOM_STORAGE_KEY));
  const restored = loadBloomProgress(createDimensionalState("save"), storage);
  assert.equal(restored.value, 44);
  assert.equal(restored.dimension, 4);
  assert.equal(restored.coherence, 77);
  assert.deepEqual(restored.futuresVisited, ["city", "atlas"]);
});
