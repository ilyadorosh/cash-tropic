import assert from "node:assert/strict";
import test from "node:test";
import {
  createLogisticsState,
  DEFAULT_LOGISTICS_SETTINGS,
  findLogisticsPath,
  findLogisticsRoute,
  getLogisticsPackagePosition,
  INITIAL_ROUTE_IDS,
  LOGISTICS_ROUTES,
  stepLogistics,
  TARGET_DELIVERIES,
  toggleLogisticsRoute,
  type LogisticsSettings,
  type LogisticsState,
} from "../app/game/logisticsModel";

function advance(
  initial: LogisticsState,
  settings: LogisticsSettings,
  seconds: number,
): LogisticsState {
  let state = initial;
  const steps = Math.ceil(seconds / 0.05);
  for (let index = 0; index < steps; index += 1) {
    state = stepLogistics(state, settings, 0.05);
  }
  return state;
}

test("the initial network connects the depot to the destination", () => {
  const state = createLogisticsState();
  const path = findLogisticsPath(state.routes);
  assert.ok(path);
  assert.deepEqual(path.routes, INITIAL_ROUTE_IDS);
  assert.equal(path.nodes[0], "depot");
  assert.equal(path.nodes.at(-1), "destination");
  assert.ok(path.seconds > 0);
});

test("every candidate route has valid, distinct endpoints", () => {
  assert.equal(
    new Set(LOGISTICS_ROUTES.map((route) => route.id)).size,
    LOGISTICS_ROUTES.length,
  );
  for (const route of LOGISTICS_ROUTES) {
    assert.notEqual(route.a, route.b);
    assert.equal(findLogisticsRoute(route.a, route.b)?.id, route.id);
    assert.equal(findLogisticsRoute(route.b, route.a)?.id, route.id);
  }
});

test("route toggles are immutable and disconnected networks have no path", () => {
  const initial = createLogisticsState();
  const added = toggleLogisticsRoute(initial, "depot", "west");
  assert.equal(initial.routes.length, 3);
  assert.equal(added.routes.length, 4);
  assert.ok(added.routes.some((route) => route.id === "depot-west"));

  const removed = toggleLogisticsRoute(added, "central", "port");
  assert.equal(
    removed.routes.some((route) => route.id === "central-port"),
    false,
  );
  assert.equal(findLogisticsPath(removed.routes), null);
  assert.equal(toggleLogisticsRoute(initial, "depot", "depot"), initial);
});

test("editing routes reroutes active packages onto valid edges", () => {
  const running = createLogisticsState("running");
  const active = advance(running, DEFAULT_LOGISTICS_SETTINGS, 3);
  assert.ok(active.packages.length > 0);

  const edited = toggleLogisticsRoute(active, "central", "port");
  const routeIds = new Set(edited.routes.map((route) => route.id));
  for (const item of edited.packages) {
    if (!item.path) continue;
    assert.ok(item.routeIds.every((routeId) => routeIds.has(routeId)));
  }
});

test("the default run delivers packages and awards score", () => {
  const state = advance(
    createLogisticsState("running"),
    DEFAULT_LOGISTICS_SETTINGS,
    20,
  );
  assert.ok(state.delivered > 0);
  assert.ok(state.score > 0);
  assert.ok(state.elapsed > 0);
  for (const item of state.packages) {
    const position = getLogisticsPackagePosition(item);
    assert.ok(Number.isFinite(position.x));
    assert.ok(Number.isFinite(position.y));
  }
});

test("higher overclock settings produce more heat", () => {
  const base = { ...createLogisticsState("running"), routes: [] };
  const normal = advance(base, { multiplier: 1, cooling: 0.5 }, 8);
  const overclocked = advance(base, { multiplier: 3, cooling: 0.5 }, 8);
  assert.ok(overclocked.temperature > normal.temperature);
  assert.ok(overclocked.stability < normal.stability);
});

test("cooling reduces temperature at the same clock multiplier", () => {
  const base = { ...createLogisticsState("running"), routes: [] };
  const hot = advance(base, { multiplier: 2.5, cooling: 0 }, 6);
  const cooled = advance(base, { multiplier: 2.5, cooling: 1 }, 6);
  assert.ok(cooled.temperature < hot.temperature);
  assert.ok(cooled.stability > hot.stability);
});

test("the default settings can complete the delivery target", () => {
  const state = advance(
    createLogisticsState("running"),
    DEFAULT_LOGISTICS_SETTINGS,
    90,
  );
  assert.equal(state.status, "won");
  assert.ok(state.delivered >= TARGET_DELIVERIES);
});

test("a disconnected overclocked network ends in thermal runaway", () => {
  const state = advance(
    { ...createLogisticsState("running"), routes: [] },
    { multiplier: 3, cooling: 0 },
    60,
  );
  assert.equal(state.status, "lost");
  assert.equal(state.stability, 0);
  assert.equal(state.delivered, 0);
});

test("extreme overclocking rewards cooling but still has a hard limit", () => {
  const survived = advance(
    createLogisticsState("running"),
    { multiplier: 2.5, cooling: 1 },
    30,
  );
  const melted = advance(
    createLogisticsState("running"),
    { multiplier: 3, cooling: 1 },
    30,
  );
  assert.equal(survived.status, "won");
  assert.equal(melted.status, "lost");
});

test("paused and finished simulations do not advance", () => {
  const paused = createLogisticsState("paused");
  assert.equal(stepLogistics(paused, DEFAULT_LOGISTICS_SETTINGS, 1), paused);

  const won = { ...createLogisticsState("won"), delivered: TARGET_DELIVERIES };
  assert.equal(stepLogistics(won, DEFAULT_LOGISTICS_SETTINGS, 1), won);
});
