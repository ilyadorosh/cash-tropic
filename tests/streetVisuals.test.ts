import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { TrafficSystem } from "../app/game/TrafficSystem";

test("street details use instancing without adding dynamic lights", () => {
  const traffic = new TrafficSystem(new THREE.Scene());
  const group = traffic.drawStreets();
  const instanced: THREE.InstancedMesh[] = [];
  let pointLights = 0;

  group.traverse((object) => {
    if (object instanceof THREE.InstancedMesh) instanced.push(object);
    if (object instanceof THREE.PointLight) pointLights += 1;
  });

  assert.equal(instanced.length, 5);
  assert.ok(instanced.every((mesh) => mesh.count > 0));
  assert.ok(instanced.reduce((total, mesh) => total + mesh.count, 0) > 200);
  assert.equal(pointLights, 0);

  for (const mesh of instanced) {
    for (let index = 0; index < mesh.count; index += 1) {
      const matrix = new THREE.Matrix4();
      mesh.getMatrixAt(index, matrix);
      assert.ok(matrix.elements.every((value) => Number.isFinite(value)));
    }
  }
});
