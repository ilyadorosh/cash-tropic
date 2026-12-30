// Rendering for Kaivos. Owns every Three.js object; knows nothing about
// input, physics or levels. The engine hands it a FrameState each frame and
// it draws that state, so the simulation stays testable and styles can be
// swapped live without touching game logic.

import * as THREE from "three";
import { easePixels } from "./ease";
import { MATERIAL_TIERS, type BlockSpec, type WorldSpec } from "./WorldSeed";
import { footprintScale, SOLID_MIN_SCALE } from "./Collision4D";
import { getRingSlice, ringWDistance } from "./Topology4D";
import { districtColor, type StyleDef } from "./Styles";

// ========== PUBLIC TYPES ==========

export interface CarPose {
  x: number;
  /** Feet (wheel bottoms), not the body center. */
  y: number;
  z: number;
  angle: number;
  /** Nose-up tilt in radians. */
  pitch: number;
  /** -1..1, how hard the 4D wheel is turned. */
  wSteer: number;
  hyperWheel: boolean;
}

export interface BeaconSpec {
  x: number;
  z: number;
  w: number;
  /** null = the style's beacon color. */
  color: number | null;
  primary: boolean;
}

export interface FrameState {
  time: number;
  w: number;
  ringCollected: readonly boolean[];
  portalsActive: boolean;
  car: CarPose;
  ghost: { x: number; y: number; z: number; color: number } | null;
  beacons: readonly BeaconSpec[];
}

export interface KaivosView {
  readonly camera: THREE.PerspectiveCamera;
  setStyle(style: StyleDef): void;
  addBlock(block: BlockSpec): void;
  removeBlock(id: string): void;
  sync(frame: FrameState): void;
  render(): void;
  resize(): void;
  dispose(): void;
}

// ========== CONSTANTS ==========

const WORLD_HALF = 75;
const GROUND_SIZE = 1400;
const DOME_RADIUS = 700;
const BEACON_POOL = 8;
const BEACON_HEIGHT = 46;
const BLOCK_W_EXTENT = 2.5;

// ========== HELPERS ==========

type TintMat = THREE.MeshLambertMaterial | THREE.MeshBasicMaterial;

interface Tint {
  mat: TintMat;
  district: number;
  shade: number;
}

interface SliceObject {
  holder: THREE.Object3D;
  mat: THREE.MeshLambertMaterial;
  edge: THREE.LineBasicMaterial;
  w: number;
  wExtent: number;
}

/** Right-angled wedge rising from y=0 at -X to y=height at +X. */
function makeWedgeGeometry(
  length: number,
  cross: number,
  height: number,
): THREE.BufferGeometry {
  const hl = length / 2;
  const hc = cross / 2;
  const A = [-hl, 0, -hc];
  const B = [hl, 0, -hc];
  const C = [hl, height, -hc];
  const D = [-hl, 0, hc];
  const E = [hl, 0, hc];
  const F = [hl, height, hc];
  const tris = [
    ...D,
    ...E,
    ...F, // +Z side
    ...A,
    ...C,
    ...B, // -Z side
    ...A,
    ...B,
    ...E,
    ...A,
    ...E,
    ...D, // bottom
    ...B,
    ...C,
    ...F,
    ...B,
    ...F,
    ...E, // back wall
    ...A,
    ...D,
    ...F,
    ...A,
    ...F,
    ...C, // slope
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array(tris), 3),
  );
  geo.computeVertexNormals();
  return geo;
}

/** Yaw that turns the wedge's +X rise toward the ramp direction. */
function rampYaw(dir: 0 | 1 | 2 | 3 | undefined): number {
  switch (dir) {
    case 1:
      return Math.PI;
    case 2:
      return -Math.PI / 2;
    case 3:
      return Math.PI / 2;
    default:
      return 0;
  }
}

function makeBeaconGeometry(): THREE.CylinderGeometry {
  const geo = new THREE.CylinderGeometry(1.3, 1.3, BEACON_HEIGHT, 16, 1, true);
  // Fade the beam out toward the top with RGBA vertex colors.
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const bottom = pos.getY(i) < 0;
    colors.set([1, 1, 1, bottom ? 1 : 0], i * 4);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 4));
  return geo;
}

function paintSky(geo: THREE.SphereGeometry, style: StyleDef): void {
  const top = new THREE.Color(style.sky.top);
  const bottom = new THREE.Color(style.sky.bottom);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp(pos.getY(i) / DOME_RADIUS, 0, 1);
    c.copy(bottom).lerp(top, Math.pow(t, 0.7));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
}

// ========== VIEW ==========

export function createKaivosView(
  container: HTMLElement,
  world: WorldSpec,
  initialStyle: StyleDef,
): KaivosView {
  const period = world.wPeriod;
  let style = initialStyle;

  const renderer = new THREE.WebGLRenderer({
    antialias: window.devicePixelRatio < 2,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  const canvas = renderer.domElement;
  canvas.style.cssText =
    "display:block;width:100%;height:100%;touch-action:none;outline:none;";
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2(style.sky.bottom, style.fogDensity);
  scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(70, 1, 0.5, 1000);

  const tints: Tint[] = [];
  const edgeMats: THREE.LineBasicMaterial[] = [];

  const tint = (mat: TintMat, district: number, shade: number): TintMat => {
    tints.push({ mat, district, shade });
    return mat;
  };
  const edgeMaterial = (): THREE.LineBasicMaterial => {
    const m = new THREE.LineBasicMaterial({
      color: style.edge.color,
      transparent: true,
      opacity: style.edge.opacity,
    });
    edgeMats.push(m);
    return m;
  };

  // ---- Sky, lights, ground ----
  const skyGeo = new THREE.SphereGeometry(DOME_RADIUS, 24, 16);
  paintSky(skyGeo, style);
  const sky = new THREE.Mesh(
    skyGeo,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    }),
  );
  sky.renderOrder = -10;
  scene.add(sky);

  const ambient = new THREE.AmbientLight();
  scene.add(ambient);
  const sun = new THREE.DirectionalLight();
  sun.position.set(50, 80, 30);
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE),
    new THREE.MeshLambertMaterial({ color: style.ground }),
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  let grid: THREE.GridHelper | null = null;
  const buildGrid = () => {
    if (grid) {
      scene.remove(grid);
      grid.geometry.dispose();
      (grid.material as THREE.Material).dispose();
    }
    grid = new THREE.GridHelper(
      WORLD_HALF * 2 + 10,
      40,
      style.gridMajor,
      style.gridMinor,
    );
    grid.position.y = 0.05;
    scene.add(grid);
  };
  buildGrid();

  const stars = (() => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(300 * 3);
    // Fixed pattern: the sky should not change between visits.
    let s = 12345;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < 300; i++) {
      const a = rnd() * Math.PI * 2;
      const e = rnd() * Math.PI * 0.5;
      const r = 220 + rnd() * 200;
      pos[i * 3] = Math.cos(a) * Math.cos(e) * r;
      pos[i * 3 + 1] = Math.sin(e) * r + 10;
      pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
    }
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      size: 1.2,
      sizeAttenuation: false,
      fog: false,
    });
    const points = new THREE.Points(geo, mat);
    scene.add(points);
    return points;
  })();

  const wallMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.4,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  {
    const geo = new THREE.PlaneGeometry(WORLD_HALF * 2, 12);
    const mk = (x: number, z: number, rotY: number) => {
      const wall = new THREE.Mesh(geo, wallMat);
      wall.position.set(x, 6, z);
      wall.rotation.y = rotY;
      scene.add(wall);
    };
    mk(0, WORLD_HALF, 0);
    mk(0, -WORLD_HALF, 0);
    mk(WORLD_HALF, 0, Math.PI / 2);
    mk(-WORLD_HALF, 0, Math.PI / 2);
  }

  // ---- Platforms and ramps ----
  const slabs: SliceObject[] = [];
  for (const p of world.platforms) {
    const mat = tint(
      new THREE.MeshLambertMaterial({ transparent: true }),
      p.district,
      p.shade,
    ) as THREE.MeshLambertMaterial;
    const holder = new THREE.Group();
    holder.position.set(p.x, p.y, p.z);
    let geo: THREE.BufferGeometry;
    const mesh = new THREE.Mesh();
    if (p.isRamp) {
      const alongX = p.rampDir === 0 || p.rampDir === 1;
      geo = makeWedgeGeometry(
        alongX ? p.width : p.depth,
        alongX ? p.depth : p.width,
        p.height,
      );
      mesh.rotation.y = rampYaw(p.rampDir);
    } else {
      geo = new THREE.BoxGeometry(p.width, p.height, p.depth);
      mesh.position.y = p.height / 2;
    }
    mesh.geometry = geo;
    mesh.material = mat;
    const edge = edgeMaterial();
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 20), edge));
    holder.add(mesh);
    scene.add(holder);
    slabs.push({ holder, mat, edge, w: p.w, wExtent: p.wExtent });
  }

  // ---- Buildings (solid or ghost depending on the slice) ----
  const buildings: SliceObject[] = [];
  for (const b of world.buildings) {
    const mat = tint(
      new THREE.MeshLambertMaterial({ transparent: true }),
      b.district,
      b.shade,
    ) as THREE.MeshLambertMaterial;
    const geo = new THREE.BoxGeometry(b.width, b.height, b.depth);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = b.height / 2;
    const edge = edgeMaterial();
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edge));
    const holder = new THREE.Group();
    holder.position.set(b.x, 0, b.z);
    holder.add(mesh);
    scene.add(holder);
    buildings.push({ holder, mat, edge, w: b.w, wExtent: b.wExtent });
  }

  // ---- Hypercubes and hyperspheres ----
  interface Deco {
    group: THREE.Group;
    w: number;
    wExtent: number;
  }
  const decos: Deco[] = [];
  for (const h of world.hypercubes) {
    const group = new THREE.Group();
    group.add(
      new THREE.Mesh(
        new THREE.BoxGeometry(h.size, h.size, h.size),
        tint(
          new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.85 }),
          h.district,
          h.shade,
        ),
      ),
    );
    group.add(
      new THREE.Mesh(
        new THREE.BoxGeometry(h.size * 0.5, h.size * 0.5, h.size * 0.5),
        tint(
          new THREE.MeshBasicMaterial({
            wireframe: true,
            transparent: true,
            opacity: 0.6,
          }),
          h.district,
          h.shade,
        ),
      ),
    );
    group.position.set(h.x, h.y + h.size / 2, h.z);
    scene.add(group);
    decos.push({ group, w: h.w, wExtent: h.wExtent });
  }
  for (const s of world.hyperspheres) {
    const group = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      group.add(
        new THREE.Mesh(
          new THREE.SphereGeometry(s.radius * (1 - i * 0.25), 14, 10),
          tint(
            new THREE.MeshBasicMaterial({
              wireframe: i > 0,
              transparent: true,
              opacity: 0.75 - i * 0.2,
            }),
            s.district,
            s.shade,
          ),
        ),
      );
    }
    group.position.set(s.x, s.y + s.radius, s.z);
    scene.add(group);
    decos.push({ group, w: s.w, wExtent: s.wExtent });
  }

  // ---- Rings ----
  const ringGeo = new THREE.TorusGeometry(2, 0.35, 8, 16);
  const ringMeshes = world.rings.map((r, i) => {
    const hue = (i / world.rings.length + 0.3) % 1;
    const mesh = new THREE.Mesh(
      ringGeo,
      new THREE.MeshLambertMaterial({
        color: new THREE.Color().setHSL(hue, 1, 0.55),
        emissive: new THREE.Color().setHSL(hue, 1, 0.25),
        transparent: true,
      }),
    );
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(r.x, r.y, r.z);
    scene.add(mesh);
    return mesh;
  });

  // ---- Portals: flat hoops you drive across ----
  const portalViews = world.portals.map((p) => {
    const group = new THREE.Group();
    const hoopMat = new THREE.MeshBasicMaterial({
      color: p.color,
      transparent: true,
      opacity: 0.9,
    });
    const hoop = new THREE.Mesh(
      new THREE.TorusGeometry(p.radius, 0.4, 8, 32),
      hoopMat,
    );
    hoop.rotation.x = Math.PI / 2;
    group.add(hoop);
    const discMat = new THREE.MeshBasicMaterial({
      color: p.color,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(p.radius * 0.9, 32),
      discMat,
    );
    disc.rotation.x = Math.PI / 2;
    group.add(disc);
    group.position.set(p.x, p.y + 0.4, p.z);
    scene.add(group);
    return { group, hoopMat, disc, discMat, w: p.w, color: p.color };
  });

  // ---- Objective beacons ----
  const beaconGeo = makeBeaconGeometry();
  const beacons = Array.from({ length: BEACON_POOL }, () => {
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    const mesh = new THREE.Mesh(beaconGeo, mat);
    mesh.visible = false;
    mesh.renderOrder = 5;
    scene.add(mesh);
    return { mesh, mat };
  });

  // ---- Player blocks ----
  interface BlockView extends SliceObject {
    id: string;
    mesh: THREE.Mesh;
  }
  const blockViews: BlockView[] = [];

  const addBlock = (block: BlockSpec) => {
    const tier = MATERIAL_TIERS[block.tier] ?? MATERIAL_TIERS[0];
    const mat = new THREE.MeshLambertMaterial({
      color: block.color,
      emissive: tier.emissive,
      transparent: true,
    });
    const geo = new THREE.BoxGeometry(block.size, block.size, block.size);
    const mesh = new THREE.Mesh(geo, mat);
    const edge = edgeMaterial();
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edge));
    const holder = new THREE.Group();
    holder.position.set(block.x, block.y, block.z);
    holder.add(mesh);
    scene.add(holder);
    blockViews.push({
      id: block.id,
      holder,
      mesh,
      mat,
      edge,
      w: block.w,
      wExtent: BLOCK_W_EXTENT,
    });
  };

  const removeBlock = (id: string) => {
    const i = blockViews.findIndex((b) => b.id === id);
    if (i < 0) return;
    const b = blockViews[i];
    scene.remove(b.holder);
    b.mesh.geometry.dispose();
    b.mat.dispose();
    b.edge.dispose();
    const k = edgeMats.indexOf(b.edge);
    if (k >= 0) edgeMats.splice(k, 1);
    blockViews.splice(i, 1);
  };

  // ---- Car ----
  const car = new THREE.Group();
  car.rotation.order = "YXZ";
  const bodyMat = new THREE.MeshLambertMaterial();
  const cabMat = new THREE.MeshLambertMaterial();
  const body = new THREE.Mesh(new THREE.BoxGeometry(3, 1.5, 5), bodyMat);
  body.position.y = 1;
  car.add(body);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1, 2.5), cabMat);
  cab.position.set(0, 2, -0.5);
  car.add(cab);
  const wheelGeo = new THREE.CylinderGeometry(0.6, 0.6, 0.4, 8);
  const wheelMat = new THREE.MeshLambertMaterial({ color: 0x222222 });
  for (const [x, y, z] of [
    [-1.5, 0.6, 1.5],
    [1.5, 0.6, 1.5],
    [-1.5, 0.6, -1.5],
    [1.5, 0.6, -1.5],
  ]) {
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, y, z);
    car.add(wheel);
  }
  // The "hyper wheel" only exists once 4D steering is unlocked.
  const hyperWheel = new THREE.Group();
  hyperWheel.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 12, 8),
      new THREE.MeshBasicMaterial({
        color: 0xff00ff,
        wireframe: true,
        transparent: true,
        opacity: 0.55,
      }),
    ),
  );
  hyperWheel.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 8, 6),
      new THREE.MeshLambertMaterial({ color: 0xffff00, emissive: 0x444400 }),
    ),
  );
  hyperWheel.position.set(0, 0.9, 2.6);
  car.add(hyperWheel);
  scene.add(car);

  // ---- Build ghost ----
  const ghostMat = new THREE.MeshBasicMaterial({
    wireframe: true,
    transparent: true,
    opacity: 0.7,
  });
  const ghost = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4), ghostMat);
  ghost.visible = false;
  scene.add(ghost);

  // ========== STYLE ==========

  const setStyle = (next: StyleDef) => {
    style = next;
    fog.color.setHex(next.sky.bottom);
    fog.density = next.fogDensity;
    renderer.setClearColor(next.sky.bottom);
    paintSky(skyGeo, next);
    (ground.material as THREE.MeshLambertMaterial).color.setHex(next.ground);
    buildGrid();
    ambient.color.setHex(next.ambient.color);
    ambient.intensity = next.ambient.intensity;
    sun.color.setHex(next.sun.color);
    sun.intensity = next.sun.intensity;
    wallMat.color.setHex(next.wall);
    stars.visible = next.stars !== null;
    if (next.stars !== null) {
      (stars.material as THREE.PointsMaterial).color.setHex(next.stars);
    }
    for (const t of tints) {
      t.mat.color.setHex(districtColor(next, t.district, t.shade));
    }
    for (const m of edgeMats) m.color.setHex(next.edge.color);
    bodyMat.color.setHex(next.car.body);
    cabMat.color.setHex(next.car.cab);
  };
  setStyle(style);

  // ========== PER-FRAME ==========

  const fillOpacity = (base: number) =>
    Math.min(1, Math.max(0.16, base * style.fill));

  const syncSlab = (o: SliceObject, w: number, opaque: boolean) => {
    const slice = getRingSlice(o.w, o.wExtent, w, period);
    if (!slice.visible) {
      o.holder.visible = false;
      return;
    }
    o.holder.visible = true;
    const s = footprintScale(slice.scale);
    o.holder.scale.set(s, 1, s);
    const base = 0.35 + 0.65 * slice.scale;
    o.mat.opacity = opaque ? base : fillOpacity(base);
    o.edge.opacity =
      style.edge.opacity * (slice.scale > SOLID_MIN_SCALE ? 1 : 0.4);
  };

  const sync = (f: FrameState) => {
    const { time, w } = f;

    sky.position.copy(camera.position);

    for (const p of slabs) syncSlab(p, w, false);
    for (const b of blockViews) syncSlab(b, w, true);

    // Buildings: solid walls, or faint ghosts you can drive through.
    for (const b of buildings) {
      const slice = getRingSlice(b.w, b.wExtent, w, period);
      if (!slice.visible) {
        b.holder.visible = false;
        continue;
      }
      b.holder.visible = true;
      const s = footprintScale(slice.scale);
      b.holder.scale.set(s, 1, s);
      const solid = slice.scale > SOLID_MIN_SCALE;
      b.mat.opacity = solid ? fillOpacity(Math.max(0.55, slice.opacity)) : 0.1;
      b.mat.depthWrite = solid;
      b.edge.opacity = style.edge.opacity * (solid ? 1 : 0.3);
    }

    for (const d of decos) {
      const slice = getRingSlice(d.w, d.wExtent, w, period);
      d.group.visible = slice.visible;
      if (slice.visible) {
        d.group.scale.setScalar(Math.max(0.05, slice.scale));
        d.group.rotation.y = time * 0.3;
      }
    }

    ringMeshes.forEach((mesh, i) => {
      if (f.ringCollected[i]) {
        mesh.visible = false;
        return;
      }
      const r = world.rings[i];
      const wd = ringWDistance(w, r.w, period);
      mesh.visible = wd < 8;
      (mesh.material as THREE.MeshLambertMaterial).opacity = Math.max(
        0.1,
        1 - wd / 8,
      );
      mesh.rotation.z = time * 1.5;
      mesh.position.y = r.y + Math.sin(time * 2 + r.x) * 0.3;
    });

    for (const p of portalViews) {
      const wd = ringWDistance(w, p.w, period);
      p.group.visible = wd < 12;
      p.hoopMat.color.setHex(f.portalsActive ? p.color : 0x333344);
      if (f.portalsActive) {
        p.disc.rotation.z = time * 2;
        p.discMat.opacity = 0.2 + Math.sin(time * 3) * 0.1;
      } else {
        p.discMat.opacity = 0.05;
      }
    }

    beacons.forEach((b, i) => {
      const spec = f.beacons[i];
      if (!spec) {
        b.mesh.visible = false;
        return;
      }
      const near = 1 - Math.min(1, ringWDistance(w, spec.w, period) / 12);
      const pulse = 0.9 + 0.1 * Math.sin(time * 3 + i);
      b.mesh.visible = true;
      b.mesh.position.set(spec.x, BEACON_HEIGHT / 2, spec.z);
      b.mat.color.setHex(spec.color ?? style.beacon);
      b.mat.opacity =
        (spec.primary ? 0.35 + 0.5 * near : 0.12 + 0.25 * near) * pulse;
    });

    const c = f.car;
    car.position.set(c.x, c.y, c.z);
    car.rotation.set(-c.pitch, c.angle, 0);
    hyperWheel.visible = c.hyperWheel;
    hyperWheel.rotation.y = c.wSteer * 3;
    hyperWheel.rotation.x = time * 2;

    if (f.ghost) {
      ghost.visible = true;
      ghost.position.set(f.ghost.x, f.ghost.y, f.ghost.z);
      ghostMat.color.setHex(f.ghost.color);
    } else {
      ghost.visible = false;
    }
  };

  const resize = () => {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();

  const ease = easePixels(renderer);

  const dispose = () => {
    scene.traverse((obj) => {
      const m = obj as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
    renderer.dispose();
    canvas.remove();
  };

  return {
    camera,
    setStyle,
    addBlock,
    removeBlock,
    sync,
    render: () => {
      ease();
      renderer.render(scene, camera);
    },
    resize,
    dispose,
  };
}
