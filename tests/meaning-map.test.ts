import assert from "node:assert/strict";
import test from "node:test";
import {
  createMeaningState,
  zoneAt,
  placeAt,
  visitCodeNode,
  tickMeaning,
  syncFromEngine,
  temperatureHeatMultiplier,
  saveMeaningProgress,
  loadMeaningProgress,
  MEANING_ZONES,
  MEANING_PLACES,
  SERVED_HEALTH_DAMAGE,
  SERVED_REP_DAMAGE,
  type TickInput,
} from "../app/game/MeaningMap";

const idle: TickInput = {
  dx: 0,
  dy: 0,
  stunt: false,
  build: false,
  enter: false,
};
const stunt: TickInput = {
  dx: 0,
  dy: 0,
  stunt: true,
  build: false,
  enter: false,
};
const build: TickInput = {
  dx: 0,
  dy: 0,
  stunt: false,
  build: true,
  enter: false,
};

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
  state.lawyers.push({
    pos: { x: state.player.x + 0.02, y: state.player.y },
    speed: 0.3,
  });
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
  tickSeconds(state, 1.5, {
    dx: 1,
    dy: 0,
    stunt: false,
    build: false,
    enter: false,
  });
  assert.ok(
    state.player.x < 0,
    `expected wrap-around to negative x, got ${state.player.x}`,
  );
  assert.ok(Math.abs(state.player.x) <= 1 && Math.abs(state.player.y) <= 1);
});

test("building a totem costs money and caps at the max", () => {
  const state = createMeaningState();
  state.player = { x: -0.8, y: 0.55 };
  const moneyBefore = state.money;
  tickMeaning(state, build, 1 / 60);
  assert.equal(state.totems.length, 1);
  assert.equal(state.money, moneyBefore - 100);
  assert.ok(state.buildCooldown > 0);
  // cooldown blocks an immediate second build
  tickMeaning(state, build, 1 / 60);
  assert.equal(state.totems.length, 1);
  // cap enforcement
  state.money = 10000;
  state.totems = Array.from({ length: 5 }, (_, i) => ({
    id: i,
    pos: { x: 0, y: 0 },
    hp: 2,
    bornAt: 0,
  }));
  state.buildCooldown = 0;
  tickMeaning(state, build, 1 / 60);
  assert.equal(state.totems.length, 5);
});

test("totem aura decays heat; lawyers are bought off and destroy it", () => {
  const state = createMeaningState();
  state.player = { x: -0.8, y: 0.55 };
  tickMeaning(state, build, 1 / 60);
  const totem = state.totems[0];
  // aura decays heat for a player standing in it
  state.heat = 0.5;
  tickMeaning(state, idle, 1);
  assert.ok(state.heat < 0.5);
  // a lawyer reaching the totem is absorbed and damages it
  state.heat = 0;
  state.lawyers.push({
    pos: { x: totem.pos.x + 0.01, y: totem.pos.y },
    speed: 0.3,
  });
  tickMeaning(state, idle, 1 / 60);
  assert.equal(state.lawyers.length, 0);
  assert.equal(state.totems[0].hp, 1);
  // second hit crumbles it
  state.lawyers.push({
    pos: { x: totem.pos.x + 0.01, y: totem.pos.y },
    speed: 0.3,
  });
  tickMeaning(state, idle, 1 / 60);
  assert.equal(state.totems.length, 0);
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

test("European landmarks are discoverable by torus distance", () => {
  const airport = MEANING_PLACES.find(
    (place) => place.id === "berlin-airport",
  )!;
  assert.equal(placeAt(airport.center)?.id, airport.id);
  assert.equal(placeAt({ x: 0.45, y: 0.4 }), null);
});

test("airport entry folds topology into its linked station", () => {
  const state = createMeaningState();
  const airport = MEANING_PLACES.find(
    (place) => place.id === "berlin-airport",
  )!;
  const station = MEANING_PLACES.find(
    (place) => place.id === "amsterdam-station",
  )!;
  state.player = { ...airport.center };
  tickMeaning(state, { ...idle, enter: true }, 1 / 60);
  assert.ok(
    Math.abs(state.player.x - station.center.x) < 1e-9 &&
      Math.abs(state.player.y - station.center.y) < 1e-9,
  );
  assert.ok(state.completedPlaces.includes(airport.id));
});

test("AI port prepares but never sends an access request", () => {
  const state = createMeaningState();
  const port = MEANING_PLACES.find((place) => place.id === "ai-access-port")!;
  state.player = { ...port.center };
  tickMeaning(state, { ...idle, enter: true }, 1 / 60);
  assert.equal(state.accessRequestReady, true);
  assert.match(state.message, /nothing is sent automatically/);
});

test("code archaeology visits modules once and supports faster iterations", () => {
  const state = createMeaningState();
  state.iterationSpeed = 2;
  state.player = { x: 0.98, y: 0 };
  tickSeconds(state, 0.4, {
    dx: 1,
    dy: 0,
    stunt: false,
    build: false,
    enter: false,
  });
  assert.ok(state.time >= 0.79);
  assert.equal(visitCodeNode(state, "Engine3D.tsx"), true);
  assert.equal(state.codeNodesVisited.length, 1);
  visitCodeNode(state, "Engine3D.tsx");
  assert.equal(state.codeNodesVisited.length, 1);
  assert.equal(visitCodeNode(state, "secret.md"), false);
});
