import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Plant } from "./levers";

/** Oldest things make room for new ones once a kind has this many. */
const MOST = 160;
const GROW = 0.9;

const paint = (g: THREE.BufferGeometry, hex: number) => {
  const flat = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(hex);
  const n = flat.attributes.position.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
  flat.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  flat.deleteAttribute("uv");
  return flat;
};
const at = (g: THREE.BufferGeometry, x: number, y: number, z = 0) =>
  g.translate(x, y, z);

function heart() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(-1.6, 1.1, -1.3, 2.4, -0.55, 2.3);
  s.bezierCurveTo(-0.2, 2.25, 0, 2, 0, 1.75);
  s.bezierCurveTo(0, 2, 0.2, 2.25, 0.55, 2.3);
  s.bezierCurveTo(1.3, 2.4, 1.6, 1.1, 0, 0);
  return new THREE.ExtrudeGeometry(s, {
    depth: 0.4,
    bevelSize: 0.15,
    bevelThickness: 0.15,
    bevelSegments: 2,
    curveSegments: 8,
  });
}

const SHAPES: Record<Plant, () => THREE.BufferGeometry[]> = {
  tree: () => [
    paint(at(new THREE.CylinderGeometry(0.25, 0.4, 2, 7), 0, 1), 0x6b4a32),
    paint(at(new THREE.ConeGeometry(1.9, 3, 8), 0, 3.2), 0x2f7d4f),
    paint(at(new THREE.ConeGeometry(1.45, 2.6, 8), 0, 4.9), 0x3c9460),
    paint(at(new THREE.ConeGeometry(0.95, 2, 8), 0, 6.4), 0x55ac74),
  ],
  flower: () => [
    paint(
      at(new THREE.CylinderGeometry(0.06, 0.08, 1.5, 5), 0, 0.75),
      0x3c9460,
    ),
    ...[0, 1, 2, 3, 4].map((i) => {
      const a = (i / 5) * Math.PI * 2;
      const petal = new THREE.SphereGeometry(0.34, 7, 6);
      return paint(
        at(petal, Math.cos(a) * 0.36, 1.6, Math.sin(a) * 0.36),
        0xffffff,
      );
    }),
    paint(at(new THREE.SphereGeometry(0.24, 7, 6), 0, 1.72), 0xffc83d),
  ],
  heart: () => [paint(at(heart(), 0, 1.2, -0.2), 0xff4668)],
  lantern: () => [
    paint(at(new THREE.SphereGeometry(0.8, 12, 9), 0, 4.4), 0xffb347),
    paint(
      at(new THREE.CylinderGeometry(0.35, 0.35, 0.2, 10), 0, 5.2),
      0x8c2f1b,
    ),
    paint(
      at(new THREE.CylinderGeometry(0.35, 0.35, 0.2, 10), 0, 3.6),
      0x8c2f1b,
    ),
  ],
  balloon: () => [
    paint(at(new THREE.SphereGeometry(1, 14, 11), 0, 4.6), 0xffffff),
    paint(at(new THREE.ConeGeometry(0.16, 0.3, 6), 0, 3.5), 0xffffff),
    paint(at(new THREE.CylinderGeometry(0.02, 0.02, 3.2, 4), 0, 1.8), 0xdddddd),
  ],
  crystal: () => [
    paint(
      at(new THREE.OctahedronGeometry(1).scale(0.6, 1.9, 0.6), 0, 1.6),
      0x8fe3ff,
    ),
    paint(
      at(new THREE.OctahedronGeometry(1).scale(0.35, 1.1, 0.35), 0.7, 0.9, 0.2),
      0xc6b4ff,
    ),
  ],
};
/** Petals and balloons are white underneath, so each one takes a colour. */
const TINTS = [0xff6b8a, 0xffb84d, 0x6bc5ff, 0xb08cff, 0x7ddf9a, 0xff8f5a];
/** Light of their own, so a midnight wish is still worth seeing. */
const GLOWS: Partial<Record<Plant, number>> = {
  heart: 0xff2f55,
  crystal: 0x4d8dff,
  flower: 0x1c1c1c,
  balloon: 0x2a2a2a,
};
const FLOATS = new Set<Plant>(["heart", "lantern", "balloon"]);

interface Bed {
  mesh: THREE.InstancedMesh;
  items: { x: number; z: number; turn: number; size: number; born: number }[];
  next: number;
}

/** Everything the city has grown. A kind costs nothing until its first one. */
export class Garden {
  private beds = new Map<Plant, Bed>();
  private pose = new THREE.Object3D();

  constructor(private scene: THREE.Scene) {}

  private bed(kind: Plant): Bed {
    let bed = this.beds.get(kind);
    if (!bed) {
      const glow = GLOWS[kind];
      const material =
        kind === "lantern"
          ? new THREE.MeshBasicMaterial({ vertexColors: true })
          : new THREE.MeshLambertMaterial({
              vertexColors: true,
              emissive: glow ?? 0,
              emissiveIntensity: 0.45,
            });
      const mesh = new THREE.InstancedMesh(
        mergeGeometries(SHAPES[kind]()),
        material,
        MOST,
      );
      mesh.count = 0;
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      bed = { mesh, items: [], next: 0 };
      this.beds.set(kind, bed);
    }
    return bed;
  }

  /** Grows things in a loose ring around a spot, wherever `free` allows. */
  grow(
    kind: Plant,
    count: number,
    around: THREE.Vector3,
    now: number,
    free: (x: number, z: number) => boolean,
  ) {
    const bed = this.bed(kind);
    const colour = new THREE.Color();
    for (let i = 0; i < count; i++) {
      let x = 0;
      let z = 0;
      for (let tries = 0; tries < 8; tries++) {
        const a = Math.random() * Math.PI * 2;
        const r = 7 + Math.sqrt(Math.random()) * 38;
        x = around.x + Math.cos(a) * r;
        z = around.z + Math.sin(a) * r;
        if (free(x, z)) break;
      }
      const slot = bed.next;
      bed.next = (slot + 1) % MOST;
      bed.items[slot] = {
        x,
        z,
        turn: Math.random() * Math.PI * 2,
        size: 0.75 + Math.random() * 0.6,
        // Nearest first, so it spreads out from you.
        born: now + Math.hypot(x - around.x, z - around.z) * 0.03,
      };
      const varied = kind === "flower" || kind === "balloon";
      bed.mesh.setColorAt(
        slot,
        colour.setHex(
          varied ? TINTS[Math.floor(Math.random() * TINTS.length)] : 0xffffff,
        ),
      );
    }
    bed.mesh.count = bed.items.length;
    if (bed.mesh.instanceColor) bed.mesh.instanceColor.needsUpdate = true;
  }

  update(now: number) {
    for (const [kind, bed] of this.beds) {
      const floats = FLOATS.has(kind);
      const youngest = bed.items.reduce((m, i) => Math.max(m, i.born), 0);
      if (!floats && now > youngest + GROW + 0.2) continue;
      bed.items.forEach((item, i) => {
        const t = THREE.MathUtils.clamp((now - item.born) / GROW, 0, 1);
        // A little too big, then just right.
        const s = t && 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
        this.pose.position.set(
          item.x,
          floats ? Math.sin(now * 1.3 + item.turn) * 0.35 + 0.35 : 0,
          item.z,
        );
        this.pose.rotation.y = item.turn + (kind === "heart" ? now * 0.9 : 0);
        this.pose.scale.setScalar(Math.max(0.0001, s * item.size));
        this.pose.updateMatrix();
        bed.mesh.setMatrixAt(i, this.pose.matrix);
      });
      bed.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** "Put it back" pulls everything out again. */
  clear() {
    for (const bed of this.beds.values()) {
      this.scene.remove(bed.mesh);
      bed.mesh.geometry.dispose();
      (bed.mesh.material as THREE.Material).dispose();
      bed.mesh.dispose();
    }
    this.beds.clear();
  }
}
