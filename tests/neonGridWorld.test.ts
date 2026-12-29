import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { NeonGridWorld } from "../app/game/NeonGridWorld";
import type { NeonGridEvent } from "../app/game/neonGridModel";

const origin = { x: 710, z: 380 };
const at = (x: number, z: number) => ({ x: origin.x + x, z: origin.z + z });

test("the neon landmark builds, powers both shops, and disposes cleanly", () => {
  const previousDocument = (globalThis as any).document;
  const context = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 0,
    font: "",
    textAlign: "",
    textBaseline: "",
    fillRect() {},
    strokeRect() {},
    fillText() {},
    measureText(text: string) {
      return { width: text.length * 24 };
    },
  };
  (globalThis as any).document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => context,
    }),
  };

  try {
    const scene = new THREE.Scene();
    const colliders: THREE.Mesh[] = [];
    const events: NeonGridEvent[] = [];
    const world = new NeonGridWorld({
      scene,
      colliders,
      origin,
      onEvent: (event) => events.push(event),
    });

    assert.ok(scene.children.includes(world.group));
    assert.ok(world.group.children.length > 50);
    assert.equal(colliders.length, 6);
    const initialLights: THREE.PointLight[] = [];
    world.group.traverse((object) => {
      if (object instanceof THREE.PointLight) initialLights.push(object);
    });
    assert.deepEqual(
      initialLights.map((light) => light.intensity),
      [1.1, 0, 0],
    );

    world.update(at(0, 11), 0.016);
    assert.equal(world.getSnapshot().near, "factory");
    assert.equal(world.interact(at(0, 11)), true);
    assert.equal(world.interact(at(-22, -20)), true);
    world.update(at(0, -30), 0.016);
    assert.equal(world.getSnapshot().near, "market");
    assert.equal(world.interact(at(0, -30)), true);
    assert.deepEqual(
      events.map((event) => event.type),
      ["started", "powered", "complete"],
    );
    assert.equal(world.getSnapshot().completed, true);
    assert.ok(initialLights.every((light) => light.intensity > 0));

    world.dispose();
    assert.equal(scene.children.includes(world.group), false);
    assert.equal(colliders.length, 0);
    assert.equal(world.interact(at(0, 11)), false);
  } finally {
    if (previousDocument === undefined) {
      delete (globalThis as any).document;
    } else {
      (globalThis as any).document = previousDocument;
    }
  }
});
