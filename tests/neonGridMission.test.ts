import assert from "node:assert/strict";
import test from "node:test";
import {
  NeonGridMission,
  NEON_GRID_POSITIONS,
  createInitialNeonGridHudSnapshot,
} from "../app/game/neonGridModel";

const origin = { x: 710, z: 380 };
const at = (x: number, z: number) => ({ x: origin.x + x, z: origin.z + z });

test("the neon grid starts with a reachable transformer objective", () => {
  const mission = new NeonGridMission(origin);
  const snapshot = mission.getSnapshot();
  assert.equal(snapshot.phase, "inspect");
  assert.equal(snapshot.target, "factory");
  assert.equal(snapshot.power, 0);
  assert.equal(snapshot.completed, false);
  assert.equal(mission.nearTarget(at(0, 11)), "factory");
  assert.equal(mission.nearTarget(at(100, 100)), null);
  assert.equal(mission.distanceToTarget(at(0, 11)), 0);
  assert.equal(createInitialNeonGridHudSnapshot().near, null);
});

test("connections must happen in order and completion pays only once", () => {
  const mission = new NeonGridMission(origin);
  const early = mission.interact(
    at(NEON_GRID_POSITIONS.cafe.x, NEON_GRID_POSITIONS.cafe.z),
  );
  assert.equal(early?.type, "info");
  assert.equal(mission.getSnapshot().phase, "inspect");

  const started = mission.interact(at(0, 11));
  assert.equal(started?.type, "started");
  assert.equal(mission.getSnapshot().phase, "cafe");
  assert.equal(mission.getSnapshot().power, 0.34);

  const cafe = mission.interact(at(-22, -20));
  assert.equal(cafe?.type, "powered");
  assert.equal(mission.getSnapshot().phase, "market");
  assert.equal(mission.getSnapshot().power, 0.67);

  const complete = mission.interact(at(0, -30));
  assert.equal(complete?.type, "complete");
  assert.equal(complete?.reward, 250);
  assert.equal(complete?.respect, 10);
  assert.equal(mission.getSnapshot().completed, true);
  assert.equal(mission.getSnapshot().power, 1);
  assert.equal(mission.getSnapshot().target, null);

  const repeated = mission.interact(at(0, -30));
  assert.equal(repeated?.type, "info");
  assert.equal(repeated?.reward, undefined);
  assert.equal(mission.getSnapshot().reward, 250);
});

test("reset restores the initial mission and target distances use world coordinates", () => {
  const mission = new NeonGridMission(origin);
  mission.interact(at(0, 11));
  mission.reset();
  assert.equal(mission.getSnapshot().phase, "inspect");
  assert.deepEqual(mission.getTargetPosition("cafe"), at(-22, -20));
  assert.equal(mission.distanceToTarget(at(0, 11)), 0);
  assert.equal(mission.nearTarget(at(0, 17)), "factory");
  assert.equal(mission.nearTarget(at(0, 18)), null);
});
