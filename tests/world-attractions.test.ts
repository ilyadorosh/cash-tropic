import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  ENERGIEWALD_CENTER,
  stepGolfBall,
  type GolfBallState,
} from "../app/game/WorldAttractions";

test("golf shot moves the ball and rolling friction slows it down", () => {
  const state: GolfBallState = {
    position: new THREE.Vector2(),
    velocity: new THREE.Vector2(20, 0),
  };
  stepGolfBall(state, 0.05);
  assert.ok(state.position.x > 0);
  assert.ok(state.velocity.x < 20 && state.velocity.x > 0);
});

test("golf ball bounces off the course boundary", () => {
  const state: GolfBallState = {
    position: new THREE.Vector2(91.9, 0),
    velocity: new THREE.Vector2(10, 0),
  };
  stepGolfBall(state, 0.05, 92, 62);
  assert.equal(state.position.x, 92);
  assert.ok(state.velocity.x < 0);
});

test("Energiewald is outside the Plärrer plaza and inside compressed bounds", () => {
  const distanceFromPlaerrer = Math.hypot(
    ENERGIEWALD_CENTER.x - 204,
    ENERGIEWALD_CENTER.z - 92,
  );
  assert.ok(distanceFromPlaerrer > 400);
  assert.ok(ENERGIEWALD_CENTER.x > -768 && ENERGIEWALD_CENTER.x < 1024);
  assert.ok(ENERGIEWALD_CENTER.z > -1344 && ENERGIEWALD_CENTER.z < 256);
});
