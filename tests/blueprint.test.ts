import assert from "node:assert/strict";
import test from "node:test";
import {
  BlueprintStore,
  captureBlueprint,
  placeBlueprint,
  type BlockSpec,
} from "../app/game/WorldSeed";

const block = (id: string, x: number, y = 2, z = 0, w = 0): BlockSpec => ({
  id,
  x,
  y,
  z,
  w,
  size: 4,
  color: 0x00ffaa,
  tier: 1,
});

test("captureBlueprint keeps one connected structure and stores local offsets", () => {
  const blocks = [block("a", 0), block("b", 4), block("c", 80)];
  const blueprint = captureBlueprint(
    blocks,
    { x: 0, y: 2, z: 8, w: 0 },
    Math.PI,
    32,
  );
  assert.ok(blueprint);
  assert.equal(blueprint.blocks.length, 2);
  assert.deepEqual(
    blueprint.blocks.map(({ x, y, z, w }) => [x, y, z, w]),
    [
      [0, 0, 0, 0],
      [4, 0, 0, 0],
    ],
  );
});

test("placeBlueprint rotates a clone to the player's heading", () => {
  const blueprint = {
    v: 1 as const,
    heading: 0,
    createdAt: 1,
    blocks: [
      { x: 0, y: 0, z: 0, w: 0, size: 4, color: 1, tier: 0 },
      { x: 4, y: 4, z: 0, w: 0, size: 4, color: 2, tier: 1 },
    ],
  };
  const placed = placeBlueprint(
    blueprint,
    { x: 10, y: 2, z: 20, w: 0 },
    Math.PI / 2,
    32,
  );
  assert.deepEqual(
    placed.map(({ x, y, z }) => [
      Math.round(x),
      Math.round(y),
      Math.round(z),
    ]),
    [
      [10, 2, 20],
      [10, 6, 16],
    ],
  );
});

test("placeBlueprint mirrors lateral coordinates across the W seam", () => {
  const blueprint = {
    v: 1 as const,
    heading: 0,
    createdAt: 1,
    blocks: [
      { x: 4, y: 0, z: 0, w: 8, size: 4, color: 1, tier: 0 },
    ],
  };
  const [placed] = placeBlueprint(
    blueprint,
    { x: 10, y: 2, z: 20, w: 12 },
    0,
    32,
  );
  assert.equal(placed.x, 6);
  assert.equal(placed.w, -12);
});

test("BlueprintStore validates persisted blueprints", () => {
  const serialized = JSON.stringify({
    v: 1,
    heading: 0,
    createdAt: 1,
    blocks: [
      { x: 0, y: 0, z: 0, w: 0, size: 4, color: 1, tier: 0 },
    ],
  });
  assert.equal(BlueprintStore.deserialize(serialized)?.blocks.length, 1);
  assert.equal(BlueprintStore.deserialize('{"v":2,"blocks":[]}'), null);
  assert.equal(BlueprintStore.deserialize("not json"), null);
});
