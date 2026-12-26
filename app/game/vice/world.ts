import * as THREE from "three";
import {
  createMissions,
  distance2d,
  findSpawn,
  resolveWorldCollisions,
  stepVehicle,
  type DriveInput,
  type MissionDefinition,
  type VehicleState,
  type ViceMap,
} from "./model";

export interface ViceHud {
  speed: number;
  cash: number;
  missionIndex: number;
  missionCount: number;
  missionTitle: string;
  missionTarget: string;
  missionDescription: string;
  distance: number;
  completed: boolean;
  notice: string;
}

interface ViceWorldOptions {
  container: HTMLElement;
  minimap: HTMLCanvasElement;
  map: ViceMap;
  getInput: () => DriveInput;
  onHud: (hud: ViceHud) => void;
}

const NEON_PINK = 0xff3fa4;
const NEON_CYAN = 0x4defff;
const NEON_PURPLE = 0x9d4edd;

function makeFacadeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 128;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#171326";
  context.fillRect(0, 0, 64, 128);
  for (let y = 7; y < 124; y += 13) {
    for (let x = 6; x < 60; x += 12) {
      const lit = (x * 13 + y * 7) % 11 < 4;
      context.fillStyle = lit
        ? (x + y) % 2 === 0
          ? "#ff8bd8"
          : "#8bf3ff"
        : "#272440";
      context.fillRect(x, y, 7, 8);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  return texture;
}

function makeTextSprite(text: string, color = "#ffffff"): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 112;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "rgba(5, 2, 18, 0.82)";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = color;
  context.lineWidth = 4;
  context.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
  context.font = "700 38px system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = color;
  context.fillText(text, canvas.width / 2, canvas.height / 2, 720);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
  sprite.scale.set(24, 3.5, 1);
  return sprite;
}

function makeSunSprite(): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext("2d")!;
  const gradient = context.createLinearGradient(0, 20, 0, 236);
  gradient.addColorStop(0, "#fff27a");
  gradient.addColorStop(0.45, "#ff4fc8");
  gradient.addColorStop(1, "#7928ca");
  context.beginPath();
  context.arc(128, 128, 104, 0, Math.PI * 2);
  context.clip();
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);
  context.fillStyle = "#0b0318";
  for (let y = 142; y < 232; y += 16) {
    context.fillRect(16, y, 224, 5 + (y - 142) / 18);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
  sprite.position.set(-280, 170, -650);
  sprite.scale.set(230, 230, 1);
  return sprite;
}

function disposeObject(object: THREE.Object3D): void {
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];
    for (const material of materials) {
      const textured = material as THREE.MeshBasicMaterial;
      textured.map?.dispose();
      material.dispose();
    }
  });
}

export class ViceWorld {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private car = new THREE.Group();
  private missionMarker: THREE.Group | null = null;
  private vehicle: VehicleState;
  private spawn: VehicleState;
  private missions: MissionDefinition[];
  private missionIndex = 0;
  private cash = 0;
  private driving = false;
  private disposed = false;
  private frame = 0;
  private previousTime = 0;
  private previousHudAt = 0;
  private notice = "";
  private noticeUntil = 0;
  private minimapBase: HTMLCanvasElement;

  constructor(private options: ViceWorldOptions) {
    this.spawn = findSpawn(options.map);
    this.vehicle = { ...this.spawn };
    this.missions = createMissions(options.map);
    this.minimapBase = document.createElement("canvas");

    this.scene.background = new THREE.Color(0x070314);
    this.scene.fog = new THREE.FogExp2(0x10052a, 0.0032);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 2200);
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.domElement.setAttribute(
      "aria-label",
      "Vice Mitte 3D driving game",
    );
    options.container.appendChild(this.renderer.domElement);

    this.buildEnvironment();
    this.buildStreets();
    this.buildBuildings();
    this.buildCar();
    this.scene.add(this.car);
    this.updateMissionMarker();
    this.buildMinimapBase();
    this.resize();
    this.updateCar();
    this.updateCamera(1);
    this.emitHud();

    window.addEventListener("resize", this.resize);
    this.frame = requestAnimationFrame(this.animate);
  }

  setDriving(driving: boolean): void {
    this.driving = driving;
    this.previousTime = performance.now();
  }

  reset(): void {
    this.vehicle = { ...this.spawn };
    this.updateCar();
    this.updateCamera(1);
    this.notice = "Back on the street";
    this.noticeUntil = performance.now() + 1800;
    this.emitHud();
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    window.removeEventListener("resize", this.resize);
    disposeObject(this.scene);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private buildEnvironment(): void {
    const hemisphere = new THREE.HemisphereLight(0x9d6bff, 0x080312, 1.7);
    this.scene.add(hemisphere);
    const moonlight = new THREE.DirectionalLight(0x8be9ff, 2.1);
    moonlight.position.set(-180, 320, -220);
    this.scene.add(moonlight);
    const sunset = new THREE.DirectionalLight(0xff4fa3, 1.1);
    sunset.position.set(240, 120, 180);
    this.scene.add(sunset);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(2400, 2400),
      new THREE.MeshStandardMaterial({
        color: 0x090618,
        metalness: 0.45,
        roughness: 0.72,
      }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.08;
    this.scene.add(ground);

    const grid = new THREE.GridHelper(2400, 120, 0x6d2c91, 0x21133d);
    grid.position.y = -0.04;
    const gridMaterial = grid.material as THREE.Material;
    gridMaterial.transparent = true;
    gridMaterial.opacity = 0.34;
    this.scene.add(grid);
    this.scene.add(makeSunSprite());

    const starPositions: number[] = [];
    for (let index = 0; index < 420; index += 1) {
      const angle = index * 2.39996;
      const radius = 500 + (index % 17) * 55;
      starPositions.push(
        Math.cos(angle) * radius,
        130 + (index % 23) * 17,
        Math.sin(angle) * radius,
      );
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(starPositions, 3),
    );
    this.scene.add(
      new THREE.Points(
        starGeometry,
        new THREE.PointsMaterial({
          color: 0xc9b8ff,
          size: 1.4,
          transparent: true,
          opacity: 0.75,
          fog: false,
        }),
      ),
    );
  }

  private buildStreets(): void {
    const positions: number[] = [];
    const colors: number[] = [];
    const linePositions: number[] = [];
    const lineColors: number[] = [];
    const roadColors = {
      main: new THREE.Color(0x343044),
      side: new THREE.Color(0x24233a),
      alley: new THREE.Color(0x1b1a30),
    };
    const pink = new THREE.Color(NEON_PINK);
    const cyan = new THREE.Color(NEON_CYAN);

    for (const street of this.options.map.streets) {
      const color = roadColors[street.t];
      const half = street.w / 2;
      for (let index = 0; index < street.pts.length - 1; index += 1) {
        const [x1, z1] = street.pts[index];
        const [x2, z2] = street.pts[index + 1];
        const dx = x2 - x1;
        const dz = z2 - z1;
        const length = Math.hypot(dx, dz);
        if (length < 0.5) continue;
        const px = (-dz / length) * half;
        const pz = (dx / length) * half;
        const y = 0.025;
        const quad = [
          [x1 + px, y, z1 + pz],
          [x1 - px, y, z1 - pz],
          [x2 + px, y, z2 + pz],
          [x2 + px, y, z2 + pz],
          [x1 - px, y, z1 - pz],
          [x2 - px, y, z2 - pz],
        ];
        for (const [x, py, z] of quad) {
          positions.push(x, py, z);
          colors.push(color.r, color.g, color.b);
        }

        if (street.t === "main") {
          const edgeColor = (index + street.n.length) % 2 === 0 ? pink : cyan;
          for (const side of [-1, 1]) {
            linePositions.push(
              x1 + px * side,
              0.07,
              z1 + pz * side,
              x2 + px * side,
              0.07,
              z2 + pz * side,
            );
            lineColors.push(
              edgeColor.r,
              edgeColor.g,
              edgeColor.b,
              edgeColor.r,
              edgeColor.g,
              edgeColor.b,
            );
          }
        }
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    this.scene.add(
      new THREE.Mesh(
        geometry,
        new THREE.MeshBasicMaterial({ vertexColors: true }),
      ),
    );

    const lineGeometry = new THREE.BufferGeometry();
    lineGeometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(linePositions, 3),
    );
    lineGeometry.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(lineColors, 3),
    );
    this.scene.add(
      new THREE.LineSegments(
        lineGeometry,
        new THREE.LineBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.48,
        }),
      ),
    );
  }

  private buildBuildings(): void {
    const buildings = this.options.map.buildings;
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    geometry.translate(0, 0.5, 0);
    const facade = makeFacadeTexture();
    const material = new THREE.MeshStandardMaterial({
      map: facade,
      emissiveMap: facade,
      emissive: 0xffffff,
      emissiveIntensity: 0.32,
      metalness: 0.38,
      roughness: 0.58,
    });
    const mesh = new THREE.InstancedMesh(geometry, material, buildings.length);
    const roofGeometry = new THREE.BoxGeometry(1, 0.16, 1);
    const roofMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.82,
      toneMapped: false,
    });
    const roofs = new THREE.InstancedMesh(
      roofGeometry,
      roofMaterial,
      buildings.length,
    );
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const color = new THREE.Color();
    const palette = [0x3c1b58, 0x17324d, 0x541c4b, 0x252044, 0x173f4b];
    const roofPalette = [NEON_PINK, NEON_CYAN, NEON_PURPLE];

    buildings.forEach((building, index) => {
      const width = Math.max(2, building.w - 0.6);
      const depth = Math.max(2, building.d - 0.6);
      quaternion.setFromAxisAngle(up, building.rot);
      matrix.compose(
        new THREE.Vector3(building.x, 0, building.z),
        quaternion,
        new THREE.Vector3(width, building.h, depth),
      );
      mesh.setMatrixAt(index, matrix);
      const paletteIndex =
        Math.abs(Math.round(building.x * 7 + building.z * 13)) % palette.length;
      color.setHex(building.lm ? 0x672063 : palette[paletteIndex]);
      mesh.setColorAt(index, color);

      matrix.compose(
        new THREE.Vector3(building.x, building.h + 0.08, building.z),
        quaternion,
        new THREE.Vector3(width + 0.35, 1, depth + 0.35),
      );
      roofs.setMatrixAt(index, matrix);
      color.setHex(
        building.lm
          ? NEON_PINK
          : roofPalette[paletteIndex % roofPalette.length],
      );
      roofs.setColorAt(index, color);
    });

    mesh.instanceMatrix.needsUpdate = true;
    roofs.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    if (roofs.instanceColor) roofs.instanceColor.needsUpdate = true;
    this.scene.add(mesh, roofs);
  }

  private buildCar(): void {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.25, 0.55, 4.5),
      new THREE.MeshStandardMaterial({
        color: NEON_PINK,
        metalness: 0.78,
        roughness: 0.25,
        emissive: 0x4a082d,
        emissiveIntensity: 0.7,
      }),
    );
    body.position.y = 0.65;
    this.car.add(body);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.72, 0.58, 2.05),
      new THREE.MeshStandardMaterial({
        color: 0x53d9ef,
        metalness: 0.65,
        roughness: 0.18,
        emissive: 0x123c55,
        emissiveIntensity: 0.8,
      }),
    );
    cabin.position.set(0, 1.15, -0.35);
    this.car.add(cabin);

    const wheelGeometry = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 12);
    const wheelMaterial = new THREE.MeshStandardMaterial({
      color: 0x09090f,
      roughness: 0.9,
    });
    for (const x of [-1.15, 1.15]) {
      for (const z of [-1.35, 1.35]) {
        const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x, 0.46, z);
        this.car.add(wheel);
      }
    }

    const headlightMaterial = new THREE.MeshBasicMaterial({
      color: 0xc8fbff,
      toneMapped: false,
    });
    const taillightMaterial = new THREE.MeshBasicMaterial({
      color: 0xff274f,
      toneMapped: false,
    });
    for (const x of [-0.68, 0.68]) {
      const headlight = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.18, 0.08),
        headlightMaterial,
      );
      headlight.position.set(x, 0.7, 2.29);
      this.car.add(headlight);
      const taillight = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.16, 0.08),
        taillightMaterial,
      );
      taillight.position.set(x, 0.68, -2.29);
      this.car.add(taillight);
    }

    const underglow = new THREE.PointLight(NEON_PINK, 22, 14, 2);
    underglow.position.y = 0.25;
    this.car.add(underglow);
  }

  private updateMissionMarker(): void {
    if (this.missionMarker) {
      this.scene.remove(this.missionMarker);
      disposeObject(this.missionMarker);
      this.missionMarker = null;
    }
    const mission = this.missions[this.missionIndex];
    if (!mission) return;

    const group = new THREE.Group();
    group.position.set(mission.x, 0, mission.z);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(5.5, 0.22, 10, 48),
      new THREE.MeshBasicMaterial({
        color: NEON_CYAN,
        transparent: true,
        opacity: 0.9,
        toneMapped: false,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.35;
    group.add(ring);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.7, 2.4, 34, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: NEON_PINK,
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    beam.position.y = 17;
    group.add(beam);
    const label = makeTextSprite(mission.target, "#8bf3ff");
    label.position.y = 10;
    group.add(label);
    const light = new THREE.PointLight(NEON_CYAN, 28, 38, 2);
    light.position.y = 4;
    group.add(light);
    this.missionMarker = group;
    this.scene.add(group);
  }

  private updateCar(): void {
    this.car.position.set(this.vehicle.x, 0, this.vehicle.z);
    this.car.rotation.y = this.vehicle.heading;
  }

  private updateCamera(blend: number): void {
    const forward = new THREE.Vector3(
      Math.sin(this.vehicle.heading),
      0,
      Math.cos(this.vehicle.heading),
    );
    const carPosition = new THREE.Vector3(this.vehicle.x, 0, this.vehicle.z);
    const desired = carPosition
      .clone()
      .addScaledVector(forward, -11.5)
      .add(new THREE.Vector3(0, 6.2, 0));
    this.camera.position.lerp(desired, blend);
    const lookAt = carPosition
      .clone()
      .addScaledVector(forward, 7)
      .add(new THREE.Vector3(0, 1.1, 0));
    this.camera.lookAt(lookAt);
  }

  private completeMissionIfParked(now: number): void {
    const mission = this.missions[this.missionIndex];
    if (!mission || Math.abs(this.vehicle.speed) > 5) return;
    if (distance2d(this.vehicle, mission) > 11) return;
    this.cash += mission.reward;
    this.notice = `${mission.title} complete  +€${mission.reward}`;
    this.noticeUntil = now + 4000;
    this.missionIndex += 1;
    this.updateMissionMarker();
  }

  private currentHud(now = performance.now()): ViceHud {
    const mission = this.missions[this.missionIndex];
    return {
      speed: Math.round(Math.abs(this.vehicle.speed) * 3.6),
      cash: this.cash,
      missionIndex: Math.min(this.missionIndex + 1, this.missions.length),
      missionCount: this.missions.length,
      missionTitle: mission?.title ?? "Mitte free ride",
      missionTarget: mission?.target ?? "All checkpoints complete",
      missionDescription:
        mission?.description ??
        "The night is yours. Keep cruising or switch modes.",
      distance: mission ? Math.round(distance2d(this.vehicle, mission)) : 0,
      completed: !mission,
      notice: now < this.noticeUntil ? this.notice : "",
    };
  }

  private emitHud(): void {
    this.options.onHud(this.currentHud());
  }

  private animate = (time: number): void => {
    if (this.disposed) return;
    const dt = this.previousTime
      ? Math.min((time - this.previousTime) / 1000, 0.05)
      : 0;
    this.previousTime = time;

    if (this.driving && dt > 0) {
      const moved = stepVehicle(this.vehicle, this.options.getInput(), dt);
      const resolved = resolveWorldCollisions(moved, this.options.map);
      this.vehicle = resolved.state;
      this.completeMissionIfParked(time);
      this.updateCar();
    }

    if (this.missionMarker) {
      const pulse = 1 + Math.sin(time * 0.004) * 0.08;
      this.missionMarker.scale.setScalar(pulse);
      this.missionMarker.rotation.y = time * 0.00045;
    }
    this.updateCamera(1 - Math.exp(-dt * 5.5));
    this.renderer.render(this.scene, this.camera);
    if (time - this.previousHudAt > 100) {
      this.emitHud();
      this.drawMinimap();
      this.previousHudAt = time;
    }
    this.frame = requestAnimationFrame(this.animate);
  };

  private resize = (): void => {
    const width = this.options.container.clientWidth || window.innerWidth;
    const height = this.options.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  };

  private buildMinimapBase(): void {
    const size = 180;
    this.minimapBase.width = size;
    this.minimapBase.height = size;
    const context = this.minimapBase.getContext("2d")!;
    const scale = 160 / this.options.map.sizeMeters;
    const project = (x: number, z: number): [number, number] => [
      90 + x * scale,
      90 + z * scale,
    ];
    context.fillStyle = "#070314";
    context.fillRect(0, 0, size, size);

    context.fillStyle = "#2b1740";
    for (const building of this.options.map.buildings) {
      const [x, y] = project(building.x, building.z);
      context.save();
      context.translate(x, y);
      context.rotate(-building.rot);
      context.fillRect(
        (-building.w * scale) / 2,
        (-building.d * scale) / 2,
        Math.max(1, building.w * scale),
        Math.max(1, building.d * scale),
      );
      context.restore();
    }

    for (const street of this.options.map.streets) {
      context.strokeStyle =
        street.t === "main"
          ? "#8b3f83"
          : street.t === "side"
            ? "#4c355f"
            : "#30243f";
      context.lineWidth = street.t === "main" ? 1.8 : 1;
      context.beginPath();
      street.pts.forEach(([x, z], index) => {
        const [projectedX, projectedY] = project(x, z);
        if (index === 0) context.moveTo(projectedX, projectedY);
        else context.lineTo(projectedX, projectedY);
      });
      context.stroke();
    }
  }

  private drawMinimap(): void {
    const canvas = this.options.minimap;
    const context = canvas.getContext("2d");
    if (!context) return;
    const scale = 160 / this.options.map.sizeMeters;
    const project = (x: number, z: number): [number, number] => [
      90 + x * scale,
      90 + z * scale,
    ];
    context.clearRect(0, 0, 180, 180);
    context.drawImage(this.minimapBase, 0, 0);

    const mission = this.missions[this.missionIndex];
    if (mission) {
      const [x, y] = project(mission.x, mission.z);
      context.fillStyle = "#ff4fc8";
      context.beginPath();
      context.arc(x, y, 4, 0, Math.PI * 2);
      context.fill();
    }

    const [x, y] = project(this.vehicle.x, this.vehicle.z);
    context.strokeStyle = "#8bf3ff";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(
      x + Math.sin(this.vehicle.heading) * 8,
      y + Math.cos(this.vehicle.heading) * 8,
    );
    context.stroke();
    context.fillStyle = "#ffffff";
    context.beginPath();
    context.arc(x, y, 3, 0, Math.PI * 2);
    context.fill();
  }
}
