import * as THREE from "three";

/** Corners of a cube with four directions instead of three. */
export const CORNERS = Array.from({ length: 16 }, (_, i) =>
  [1, 2, 4, 8].map((bit) => (i & bit ? 1 : -1)),
);
const pairs = (bits: number[]) =>
  CORNERS.flatMap((_, i) =>
    bits.filter((bit) => !(i & bit)).map((bit) => [i, i | bit]),
  );
export const EDGES = pairs([1, 2, 4, 8]);
/** Every flat square, as its four corners in order. */
export const FACES = [1, 2, 4, 8].flatMap((a) =>
  [1, 2, 4, 8]
    .filter((b) => b > a)
    .flatMap((b) =>
      CORNERS.map((_, i) => i)
        .filter((i) => !(i & a) && !(i & b))
        .map((i) => [i, i | a, i | a | b, i | b]),
    ),
);

/** Turns in two planes that share no line, then looks at it from outside. */
export function shadow(p: number[], xw: number, yz: number, zw: number) {
  let [x, y, z, w] = p;
  const turn = (a: number, b: number, t: number) => [
    a * Math.cos(t) - b * Math.sin(t),
    a * Math.sin(t) + b * Math.cos(t),
  ];
  [x, w] = turn(x, w, xw);
  [y, z] = turn(y, z, yz);
  [z, w] = turn(z, w, zw);
  // Whatever is further along the fourth direction looks smaller.
  const s = 2.1 / (3.1 - w);
  return { x: x * s, y: y * s, z: z * s, w };
}

/** A tesseract of light. Near in the fourth direction is warm, far is cold. */
export function createTesseract(size: number) {
  const group = new THREE.Group();
  const warm = new THREE.Color(0xffb14a);
  const cold = new THREE.Color(0x3a7bff);
  const color = new THREE.Color();
  const bars = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(1, 1, 1, 8),
    new THREE.MeshBasicMaterial({ fog: false }),
    EDGES.length,
  );
  const balls = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 14, 10),
    new THREE.MeshBasicMaterial({ fog: false }),
    CORNERS.length,
  );
  const sheet = new THREE.BufferGeometry();
  const at = new THREE.BufferAttribute(new Float32Array(FACES.length * 12), 3);
  const hue = new THREE.BufferAttribute(new Float32Array(FACES.length * 12), 3);
  sheet.setAttribute("position", at);
  sheet.setAttribute("color", hue);
  sheet.setIndex(
    FACES.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((k) => i * 4 + k)),
  );
  const skin = new THREE.Mesh(
    sheet,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      fog: false,
      transparent: true,
      opacity: 0.07,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  for (const m of [bars, balls, skin]) m.frustumCulled = false;
  group.add(skin, bars, balls);

  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Object3D();
  const shade = (w: number) => color.copy(cold).lerp(warm, (w + 1.8) / 3.6);

  return {
    group,
    turn(xw: number, yz: number, zw: number) {
      const q = CORNERS.map((c) => {
        const { x, y, z, w } = shadow(c, xw, yz, zw);
        return { v: new THREE.Vector3(x, y, z).multiplyScalar(size), w };
      });
      const thick = (w: number) => (size * 0.09) / (3.1 - w);
      q.forEach(({ v, w }, i) => {
        one.position.copy(v);
        one.quaternion.identity();
        one.scale.setScalar(thick(w) * 1.9);
        one.updateMatrix();
        balls.setMatrixAt(i, one.matrix);
        balls.setColorAt(i, shade(w));
      });
      EDGES.forEach(([a, b], i) => {
        const w = (q[a].w + q[b].w) / 2;
        const along = q[b].v.clone().sub(q[a].v);
        const long = along.length();
        one.position.copy(q[a].v).addScaledVector(along, 0.5);
        one.quaternion.setFromUnitVectors(up, along.divideScalar(long || 1));
        one.scale.set(thick(w), long, thick(w));
        one.updateMatrix();
        bars.setMatrixAt(i, one.matrix);
        bars.setColorAt(i, shade(w));
      });
      FACES.flat().forEach((c, i) => {
        at.setXYZ(i, q[c].v.x, q[c].v.y, q[c].v.z);
        shade(q[c].w);
        hue.setXYZ(i, color.r, color.g, color.b);
      });
      at.needsUpdate = hue.needsUpdate = true;
      for (const m of [bars, balls]) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    },
  };
}
