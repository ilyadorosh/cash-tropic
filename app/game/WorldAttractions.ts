import * as THREE from "three";

export interface GolfBallState {
  position: THREE.Vector2;
  velocity: THREE.Vector2;
}

export interface Energiewald {
  group: THREE.Group;
  ball: THREE.Mesh;
  kickerPrompt: (player: THREE.Vector3) => boolean;
  kick: (direction: THREE.Vector3) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

export const ENERGIEWALD_CENTER = { x: -500, z: 180 };
const COURSE_HALF_WIDTH = 92;
const COURSE_HALF_DEPTH = 62;
const TEE = new THREE.Vector3(0, 0.74, 34);

function material(color: number, roughness = 0.75, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function textSprite(text: string, color = "#f5f5f7", scale = 18) {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 768, 0);
  grad.addColorStop(0, "rgba(4,12,20,0.92)");
  grad.addColorStop(1, "rgba(10,36,24,0.72)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 768, 128);
  ctx.strokeStyle = "rgba(255,255,255,0.2)";
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 760, 120);
  ctx.fillStyle = color;
  ctx.font =
    "700 48px -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 384, 66);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
    }),
  );
  sprite.scale.set(scale, scale * (128 / 768), 1);
  return sprite;
}

function createTree(seed: number) {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.55, 3.5, 7),
    material(0x5d3a24),
  );
  trunk.position.y = 1.75;
  const crown = new THREE.Mesh(
    new THREE.IcosahedronGeometry(2.4, 1),
    material(0x247a3e, 0.95),
  );
  crown.position.y = 4.6;
  crown.scale.set(1, 0.85 + seed * 0.2, 1);
  tree.add(trunk, crown);
  return tree;
}

function createTurbine() {
  const turbine = new THREE.Group();
  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 1.2, 18, 14),
    material(0xe7edf0, 0.36, 0.24),
  );
  tower.position.y = 9;
  const hub = new THREE.Mesh(
    new THREE.SphereGeometry(1.05, 14, 10),
    material(0xd7f2ff, 0.32, 0.35),
  );
  hub.position.set(0, 18, 0);
  const rotor = new THREE.Group();
  rotor.position.copy(hub.position);
  for (let i = 0; i < 3; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI * 2) / 3;
    const blade = new THREE.Mesh(
      new THREE.ConeGeometry(0.95, 8.5, 5),
      material(0xf5fbff, 0.42, 0.18),
    );
    blade.position.y = 4.6;
    blade.rotation.z = Math.PI;
    arm.add(blade);
    rotor.add(arm);
  }
  turbine.add(tower, hub, rotor);
  turbine.userData.rotor = rotor;
  return turbine;
}

function createTrain() {
  const train = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const car = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 4.2, 13),
      material(i === 0 ? 0x1bb66b : 0xf1f5f2, 0.4, 0.12),
    );
    body.position.y = 2.8;
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.5, 12.4),
      material(0x172e31, 0.45, 0.18),
    );
    roof.position.y = 5.1;
    const windows = new THREE.Mesh(
      new THREE.BoxGeometry(5.25, 1.3, 11.5),
      material(0x8ed9ff, 0.18, 0.38),
    );
    windows.position.y = 3.5;
    car.add(body, roof, windows);
    car.position.z = i * -14;
    train.add(car);
  }
  return train;
}

/** Pure golf integration shared by the renderer and tests. */
export function stepGolfBall(
  state: GolfBallState,
  dt: number,
  halfWidth = COURSE_HALF_WIDTH,
  halfDepth = COURSE_HALF_DEPTH,
) {
  const clampedDt = Math.min(dt, 0.05);
  state.position.addScaledVector(state.velocity, clampedDt);
  state.velocity.multiplyScalar(Math.pow(0.92, clampedDt * 60));
  if (Math.abs(state.velocity.x) < 0.02) state.velocity.x = 0;
  if (Math.abs(state.velocity.y) < 0.02) state.velocity.y = 0;
  if (Math.abs(state.position.x) > halfWidth) {
    state.position.x = THREE.MathUtils.clamp(
      state.position.x,
      -halfWidth,
      halfWidth,
    );
    state.velocity.x *= -0.72;
  }
  if (Math.abs(state.position.y) > halfDepth) {
    state.position.y = THREE.MathUtils.clamp(
      state.position.y,
      -halfDepth,
      halfDepth,
    );
    state.velocity.y *= -0.72;
  }
}

export function createEnergiewald(scene: THREE.Scene): Energiewald {
  const group = new THREE.Group();
  group.position.set(ENERGIEWALD_CENTER.x, 0, ENERGIEWALD_CENTER.z);
  scene.add(group);

  const fairway = new THREE.Mesh(
    new THREE.PlaneGeometry(COURSE_HALF_WIDTH * 2, COURSE_HALF_DEPTH * 2),
    material(0x197a42, 0.95),
  );
  fairway.rotation.x = -Math.PI / 2;
  fairway.position.y = 0.08;
  fairway.receiveShadow = true;
  group.add(fairway);

  const green = new THREE.Mesh(
    new THREE.CircleGeometry(26, 48),
    material(0x34b45d, 0.9),
  );
  green.rotation.x = -Math.PI / 2;
  green.position.set(45, 0.1, -8);
  green.receiveShadow = true;
  group.add(green);

  const rough = new THREE.Mesh(
    new THREE.RingGeometry(92, 105, 64),
    new THREE.MeshBasicMaterial({
      color: 0x14572f,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
    }),
  );
  rough.rotation.x = -Math.PI / 2;
  rough.scale.y = 0.7;
  rough.position.y = 0.04;
  group.add(rough);

  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.1, 0.28, 24),
    material(0x0b1a13, 0.8),
  );
  cup.position.set(45, 0.18, -8);
  group.add(cup);
  const flagPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 7, 8),
    material(0xeaf2f5, 0.35, 0.3),
  );
  flagPole.position.set(45, 3.6, -8);
  group.add(flagPole);
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 2.2),
    material(0xffd60a, 0.75),
  );
  flag.position.set(47, 6.1, -8);
  group.add(flag);

  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.7, 20, 14),
    material(0xffffff, 0.35, 0.05),
  );
  ball.position.copy(TEE);
  ball.castShadow = true;
  group.add(ball);

  const turbines: THREE.Group[] = [];
  for (const [x, z, s] of [
    [18, -92, 0.78],
    [60, -88, 1],
    [82, -58, 0.72],
  ] as const) {
    const turbine = createTurbine();
    turbine.position.set(x, 0, z);
    turbine.scale.setScalar(s);
    group.add(turbine);
    turbines.push(turbine);
  }

  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2;
    const jitter = Math.sin(i * 8.13) * 6;
    const tree = createTree((i % 5) / 5);
    tree.position.set(
      Math.cos(a) * (103 + jitter),
      0,
      Math.sin(a) * (73 + jitter),
    );
    tree.rotation.y = a * 2.7;
    group.add(tree);
  }

  const siemens = textSprite("SIEMENS ENERGY  •  ENERGIEWALD", "#bff7dd", 74);
  siemens.position.set(52, 21, -66);
  group.add(siemens);
  const courseLabel = textSprite(
    "ENERGIEWALD GOLF  ⛳  E to strike",
    "#ffd60a",
    42,
  );
  courseLabel.position.set(0, 10, 42);
  group.add(courseLabel);

  const rail = new THREE.Group();
  const railMat = material(0xbec7c9, 0.35, 0.65);
  const tieMat = material(0x34342f, 0.85);
  const loopRadiusX = 118;
  const loopRadiusZ = 92;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const tie = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.25, 6.4), tieMat);
    tie.position.set(
      Math.cos(a) * loopRadiusX,
      0.18,
      Math.sin(a) * loopRadiusZ,
    );
    tie.rotation.y = -a;
    rail.add(tie);
  }
  for (const radiusOffset of [-2.1, 2.1]) {
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      points.push(
        new THREE.Vector3(
          Math.cos(a) * (loopRadiusX + radiusOffset),
          0.4,
          Math.sin(a) * (loopRadiusZ + radiusOffset * 0.78),
        ),
      );
    }
    const curve = new THREE.CatmullRomCurve3(points, true);
    rail.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(curve, 128, 0.16, 6, true),
        railMat,
      ),
    );
  }
  group.add(rail);
  const train = createTrain();
  group.add(train);

  let lastHole = -10;
  const ballState: GolfBallState = {
    position: new THREE.Vector2(ball.position.x, ball.position.z),
    velocity: new THREE.Vector2(),
  };

  return {
    group,
    ball,
    kickerPrompt: (player) =>
      Math.hypot(
        player.x - (group.position.x + ball.position.x),
        player.z - (group.position.z + ball.position.z),
      ) < 6,
    kick: (direction) => {
      const flat = new THREE.Vector2(direction.x, direction.z);
      if (flat.lengthSq() < 1e-6) flat.set(0, -1);
      ballState.velocity.copy(flat.normalize().multiplyScalar(36));
    },
    update: (dt, elapsed) => {
      stepGolfBall(ballState, dt);
      ball.position.x = ballState.position.x;
      ball.position.z = ballState.position.y;
      if (
        Math.hypot(ball.position.x - 45, ball.position.z + 8) < 1.8 &&
        ballState.velocity.length() < 7 &&
        elapsed - lastHole > 3
      ) {
        lastHole = elapsed;
        ballState.position.set(TEE.x, TEE.z);
        ballState.velocity.set(0, 0);
      }
      turbines.forEach((turbine, i) => {
        (turbine.userData.rotor as THREE.Group).rotation.z =
          elapsed * (0.8 + i * 0.13);
      });
      const railAngle = elapsed * 0.055;
      train.position.set(
        Math.cos(railAngle) * loopRadiusX,
        1,
        Math.sin(railAngle) * loopRadiusZ,
      );
      train.rotation.y = -railAngle;
    },
    dispose: () => {
      scene.remove(group);
      group.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material)
          ? obj.material
          : [obj.material];
        mats.forEach((m) => m.dispose());
      });
    },
  };
}
