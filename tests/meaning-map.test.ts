import assert from "node:assert/strict";
import test from "node:test";
import {
  createMeaningState,
  zoneAt,
  tickMeaning,
  syncFromEngine,
  temperatureHeatMultiplier,
  saveMeaningProgress,
  loadMeaningProgress,
  MEANING_ZONES,
  SERVED_HEALTH_DAMAGE,
  SERVED_REP_DAMAGE,
  type TickInput,
} from "../app/game/MeaningMap";

const idle: TickInput = { dx: 0, dy: 0, stunt: false };
const stunt: TickInput = { dx: 0, dy: 0, stunt: true };

function tickSeconds(
  state: ReturnType<typeof createMeaningState>,
  seconds: number,
  input: TickInput = idle,
) {
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) tickMeaning(state, input, dt);
}

test("zoneAt finds the Matrix District and empty void", () => {
  const matrix = MEANING_ZONES.find((z) => z.id === "matrix-district")!;
  assert.equal(zoneAt({ ...matrix.center })?.id, "matrix-district");
  assert.equal(zoneAt({ x: -0.9, y: 0.9 }), null);
});

test("crossing into the Matrix District builds heat into lawsuit stars", () => {
  const state = createMeaningState();
  const matrix = MEANING_ZONES.find((z) => z.id === "matrix-district")!;
  state.player = { ...matrix.center };
  tickSeconds(state, 6);
  assert.ok(state.suit >= 1, "expected at least one lawsuit star");
  assert.ok(state.lawyers.length >= 1, "a lawyer should be pursuing");
  assert.ok(state.visitedZones.includes("matrix-district"));
});

test("safe zone never builds heat and cools existing heat", () => {
  const state = createMeaningState();
  state.heat = 0.5;
  tickSeconds(state, 3);
  assert.equal(state.suit, 0);
  assert.ok(state.heat < 0.5);
});

test("higher temperature accelerates heat gain", () => {
  assert.ok(temperatureHeatMultiplier(1.5) > temperatureHeatMultiplier(0.2));
  const cold = createMeaningState();
  const hot = createMeaningState();
  const desert = MEANING_ZONES.find((z) => z.id === "dmca-desert")!;
  cold.player = { ...desert.center };
  hot.player = { ...desert.center };
  cold.temperature = 0;
  hot.temperature = 2;
  tickSeconds(cold, 2);
  tickSeconds(hot, 2);
  assert.ok(hot.heat > cold.heat * 2);
});

test("stunt folds spacetime: antipode jump, star burned, cooldown", () => {
  const state = createMeaningState();
  state.player = { x: 0.6, y: 0.45 };
  state.suit = 2;
  state.heat = 0.8;
  state.engineSpeed = 80; // fast driving unlocks stunts
  tickMeaning(state, stunt, 1 / 60);
  assert.equal(state.suit, 1);
  assert.ok(state.heat <= 0.25);
  assert.equal(state.stuntCount, 1);
  assert.ok(state.stuntCooldown > 0);
  // wormhole: the player lands at the antipode
  assert.ok(
    Math.abs(state.player.x - -0.6) < 1e-9 &&
      Math.abs(state.player.y - -0.45) < 1e-9,
    `expected antipode (-0.6,-0.45), got (${state.player.x},${state.player.y})`,
  );
  // immediately stunting again is blocked by the cooldown
  tickMeaning(state, stunt, 1 / 60);
  assert.equal(state.suit, 1);
});

test("a caught lawyer serves papers: health and reputation damage", () => {
  const state = createMeaningState();
  state.player = { x: -0.8, y: 0.55 }; // the void — no zone effects, inside the disc
  state.lawyers.push({ pos: { x: state.player.x + 0.02, y: state.player.y }, speed: 0.3 });
  const repBefore = state.reputation;
  tickMeaning(state, idle, 1 / 60);
  assert.equal(state.health, 100 - SERVED_HEALTH_DAMAGE);
  assert.equal(state.reputation, repBefore - SERVED_REP_DAMAGE);
  assert.equal(state.lawyers.length, 0);
  assert.ok(state.servedFlash > 0);
});

test("engine sync mirrors damage and speed but never heals", () => {
  const state = createMeaningState();
  state.health = 60;
  syncFromEngine(state, { health: 40, wanted: 2, speed: 55, money: 900 });
  assert.equal(state.health, 40);
  assert.equal(state.engineSpeed, 55);
  assert.equal(state.money, 900);
  assert.ok(state.heat > 0, "police wanted bleeds into legal heat");
  syncFromEngine(state, { health: 90, wanted: 0, speed: 0, money: 900 });
  assert.equal(state.health, 40, "engine sync must not heal");
});

test("meaning-space is a torus: crossing the rim wraps to the far side", () => {
  const state = createMeaningState();
  state.player = { x: 0.98, y: 0 };
  tickSeconds(state, 1.5, { dx: 1, dy: 0, stunt: false });
  assert.ok(
    state.player.x < 0,
    `expected wrap-around to negative x, got ${state.player.x}`,
  );
  assert.ok(Math.abs(state.player.x) <= 1 && Math.abs(state.player.y) <= 1);
});

test("progress round-trips through storage", () => {
  const state = createMeaningState();
  state.reputation = 42;
  state.stuntCount = 7;
  state.visitedZones.push("matrix-district");
  const mem = new Map<string, string>();
  const storage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
  };
  saveMeaningProgress(state, storage);
  const restored = loadMeaningProgress(createMeaningState(), storage);
  assert.equal(restored.reputation, 42);
  assert.equal(restored.stuntCount, 7);
  assert.deepEqual(restored.visitedZones, ["matrix-district"]);
});
