import * as THREE from "three";
import { PLAYER_SPAWN } from "./NuernbergMap";
import {
  NeonGridMission,
  NEON_GRID_POSITIONS,
  NEON_GRID_TARGET_LABELS,
  type NeonGridEvent,
  type NeonGridHudSnapshot,
  type NeonGridPoint,
  type NeonGridTarget,
} from "./neonGridModel";

export const NEON_GRID_ORIGIN: NeonGridPoint = {
  x: PLAYER_SPAWN.position.x + 25,
  z: PLAYER_SPAWN.position.z - 35,
};

interface NeonGridWorldOptions {
  scene: THREE.Scene;
  colliders: THREE.Mesh[];
  origin?: NeonGridPoint;
  onChange?: (snapshot: NeonGridHudSnapshot) => void;
  onEvent?: (event: NeonGridEvent) => void;
}

interface CableRuntime {
  curve: THREE.CatmullRomCurve3;
  material: THREE.MeshBasicMaterial;
  color: number;
  threshold: number;
  pulses: Array<{ mesh: THREE.Mesh; offset: number }>;
}

const TARGET_COLORS: Record<NeonGridTarget, number> = {
  factory: 0x00e5ff,
  cafe: 0x00e5ff,
  market: 0xffb34d,
};

function standard(
  color: number,
  emissive: number = 0x000000,
  emissiveIntensity: number = 0,
) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity,
    metalness: 0.35,
    roughness: 0.52,
  });
}

function basic(color: number, opacity: number = 1) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: opacity < 1,
    opacity,
    toneMapped: false,
  });
}

function addBox(
  parent: THREE.Object3D,
  size: [number, number, number],
  position: [number, number, number],
  material: THREE.Material,
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addCylinder(
  parent: THREE.Object3D,
  radiusTop: number,
  radiusBottom: number,
  height: number,
  segments: number,
  position: [number, number, number],
  material: THREE.Material,
) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments),
    material,
  );
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addGroundPlane(
  parent: THREE.Object3D,
  width: number,
  depth: number,
  position: [number, number, number],
  material: THREE.Material,
) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(...position);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function makeTextPlane(
  text: string,
  width: number,
  height: number,
  color: string,
  background: string,
) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = color;
    context.lineWidth = 10;
    context.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);
    let fontSize = 96;
    context.font = `800 ${fontSize}px system-ui, sans-serif`;
    while (context.measureText(text).width > 930 && fontSize > 28) {
      fontSize -= 4;
      context.font = `800 ${fontSize}px system-ui, sans-serif`;
    }
    context.fillStyle = color;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text, canvas.width / 2, canvas.height / 2);
  }
  const material = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(canvas),
    transparent: true,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  return { mesh, material };
}

function makeSprite(text: string, color: string, scale: number = 1) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "rgba(3, 10, 20, 0.82)";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.font = "700 44px ui-monospace, monospace";
    context.fillStyle = color;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text, canvas.width / 2, canvas.height / 2);
  }
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  sprite.scale.set(8 * scale, scale, 1);
  return sprite;
}

export class NeonGridWorld {
  readonly group = new THREE.Group();
  readonly mission: NeonGridMission;

  private readonly scene: THREE.Scene;
  private readonly colliders: THREE.Mesh[];
  private readonly origin: NeonGridPoint;
  private readonly onChange?: (snapshot: NeonGridHudSnapshot) => void;
  private readonly onEvent?: (event: NeonGridEvent) => void;
  private readonly colliderMeshes: THREE.Mesh[] = [];
  private readonly factoryWindows: THREE.MeshStandardMaterial[] = [];
  private readonly shopWindows: THREE.MeshStandardMaterial[] = [];
  private readonly shopSigns: THREE.MeshBasicMaterial[] = [];
  private readonly shopLights: THREE.PointLight[] = [];
  private readonly targetRingMaterials: Partial<
    Record<NeonGridTarget, THREE.MeshBasicMaterial>
  > = {};
  private readonly targetRingMeshes: Partial<
    Record<NeonGridTarget, THREE.Mesh>
  > = {};
  private readonly cables: CableRuntime[] = [];
  private consoleRing!: THREE.Mesh;
  private consoleStatus!: THREE.MeshBasicMaterial;
  private technician: THREE.Group | null = null;
  private near: NeonGridTarget | null = null;
  private distance: number | null = null;
  private elapsed = 0;
  private lastHudEmit = Number.NEGATIVE_INFINITY;
  private disposed = false;

  constructor(options: NeonGridWorldOptions) {
    this.scene = options.scene;
    this.colliders = options.colliders;
    this.origin = { ...(options.origin ?? NEON_GRID_ORIGIN) };
    this.onChange = options.onChange;
    this.onEvent = options.onEvent;
    this.mission = new NeonGridMission(this.origin);
    this.group.name = "neon-grid-mission";
    this.group.position.set(this.origin.x, 0, this.origin.z);
    this.build();
    this.scene.add(this.group);
    this.applyPower();
    this.emit();
  }

  getSnapshot(): NeonGridHudSnapshot {
    return {
      ...this.mission.getSnapshot(),
      near: this.near,
      distance: this.distance,
    };
  }

  update(position: NeonGridPoint, delta: number) {
    if (this.disposed) return;
    const step = Math.min(Math.max(delta, 0), 0.1);
    this.elapsed += step;
    this.near = this.mission.nearTarget(position);
    this.distance = this.mission.distanceToTarget(position);

    if (this.elapsed - this.lastHudEmit >= 0.25) {
      this.lastHudEmit = this.elapsed;
      this.emit();
    }

    this.consoleRing.rotation.z += step * 1.4;
    const consolePulse = 1 + Math.sin(this.elapsed * 3.2) * 0.06;
    this.consoleRing.scale.setScalar(consolePulse);
    if (this.technician) {
      this.technician.position.y = Math.sin(this.elapsed * 2.1) * 0.06;
    }

    const target = this.mission.getSnapshot().target;
    for (const id of Object.keys(this.targetRingMeshes) as NeonGridTarget[]) {
      const ring = this.targetRingMeshes[id];
      if (!ring) continue;
      const pulse = id === target ? 1 + Math.sin(this.elapsed * 4) * 0.08 : 1;
      ring.scale.setScalar(pulse);
    }

    const power = this.mission.getSnapshot().power;
    for (const cable of this.cables) {
      const active = power >= cable.threshold;
      for (const pulse of cable.pulses) {
        pulse.mesh.visible = active;
        if (!active) continue;
        const t = (this.elapsed * 0.22 + pulse.offset) % 1;
        pulse.mesh.position.copy(cable.curve.getPoint(t));
      }
    }
  }

  interact(position: NeonGridPoint): boolean {
    if (this.disposed) return false;
    const event = this.mission.interact(position);
    if (!event) return false;
    this.applyPower();
    this.emit();
    this.onEvent?.(event);
    return true;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.scene.remove(this.group);

    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    this.group.traverse((object) => {
      const renderable = object as THREE.Mesh;
      if (renderable.geometry) geometries.add(renderable.geometry);
      const material = renderable.material as
        | THREE.Material
        | THREE.Material[]
        | undefined;
      if (!material) return;
      for (const item of Array.isArray(material) ? material : [material]) {
        materials.add(item);
        const map = (item as THREE.MeshBasicMaterial).map;
        if (map) textures.add(map);
      }
    });
    for (const collider of this.colliderMeshes) {
      geometries.add(collider.geometry);
      const index = this.colliders.indexOf(collider);
      if (index >= 0) this.colliders.splice(index, 1);
    }
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    textures.forEach((texture) => texture.dispose());
  }

  private emit() {
    if (!this.disposed) this.onChange?.(this.getSnapshot());
  }

  private addCollider(
    x: number,
    z: number,
    width: number,
    depth: number,
    height: number,
  ) {
    const collider = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
    );
    collider.position.set(this.origin.x + x, height / 2, this.origin.z + z);
    collider.visible = false;
    collider.userData = {
      width,
      depth,
      buildingId: "neon-grid-mission",
    };
    collider.updateMatrixWorld(true);
    this.colliders.push(collider);
    this.colliderMeshes.push(collider);
  }

  private build() {
    this.buildFactory();
    this.buildConsole();
    this.buildShop(
      "cafe",
      NEON_GRID_POSITIONS.cafe.x,
      NEON_GRID_POSITIONS.cafe.z,
      "CAFÉ NEON",
      "#65f4ff",
    );
    this.buildShop(
      "market",
      NEON_GRID_POSITIONS.market.x,
      NEON_GRID_POSITIONS.market.z,
      "MARKT LICHT",
      "#ffd166",
    );
    this.buildCables();
    this.buildPaths();
    this.buildTechnician();
    this.buildBeacon();
  }

  private buildPad(x: number, z: number, width: number, depth: number) {
    addGroundPlane(
      this.group,
      width,
      depth,
      [x, 0.08, z],
      standard(0x111c2d, 0x020812, 0.25),
    );
  }

  private buildFactory() {
    const body = standard(0x142235, 0x020b16, 0.35);
    const trim = standard(0x2b3d52, 0x061523, 0.5);
    const cyan = standard(0x0b5c68, 0x00d9ff, 1.4);
    const amber = standard(0x6f3d16, 0xff9d2e, 1.2);
    this.buildPad(0, 0, 28, 24);
    addBox(this.group, [18, 8, 14], [0, 4, 0], body);
    addBox(this.group, [18.8, 0.45, 14.8], [0, 8.1, 0], trim);

    for (const x of [-6, 0, 6]) {
      const roof = addBox(this.group, [5.7, 0.55, 14.5], [x, 8.65, 0], trim);
      roof.rotation.z = x === 0 ? 0.18 : -0.18;
      addBox(this.group, [4.7, 0.08, 12.8], [x, 9.02, 0], cyan);
    }
    for (const x of [-8.8, 8.8]) {
      addBox(this.group, [0.35, 8, 0.35], [x, 4, 7.1], trim);
    }
    addBox(this.group, [18.4, 0.18, 0.25], [0, 6.7, 7.18], cyan);

    for (const x of [-6, -3, 0, 3, 6]) {
      const windowMaterial = standard(0x123345, 0x001a24, 0.25);
      this.factoryWindows.push(windowMaterial);
      addBox(this.group, [2.1, 2.2, 0.1], [x, 4.5, 7.08], windowMaterial);
    }

    const sign = makeTextPlane("SIEMENS ENERGY", 15, 1.8, "#8df4ff", "#07121f");
    sign.mesh.position.set(0, 7.25, 7.35);
    this.group.add(sign.mesh);
    const subSign = makeTextPlane(
      "TRANSFORMER 04",
      10,
      1,
      "#ffd166",
      "#07121f",
    );
    subSign.mesh.position.set(0, 5.75, 7.36);
    this.group.add(subSign.mesh);

    addBox(this.group, [3.4, 4.2, 0.18], [0, 2.1, 7.16], trim);
    addBox(this.group, [2.5, 3.4, 0.2], [0, 1.7, 7.28], body);
    addBox(this.group, [0.12, 3.5, 0.12], [-1.45, 1.75, 7.42], cyan);
    addBox(this.group, [0.12, 3.5, 0.12], [1.45, 1.75, 7.42], cyan);
    this.addCollider(0, 0, 18, 14, 8);
    this.buildTransformer(-11, 1, cyan);
    this.buildTransformer(11, 1, amber);
  }

  private buildTransformer(
    x: number,
    z: number,
    accent: THREE.MeshStandardMaterial,
  ) {
    const metal = standard(0x26384a, 0x071522, 0.35);
    const ceramic = standard(0x8ca6b8, 0x102b3a, 0.35);
    addBox(this.group, [4.4, 0.5, 4.4], [x, 0.25, z], metal);
    addCylinder(this.group, 1.35, 1.35, 3.2, 16, [x, 2.1, z], metal);
    for (const y of [1.1, 2.1, 3.1]) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.5, 0.1, 8, 24),
        accent,
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, y, z);
      this.group.add(ring);
    }
    for (const offset of [-1, 0, 1]) {
      addCylinder(
        this.group,
        0.18,
        0.24,
        1.4,
        8,
        [x + offset, 4.1, z - 1.2],
        ceramic,
      );
    }
    this.addCollider(x, z, 4.4, 4.4, 4.5);
  }

  private buildConsole() {
    const metal = standard(0x26384a, 0x071522, 0.45);
    this.buildPad(0, 11, 8, 8);
    addBox(this.group, [3, 1.8, 2], [0, 0.9, 11], metal);
    const screen = makeTextPlane(
      "E // GRID CONSOLE",
      2.7,
      1.1,
      "#8df4ff",
      "#07121f",
    );
    screen.mesh.position.set(0, 2.1, 12.03);
    this.group.add(screen.mesh);
    this.consoleStatus = basic(0x00e5ff);
    addBox(this.group, [2.4, 0.12, 0.12], [0, 1.55, 12.08], this.consoleStatus);

    const ringMaterial = basic(0x00e5ff, 0.85);
    this.consoleRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.2, 0.08, 8, 32),
      ringMaterial,
    );
    this.consoleRing.rotation.x = Math.PI / 2;
    this.consoleRing.position.set(0, 0.18, 11);
    this.group.add(this.consoleRing);
    this.targetRingMaterials.factory = ringMaterial;
    this.targetRingMeshes.factory = this.consoleRing;

    const light = new THREE.PointLight(0x00e5ff, 1.1, 18);
    light.position.set(0, 3, 11);
    this.group.add(light);
    const label = makeSprite("E // GRID CONSOLE", "#8df4ff", 1.25);
    label.position.set(0, 4.2, 11);
    this.group.add(label);
    this.addCollider(0, 11, 3, 2, 1.8);
  }

  private buildShop(
    target: Exclude<NeonGridTarget, "factory">,
    x: number,
    z: number,
    title: string,
    color: string,
  ) {
    const body = standard(0x172335, 0x020812, 0.3);
    const trim = standard(0x2b3d52, 0x061523, 0.45);
    const numericColor = Number.parseInt(color.slice(1), 16);
    this.buildPad(x, z, 12, 10);
    addBox(this.group, [8, 5, 6], [x, 2.5, z], body);
    addBox(this.group, [8.6, 0.4, 6.6], [x, 5.1, z], trim);

    const windowMaterial = standard(0x102532, 0x000000, 0.05);
    this.shopWindows.push(windowMaterial);
    addBox(this.group, [5.8, 2.1, 0.12], [x, 2.7, z + 3.07], windowMaterial);
    addBox(this.group, [1.4, 3, 0.15], [x + 2.8, 1.5, z + 3.12], trim);

    const sign = makeTextPlane(title, 7.2, 1.1, color, "#07121f");
    sign.mesh.position.set(x, 4.35, z + 3.18);
    this.group.add(sign.mesh);
    this.shopSigns.push(sign.material);

    const ringMaterial = basic(numericColor, 0.28);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(4.4, 0.1, 8, 32),
      ringMaterial,
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, 0.17, z);
    this.group.add(ring);
    this.targetRingMaterials[target] = ringMaterial;
    this.targetRingMeshes[target] = ring;

    const light = new THREE.PointLight(numericColor, 0, 17);
    light.position.set(x, 3, z + 4);
    this.group.add(light);
    this.shopLights.push(light);
    const label = makeSprite(`E // ${title}`, color, 1.15);
    label.position.set(x, 6.8, z);
    this.group.add(label);
    this.addCollider(x, z, 8, 6, 5);
  }

  private buildCables() {
    this.buildCable(
      "cafe",
      [
        new THREE.Vector3(-7, 7, -5),
        new THREE.Vector3(-15, 5, -12),
        new THREE.Vector3(-22, 4.8, -20),
      ],
      0x00e5ff,
      0.34,
    );
    this.buildCable(
      "market",
      [
        new THREE.Vector3(0, 7, -7),
        new THREE.Vector3(0, 5, -18),
        new THREE.Vector3(0, 4.8, -30),
      ],
      0xffb34d,
      0.67,
    );
  }

  private buildCable(
    target: Exclude<NeonGridTarget, "factory">,
    points: THREE.Vector3[],
    color: number,
    threshold: number,
  ) {
    const curve = new THREE.CatmullRomCurve3(points);
    const material = new THREE.MeshBasicMaterial({
      color: 0x24414d,
      transparent: true,
      opacity: 0.28,
      toneMapped: false,
    });
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 32, 0.09, 6, false),
      material,
    );
    this.group.add(tube);
    const pulses = Array.from({ length: 4 }, (_, index) => {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 8, 6),
        basic(color),
      );
      mesh.visible = false;
      this.group.add(mesh);
      return { mesh, offset: index / 4 };
    });
    this.cables.push({ curve, material, color, threshold, pulses });
    const end = points[points.length - 1];
    addCylinder(
      this.group,
      0.12,
      0.16,
      4.8,
      8,
      [end.x, 2.4, end.z],
      standard(0x26384a, 0x071522, 0.35),
    );
    const label = makeSprite(
      `${NEON_GRID_TARGET_LABELS[target]} // CABLE`,
      target === "cafe" ? "#65f4ff" : "#ffd166",
      0.85,
    );
    label.position.set(end.x, 5.8, end.z);
    this.group.add(label);
  }

  private buildPaths() {
    const cyanPath = basic(0x12505d, 0.72);
    const amberPath = basic(0x5b3d1c, 0.72);
    this.addPath(0, 11, 0, 6, 2.2, cyanPath);
    this.addPath(0, 0, -22, -20, 1.4, cyanPath);
    this.addPath(0, 0, 0, -30, 1.4, amberPath);
  }

  private addPath(
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    width: number,
    material: THREE.Material,
  ) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const length = Math.hypot(dx, dz);
    const path = new THREE.Mesh(
      new THREE.PlaneGeometry(width, length),
      material,
    );
    path.rotation.x = -Math.PI / 2;
    path.rotation.z = Math.atan2(dx, dz);
    path.position.set((x1 + x2) / 2, 0.12, (z1 + z2) / 2);
    this.group.add(path);
  }

  private buildTechnician() {
    const technician = new THREE.Group();
    const cloth = standard(0x17243a, 0x020812, 0.25);
    const vest = standard(0x8a4a12, 0xff9d2e, 0.85);
    addBox(technician, [1.3, 2.2, 0.8], [0, 1.7, 0], cloth);
    addBox(technician, [1.45, 1.1, 0.9], [0, 2, 0.02], vest);
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.52, 12, 8),
      standard(0x8d5524),
    );
    head.position.y = 3.35;
    technician.add(head);
    for (const x of [-0.38, 0.38]) {
      addBox(technician, [0.35, 1.1, 0.45], [x, 0.55, 0], cloth);
    }
    const label = makeSprite("GRID KEEPER", "#ffd166", 0.9);
    label.position.y = 4.35;
    technician.add(label);
    technician.position.set(4, 0, 12);
    this.group.add(technician);
    this.technician = technician;
  }

  private buildBeacon() {
    const beaconMaterial = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 32, 12, 1, true),
      beaconMaterial,
    );
    beacon.position.set(0, 16, 0);
    this.group.add(beacon);
    const label = makeSprite("NEON GRID // TRANSFORMER 04", "#8df4ff", 1.5);
    label.position.set(0, 13, 0);
    this.group.add(label);
  }

  private applyPower() {
    const snapshot = this.mission.getSnapshot();
    const power = snapshot.power;
    const cafeOn = power >= 0.34;
    const marketOn = power >= 0.67;
    this.consoleStatus.color.setHex(power > 0 ? 0x7dffb1 : 0x00e5ff);
    for (const material of this.factoryWindows) {
      material.emissive.setHex(power > 0 ? 0x007f9f : 0x001a24);
      material.emissiveIntensity = power > 0 ? 1.1 : 0.25;
    }
    this.shopWindows.forEach((material, index) => {
      const active = index === 0 ? cafeOn : marketOn;
      const color = index === 0 ? 0x00e5ff : 0xffb34d;
      material.color.setHex(active ? color : 0x102532);
      material.emissive.setHex(active ? color : 0x000000);
      material.emissiveIntensity = active ? 1.8 : 0.05;
    });
    this.shopSigns.forEach((material, index) => {
      material.color.setHex(
        (index === 0 ? cafeOn : marketOn) ? 0xffffff : 0x4b5563,
      );
    });
    this.shopLights.forEach((light, index) => {
      light.intensity = (index === 0 ? cafeOn : marketOn) ? 1.25 : 0;
    });
    for (const id of Object.keys(
      this.targetRingMaterials,
    ) as NeonGridTarget[]) {
      const material = this.targetRingMaterials[id];
      if (!material) continue;
      const active =
        id === "factory" ? power > 0 : id === "cafe" ? cafeOn : marketOn;
      material.color.setHex(
        snapshot.target === id ? 0xffffff : TARGET_COLORS[id],
      );
      material.opacity = snapshot.target === id ? 0.95 : active ? 0.5 : 0.25;
    }
    for (const cable of this.cables) {
      const active = power >= cable.threshold;
      cable.material.color.setHex(active ? cable.color : 0x24414d);
      cable.material.opacity = active ? 0.95 : 0.28;
    }
  }
}
