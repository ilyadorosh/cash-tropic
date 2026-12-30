import * as THREE from "three";

/** Albrecht Dürer Airport, north of the city like in life. */
export const AIRPORT = { x: 130, z: -470 } as const;
/** The curb where your car waits, and where the sky gate stands. */
export const ARRIVALS = { x: 184, z: -442, turn: -Math.PI / 2 } as const;
/** The way into town, for the ground and for the map. */
export const AIRPORT_ROADS = [
  { start: { x: 192, z: -442 }, end: { x: 0, z: -442 }, width: 15 },
  { start: { x: 0, z: -442 }, end: { x: 0, z: -150 }, width: 15 },
] as const;
const GATE = { x: 118, z: -422 } as const;

export function createAirport(
  sign: (text: string, color?: string) => THREE.Object3D,
) {
  const group = new THREE.Group();
  const colliders: THREE.Mesh[] = [];
  const paint = new Map<number, THREE.MeshLambertMaterial>();
  const mat = (color: number) => {
    let m = paint.get(color);
    if (!m) paint.set(color, (m = new THREE.MeshLambertMaterial({ color })));
    return m;
  };
  const box = (
    w: number,
    h: number,
    d: number,
    color: number,
    x: number,
    y: number,
    z: number,
    solid = false,
    parent: THREE.Object3D = group,
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
    m.position.set(x, y + h / 2, z);
    parent.add(m);
    if (solid) {
      m.userData.width = w;
      m.userData.depth = d;
      m.castShadow = true;
      colliders.push(m);
    }
    return m;
  };
  const { x: X, z: Z } = AIRPORT;

  // Ground: apron, runway and the road to the A73.
  box(250, 0.06, 74, 0x6f757c, X, 0.02, Z - 36);
  box(320, 0.08, 20, 0x33373c, X, 0.05, Z - 92);
  for (let i = -7; i <= 7; i++)
    box(11, 0.05, 0.9, 0xf2f2ee, X + i * 20, 0.12, Z - 92);
  for (const { start, end, width } of AIRPORT_ROADS) {
    const across = start.z === end.z;
    const long = Math.hypot(start.x - end.x, start.z - end.z);
    const mx = (start.x + end.x) / 2;
    const mz = (start.z + end.z) / 2;
    const [w, d] = across ? [long + width, width] : [width, long];
    box(w, 0.08, d, 0x3c4046, mx, across ? 0.05 : 0.04, mz);
    for (let a = 8 - long / 2; a < long / 2; a += 16)
      box(
        across ? 6 : 0.5,
        0.04,
        across ? 0.5 : 6,
        0xf2f2ee,
        mx + (across ? a : 0),
        0.13,
        mz + (across ? 0 : a),
      );
  }
  box(96, 0.3, 7, 0xc9c5bb, X, 0, Z + 16);

  // The terminal: glass under a long light roof.
  box(92, 9, 20, 0x9fc3d4, X, 0, Z, true);
  box(98, 1, 28, 0xf4f1ea, X, 9, Z + 3);
  for (let i = 0; i <= 8; i++)
    box(0.7, 9, 0.7, 0xf4f1ea, X - 44 + i * 11, 0, Z + 13);
  box(92, 0.5, 20.4, 0xf4f1ea, X, 4.4, Z);
  // The tower.
  box(6, 26, 6, 0xe8e4da, X - 62, 0, Z - 6, true);
  box(10, 4, 10, 0x35505f, X - 62, 26, Z - 6);
  box(11, 0.8, 11, 0xf4f1ea, X - 62, 30, Z - 6);

  // The plane you came with.
  const plane = new THREE.Group();
  plane.position.set(X + 6, 0, Z - 44);
  const hull = new THREE.Mesh(
    new THREE.CapsuleGeometry(3, 34, 6, 16),
    mat(0xf7f5f0),
  );
  hull.rotation.z = Math.PI / 2;
  hull.position.y = 5.2;
  plane.add(hull);
  box(8, 0.5, 38, 0xdcd9d1, 0, 4.2, 0, false, plane);
  box(5, 0.4, 13, 0xdcd9d1, 17, 6.6, 0, false, plane);
  box(5, 8, 0.6, 0xd6503c, 17.5, 6.5, 0, false, plane);
  for (const s of [-1, 1]) {
    const jet = new THREE.Mesh(
      new THREE.CylinderGeometry(1.3, 1.1, 5, 14),
      mat(0xd6503c),
    );
    jet.rotation.z = Math.PI / 2;
    jet.position.set(-1, 3, s * 9);
    plane.add(jet);
  }
  for (let i = 0; i < 11; i++)
    box(1, 0.8, 6.1, 0x35505f, -14 + i * 2.6, 5.4, 0, false, plane);
  for (const [x, z] of [
    [-13, 0],
    [3, 3],
    [3, -3],
  ])
    box(1.4, 2.6, 0.8, 0x33373c, x, 0, z, false, plane);
  group.add(plane);
  const hold = box(40, 6, 7, 0xf7f5f0, X + 6, 0, Z - 44, true);
  hold.visible = false;

  const name = sign("Albrecht Dürer Airport Nürnberg", "#ffffff");
  name.position.set(X, 13.5, Z + 14);
  name.scale.multiplyScalar(1.7);
  group.add(name);

  // The other gate goes further up than any plane.
  const gate = new THREE.Group();
  gate.position.set(GATE.x, 0, GATE.z);
  const rings = [0xffd98a, 0x8fe8b4, 0x7fd4ff].map((color, i) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(4.6 - i * 0.9, 0.18, 8, 44),
      new THREE.MeshBasicMaterial({ color }),
    );
    ring.position.y = 5;
    gate.add(ring);
    return ring;
  });
  const hole = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0x04161b }),
  );
  hole.position.y = 5;
  gate.add(hole);
  const up = sign("HEAVEN", "#fff3c4");
  up.position.y = 11.4;
  gate.add(up);
  group.add(gate);

  return {
    group,
    colliders,
    gate: gate.position,
    update(dt: number) {
      rings.forEach((ring, i) => {
        ring.rotation.y += dt * (0.5 + i * 0.4);
        ring.rotation.x += dt * 0.2 * (i - 1);
      });
    },
  };
}
