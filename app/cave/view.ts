import * as THREE from "three";
import { BASE, type Cave, H, LB, LG, LR, SPELLS, W } from "./sim";
import { type Skyline } from "./skyline";
import { DEEP, type Frame, FRONT, Sheets, skin } from "./skin";

/** Cells across the shorter side of the screen. */
const ACROSS = 84;
/** Cells per light cell. */
const L = 8;
const LW = W / L;
const LH = H / L;
const MOST = 1200;
/** Rows of cells the graphics chip gets to see. */
const ROWS = 288;
/** What stops the light. */
const DIM = new Uint8Array(16);
for (const t of [1, 2, 6, 8, 11, 12, 13, 14, 15]) DIM[t] = 1;
/** Cells per step of the light that falls from your wand. */
const R = 4;
const RW = W / R;
const RH = H / R;

/** The rock at the back, for each gate. */
const WALL = [0x3a2c5c, 0x1f4a58, 0x9a6a5a];

const SHAPE = /* glsl */ `
  attribute vec4 at;
  varying vec3 vAt;
  varying float vLook;
  void main() {
    vAt = at.xyz;
    vLook = at.w;
    gl_Position = projectionMatrix * viewMatrix * vec4(at.x, -at.y, -at.z, 1.0);
  }`;

const COMMON = /* glsl */ `
  precision highp float;
  uniform sampler2D uCells, uLight, uReach, uEdge;
  uniform vec3 uTones[16];
  uniform vec3 uHero, uWall;
  uniform float uTime, uGlow, uTop;
  varying vec3 vAt;
  varying float vLook;
  const vec2 SIZE = vec2(${W}.0, ${H}.0);

  /** Material, grain, and whether the cell above is open. */
  vec3 cell(vec2 c) {
    if (c.x < 0.0 || c.y < 0.0 || c.x >= SIZE.x || c.y >= SIZE.y) return vec3(13.0, 0.35, 0.0);
    vec2 v = texelFetch(uCells, ivec2(c.x, c.y - uTop), 0).rg;
    float t = floor(v.r * 255.0 + 0.5);
    return vec3(mod(t, 16.0), v.g, floor(t / 16.0));
  }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec3 glow(vec2 g) { return texture2D(uLight, g / SIZE).rgb; }
  /** How much daylight falls here: all above the surface, none far below. */
  float day(vec2 g) {
    float edge = texture2D(uEdge, vec2(g.x / SIZE.x, 0.5)).r;
    return 1.0 - smoothstep(edge - 2.0, edge + 26.0, g.y);
  }
  float reach(vec2 g) { return texture2D(uReach, g / SIZE).r * uGlow; }
`;

const WALLS = /* glsl */ `
  void main() {
    vec2 n = vLook < 0.5 ? vec2(0.0) : vLook < 1.5 ? vec2(-1.0, 0.0) : vLook < 2.5 ? vec2(1.0, 0.0) : vec2(0.0, -1.0);
    vec2 at = vAt.xy, c = floor(at - n * 0.5);
    float z = vAt.z, own = 0.0, face, back = z / ${DEEP.toFixed(1)};
    bool front = vLook < 0.5, wall = front && z > 0.5;
    vec3 col;
    if (wall && at.y < texture2D(uEdge, vec2(at.x / SIZE.x, 0.5)).r) discard;
    if (wall) {
      vec2 b = floor(at / 2.0);
      col = uWall * 0.94 * (0.55 + 0.35 * hash(b) + 0.2 * hash(floor(at / vec2(11.0, 5.0) + hash(floor(at.yy / 5.0)))));
      face = 0.75;
    } else {
      vec3 it = cell(c);
      float t = it.r, grain = it.g;
      col = uTones[int(t + 0.5)] + (grain - 0.5) * (t < 1.5 ? 0.09 : 0.13);
      if (t < 1.5) col *= mod(c.y + floor(grain * 3.0), 9.0) < 1.0 ? 0.78 : 1.0;
      else if (t > 7.5 && t < 8.5) col *= mod(c.y, 3.0) < 1.0 ? 0.72 : 1.0;
      else if (t > 11.5 && t < 12.5) { own = 0.35; col += step(0.985, fract(grain + uTime * 0.31)) * 0.7; }
      else if (t > 5.5 && t < 6.5) {
        float f = 0.5 + 0.5 * sin(uTime * 1.4 + grain * 6.28 + at.x * 0.2);
        col = mix(vec3(1.0, 0.26, 0.05), vec3(1.0, 0.72, 0.2), f * f);
        own = 1.0;
      }
      if (front) {
        // A thin bright lip where a face ends in the open.
        vec2 f = fract(at);
        if (t < 12.5 || t > 14.5) {
          col *= 0.93 + 0.12 * it.b * step(f.y, 0.5) + 0.07 * step(0.12, min(f.x, f.y));
          col += it.b * step(f.y, 0.55) * 0.12;
        }
        face = 0.62;
      } else face = 0.35 + 0.95 * max(0.0, dot(n, normalize(uHero.xy - at + vec2(0.0001))));
    }
    float sky = 0.33 + max(0.0, 0.32 - at.y * 0.006) + (n.y < -0.5 ? 0.14 : 0.0);
    vec3 lit = vec3(sky) + glow(at) * (wall ? 0.75 : 1.0) + vec3(1.0, 0.94, 0.86) * reach(at + n * 2.0) * face * 1.7;
    lit += vec3(1.0, 0.96, 0.88) * day(at) * (n.y < -0.5 ? 0.62 : 0.42);
    lit *= wall ? 0.8 : 1.0 - 0.4 * back;
    gl_FragColor = vec4(col * max(lit, vec3(own)), 1.0);
  }`;

const FLUIDS = /* glsl */ `
  void main() {
    bool lid = vLook > 2.5;
    vec2 at = vAt.xy, c = lid ? floor(at + vec2(0.0, 0.5)) : floor(at);
    vec3 it = cell(c);
    float t = it.r, s = it.g, a;
    bool top = lid || (it.b > 0.5 && fract(at.y) < 0.4);
    vec3 col, lit = min(vec3(1.2), 0.3 + 0.5 * day(at) + glow(at) + uGlow * 0.9 * exp(-distance(at, uHero.xy) / 34.0));
    if (t < 3.5) { col = vec3(0.16, 0.45, 0.92) + (top ? 0.4 : 0.0) + 0.06 * sin(uTime * 2.0 + at.x * 0.5 + s * 5.0); a = top ? 0.85 : 0.72; }
    else if (t < 4.5) { col = vec3(0.27, 0.18, 0.12) + (top ? 0.18 : 0.0); a = 0.96; }
    else if (t < 5.5) {
      col = s > 0.7 ? vec3(1.0, 0.9, 0.55) : s > 0.3 ? vec3(1.0, 0.6, 0.16) : vec3(0.9, 0.28, 0.08);
      col *= 1.1 + 0.3 * sin(uTime * 17.0 + hash(c) * 40.0);
      a = 0.72; lit = vec3(1.0);
    }
    else if (t < 7.5) { col = vec3(0.42, 0.95, 0.2) + (top ? 0.3 : 0.0); a = 0.86; }
    else if (t < 9.5) { col = vec3(0.78, 0.82, 0.9); a = 0.2; }
    else { col = vec3(0.2, 0.18, 0.23); a = 0.34; }
    gl_FragColor = vec4(col * lit, a);
  }`;

/** A small person with a tall hat. Feet at zero, six cells high. */
function makeHero() {
  const lambert = (color: number) => new THREE.MeshLambertMaterial({ color });
  const add = (
    geometry: THREE.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z = 0,
  ) => {
    const m = new THREE.Mesh(geometry, lambert(color));
    m.position.set(x, y, z);
    body.add(m);
    return m;
  };
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  add(new THREE.ConeGeometry(1.75, 3.4, 10), 0xf4efe6, 0, 1.9);
  add(new THREE.SphereGeometry(1.05, 14, 10), 0xf1cba8, 0, 3.9);
  add(new THREE.CylinderGeometry(1.75, 1.75, 0.22, 16), 0xd9432f, 0, 4.55);
  const hat = add(new THREE.ConeGeometry(1.1, 2.5, 10), 0xef5a3c, -0.2, 5.8);
  hat.rotation.z = 0.16;
  for (const z of [-0.36, 0.36])
    add(new THREE.SphereGeometry(0.17, 8, 6), 0x1c1426, 0.92, 4, z);
  const feet = [-0.6, 0.6].map((x) =>
    add(new THREE.SphereGeometry(0.5, 8, 6), 0x2c1e2c, x, 0.25),
  );
  const wand = new THREE.Group();
  const stick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.18, 3.6, 6).rotateZ(-Math.PI / 2),
    lambert(0x9a6a3c),
  );
  stick.position.x = 2;
  const tip = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.55),
    new THREE.MeshBasicMaterial(),
  );
  tip.position.x = 4;
  wand.add(stick, tip);
  wand.position.set(0, 2.5, 1.5);
  root.add(wand);
  root.scale.setScalar(1.12);
  return { root, body, feet, wand, tip };
}

/** The world behind a place, for games that have one. */
export interface Paint {
  skyline(id: string): Skyline;
  keepsake(id: string): THREE.Group;
}

const free = (root: THREE.Object3D) =>
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    for (const mat of [m.material].flat()) mat?.dispose();
  });

export function createView(mount: HTMLElement, cave: Cave, paint?: Paint) {
  const renderer = new THREE.WebGLRenderer({
    powerPreference: "high-performance",
  });
  mount.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 10, 1100);

  // Material, grain and life of every cell, and a small blurred map of light.
  const cells = new Uint8Array(W * ROWS * 2);
  const cellMap = new THREE.DataTexture(cells, W, ROWS, THREE.RGFormat);
  const light = new Float32Array(LW * LH * 3);
  const spare = new Float32Array(LW * LH * 3);
  const half = new Uint16Array(LW * LH * 4);
  const lightMap = new THREE.DataTexture(
    half,
    LW,
    LH,
    THREE.RGBAFormat,
    THREE.HalfFloatType,
  );
  lightMap.minFilter = lightMap.magFilter = THREE.LinearFilter;

  const reach = new Uint8Array(RW * RH);
  const reachMap = new THREE.DataTexture(reach, RW, RH, THREE.RedFormat);
  reachMap.minFilter = reachMap.magFilter = THREE.LinearFilter;

  // Where the ground begins, column by column. Far above: no sky at all.
  const edge = new Float32Array(W).fill(-1e4);
  const edgeMap = new THREE.DataTexture(
    edge,
    W,
    1,
    THREE.RedFormat,
    THREE.FloatType,
  );
  edgeMap.needsUpdate = true;

  const uniforms = {
    uEdge: { value: edgeMap },
    uCells: { value: cellMap },
    uLight: { value: lightMap },
    uTones: {
      value: BASE.map(([r, g, b]) =>
        new THREE.Vector3(r, g, b).divideScalar(255),
      ),
    },
    uHero: { value: new THREE.Vector3() },
    uWall: { value: new THREE.Vector3() },
    uReach: { value: reachMap },
    uTop: { value: 0 },
    uTime: { value: 0 },
    uGlow: { value: 1 },
  };
  const layer = (most: number, fragment: string, order: number) => {
    const sheets = new Sheets(most);
    const shape = new THREE.BufferGeometry();
    const at = new THREE.BufferAttribute(sheets.at, 4);
    at.setUsage(THREE.DynamicDrawUsage);
    shape.setAttribute("at", at);
    const corners = new Uint16Array(most * 6);
    for (let q = 0; q < most; q++)
      corners.set(
        [0, 1, 2, 0, 2, 3].map((k) => q * 4 + k),
        q * 6,
      );
    shape.setIndex(new THREE.BufferAttribute(corners, 1));
    const m = new THREE.Mesh(
      shape,
      new THREE.ShaderMaterial({
        vertexShader: SHAPE,
        fragmentShader: COMMON + fragment,
        uniforms,
        side: THREE.DoubleSide,
        transparent: order > 0,
        depthWrite: order === 0,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = order;
    scene.add(m);
    return {
      sheets,
      send() {
        shape.setDrawRange(0, sheets.count * 6);
        at.clearUpdateRanges();
        at.addUpdateRange(0, sheets.count * 16);
        at.needsUpdate = true;
      },
    };
  };
  const solid = layer(14000, WALLS, 0);
  const airy = layer(6000, FLUIDS, 2);
  const wet = layer(6000, FLUIDS, 3);

  scene.add(new THREE.HemisphereLight(0xe8dcff, 0x50406a, 1.7));
  const key = new THREE.DirectionalLight(0xfff0dc, 1.8);
  key.position.set(-3, 6, 8);
  scene.add(key);

  const hero = makeHero();
  scene.add(hero.root);

  const gate = new THREE.Group();
  const ringShape = new THREE.TorusGeometry(8, 0.55, 8, 40);
  const rings = [0xb88cff, 0x7fd4ff, 0xffd98a].map((color, i) => {
    const m = new THREE.Mesh(ringShape, new THREE.MeshBasicMaterial({ color }));
    m.scale.setScalar(1 - i * 0.2);
    gate.add(m);
    return m;
  });
  scene.add(gate);

  // The place you are in, with everything that stands on it.
  const wallTone = new THREE.Color();
  let here = 0;
  let sky = -Infinity;
  let land: Skyline | undefined;
  let gift: THREE.Group | undefined;
  const arrive = () => {
    here = cave.depth;
    const place = cave.place;
    wallTone.set(place?.wall ?? WALL[here - 1]).convertLinearToSRGB();
    if (!place || !paint) return;
    for (const old of [land?.group, gift]) {
      if (!old) continue;
      scene.remove(old);
      free(old);
    }
    land = paint.skyline(place.id);
    gift = paint.keepsake(place.id);
    gift.position.set(cave.keep.x, -cave.keep.y, -DEEP * 0.45);
    scene.add(land.group, gift);
    sky = Infinity;
    for (let x = 0; x < W; x++) {
      edge[x] = place.edge(x);
      sky = Math.min(sky, edge[x]);
    }
    edgeMap.needsUpdate = true;
    BASE.forEach((base, t) => {
      const [r, g, b] = place.tones[t] ?? base;
      uniforms.uTones.value[t].set(r, g, b).divideScalar(255);
    });
  };

  const blob = new THREE.SphereGeometry(2.3, 16, 12);
  const eye = new THREE.SphereGeometry(0.62, 10, 8);
  const pupil = new THREE.SphereGeometry(0.32, 8, 6);
  const white = new THREE.MeshBasicMaterial({ color: 0xfffae6 });
  const black = new THREE.MeshBasicMaterial({ color: 0x1a1020 });
  const skins = [
    new THREE.MeshLambertMaterial({ color: 0xf0609f, emissive: 0x4a1030 }),
    new THREE.MeshLambertMaterial({ color: 0x86ea4a, emissive: 0x1c4a10 }),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  ];
  const slimes: THREE.Group[] = [];
  const slime = (i: number) => {
    if (slimes[i]) return slimes[i];
    const s = new THREE.Group();
    s.add(new THREE.Mesh(blob, skins[0]));
    for (const x of [-0.85, 0.85]) {
      const e = new THREE.Mesh(eye, white);
      e.position.set(x, 0.7, 1.9);
      const p = new THREE.Mesh(pupil, black);
      p.position.set(0.15, 0, 0.42);
      e.add(p);
      s.add(e);
    }
    scene.add(s);
    slimes.push(s);
    return s;
  };

  const bits = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial(),
    MOST,
  );
  bits.frustumCulled = false;
  bits.setColorAt(0, new THREE.Color());
  scene.add(bits);
  const pose = new THREE.Object3D();
  const tint = new THREE.Color();
  let used = 0;
  const bit = (x: number, y: number, z: number, size: number, turn: number) => {
    if (used >= MOST) return;
    pose.position.set(x, -y, z);
    pose.rotation.set(turn, turn * 0.7, 0);
    pose.scale.setScalar(size);
    pose.updateMatrix();
    bits.setMatrixAt(used, pose.matrix);
    bits.setColorAt(used++, tint);
  };

  const size = { w: 200, h: 120, ratio: Math.min(devicePixelRatio || 1, 1.5) };
  const lean = new THREE.Vector2();
  const resize = () => {
    const w = mount.clientWidth || 1;
    const h = mount.clientHeight || 1;
    renderer.setPixelRatio(size.ratio);
    renderer.setSize(w, h);
    camera.aspect = w / h;
    size.h = w > h ? ACROSS : (ACROSS * h) / w;
    size.w = size.h * camera.aspect;
    camera.updateProjectionMatrix();
  };
  resize();

  const lamp = (x: number, y: number, r: number, g: number, b: number) => {
    const cx = Math.floor(x / L);
    const cy = Math.floor(y / L);
    if (cx < 0 || cy < 0 || cx >= LW || cy >= LH) return;
    const k = (cy * LW + cx) * 3;
    light[k] += r;
    light[k + 1] += g;
    light[k + 2] += b;
  };
  const frameNow = () => {
    const { x, y } = cave.cam;
    return {
      x0: Math.floor(x - size.w * 0.62),
      x1: Math.ceil(x + size.w * 0.62),
      y0: Math.floor(y - size.h * 0.62),
      y1: Math.ceil(y + size.h * 0.62),
    };
  };
  /** Light from the wand, dimmed by what stands between. */
  const shine = (view: Frame, hx: number, hy: number) => {
    const { type } = cave;
    const y1 = Math.min(RH, Math.ceil(view.y1 / R) + 1);
    const x1 = Math.min(RW, Math.ceil(view.x1 / R) + 1);
    for (let y = Math.max(0, Math.floor(view.y0 / R) - 1); y < y1; y++)
      for (let x = Math.max(0, Math.floor(view.x0 / R) - 1); x < x1; x++) {
        const gx = (x + 0.5) * R;
        const gy = (y + 0.5) * R;
        const dx = hx - gx;
        const dy = hy - gy;
        const d2 = dx * dx + dy * dy;
        let v = 0;
        if (d2 < 6400) {
          const steps = Math.max(1, Math.ceil(Math.sqrt(d2) / 3));
          let shade = 0;
          for (let k = 0; k < steps; k++) {
            const f = (k + 0.3) / steps;
            const cx = (gx + dx * f) | 0;
            const cy = (gy + dy * f) | 0;
            if (cx >= 0 && cy >= 0 && cx < W && cy < H)
              shade += DIM[type[cy * W + cx]];
          }
          const f = 1 - d2 / 6400;
          v = f * f * Math.exp(-shade * 0.48);
        }
        reach[y * RW + x] = v * 255;
      }
    reachMap.needsUpdate = true;
  };
  /** Everything that shines, gathered and blurred. */
  const gather = () => {
    const { type, cam } = cave;
    light.fill(0);
    const x0 = Math.max(0, Math.floor(cam.x - size.w * 0.6));
    const x1 = Math.min(W, Math.ceil(cam.x + size.w * 0.6));
    const y0 = Math.max(0, Math.floor(cam.y - size.h * 0.6));
    const y1 = Math.min(H, Math.ceil(cam.y + size.h * 0.6));
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const t = type[y * W + x];
        if (LR[t]) lamp(x, y, LR[t], LG[t], LB[t]);
      }
    lamp(cave.portal.x, cave.portal.y, 3, 1.8, 4.6);
    if (!cave.keep.taken) lamp(cave.keep.x, cave.keep.y, 3.4, 2.6, 1.2);
    for (const p of cave.shots) {
      if (p.k === "spark") lamp(p.x, p.y, 1.6, 1.3, 0.7);
      else if (p.k === "fire") lamp(p.x, p.y, 0.5, 0.25, 0.05);
      else if (p.k === "dig") lamp(p.x, p.y, 0.6, 0.35, 1.3);
    }
    for (const f of cave.flashes) {
      const s = (f.s * f.t) / 5;
      lamp(f.x, f.y, s, s * 0.7, s * 0.35);
    }
    for (let pass = 0; pass < 3; pass++)
      for (const [src, dst, side] of [
        [light, spare, true],
        [spare, light, false],
      ] as const)
        for (let y = 0; y < LH; y++)
          for (let x = 0; x < LW; x++)
            for (let c = 0; c < 3; c++) {
              const k = (y * LW + x) * 3 + c;
              const a = side ? (x ? k - 3 : k) : y ? k - LW * 3 : k;
              const b = side
                ? x < LW - 1
                  ? k + 3
                  : k
                : y < LH - 1
                  ? k + LW * 3
                  : k;
              dst[k] = (src[a] + 2 * src[k] + src[b]) / 4;
            }
    for (let k = 0; k < LW * LH; k++)
      for (let c = 0; c < 3; c++)
        half[k * 4 + c] = THREE.DataUtils.toHalfFloat(
          Math.min(1.3, light[k * 3 + c]),
        );
    lightMap.needsUpdate = true;
  };

  const draw = (seconds: number) => {
    const { type, shade, life, cam, frame } = cave;
    const h = cave.hero;
    if (here !== cave.depth) arrive();
    gather();

    const shake = cave.shake > 0.3 ? cave.shake * 0.5 : 0;
    // The camera leans towards what you aim at, so the depth moves.
    lean.lerp(
      new THREE.Vector2(
        THREE.MathUtils.clamp((cave.aim.x - cam.x) / size.w, -0.6, 0.6),
        THREE.MathUtils.clamp((cave.aim.y - cam.y) / size.h, -0.6, 0.6),
      ),
      0.06,
    );
    const far = size.h / 2 / Math.tan(THREE.MathUtils.degToRad(17));
    const jolt = () => (Math.random() - 0.5) * shake;
    camera.position.set(
      cam.x + lean.x * 34 + jolt(),
      -cam.y + size.h * 0.13 - lean.y * 20 + jolt(),
      far,
    );
    camera.lookAt(cam.x + jolt(), -cam.y, -DEEP / 2);
    camera.updateMatrixWorld();

    const view = frameNow();
    const top = Math.max(0, Math.min(H - ROWS, view.y0));
    for (let i = top * W, o = 0; o < cells.length; i++, o += 2) {
      const t = type[i];
      cells[o] = i >= W && type[i - W] ? t : t + 16;
      cells[o + 1] = t === 5 ? Math.min(255, life[i] * 4) : shade[i];
    }
    cellMap.needsUpdate = true;
    uniforms.uTop.value = top;
    skin(
      type,
      view,
      { x: camera.position.x, y: -camera.position.y },
      solid.sheets,
      wet.sheets,
      airy.sheets,
      sky,
    );
    solid.sheets.add(
      view.x0 - 9,
      view.y0 - 9,
      DEEP,
      view.x1 + 9,
      view.y1 + 9,
      DEEP,
      FRONT,
    );
    solid.send();
    wet.send();
    airy.send();

    uniforms.uWall.value.set(wallTone.r, wallTone.g, wallTone.b);
    land?.move?.(seconds);
    if (gift) {
      gift.visible = !cave.keep.taken;
      gift.rotation.y = Math.sin(seconds * 0.9) * 0.8;
      gift.position.y = -cave.keep.y + Math.sin(seconds * 2) * 0.5;
    }
    uniforms.uTime.value = seconds % 1000;
    uniforms.uGlow.value = h.dead ? 0.25 : 1;

    // You
    const cx = h.x + h.w / 2;
    const cy = h.y + h.h / 2;
    uniforms.uHero.value.set(cx, cy - 0.5, 3);
    shine(view, cx, cy - 0.5);
    hero.root.visible = !h.dead && !(h.inv > 0 && (frame >> 2) & 1);
    hero.root.position.set(cx, -(h.y + h.h), -DEEP * 0.4);
    const walk = h.ground ? Math.min(1, Math.abs(h.vx)) : 0;
    hero.body.rotation.y +=
      ((h.face > 0 ? -0.5 : Math.PI + 0.5) - hero.body.rotation.y) * 0.25;
    hero.body.rotation.z = -h.vx * 0.12;
    hero.body.position.y = Math.abs(Math.sin(frame * 0.28)) * 0.35 * walk;
    hero.feet.forEach((f, i) => {
      f.position.x =
        (i ? 0.6 : -0.6) + Math.sin(frame * 0.28 + i * Math.PI) * 0.7 * walk;
    });
    hero.wand.rotation.z = Math.atan2(
      -(cave.aim.y - (h.y + 3.5)),
      cave.aim.x - cx,
    );
    (hero.tip.material as THREE.MeshBasicMaterial).color.set(
      cave.tools[cave.spell].col,
    );
    hero.tip.rotation.y = seconds * 3;

    // The way on
    gate.position.set(cave.portal.x, -cave.portal.y, -DEEP * 0.45);
    rings.forEach((r, i) => {
      r.rotation.set(
        Math.sin(seconds * 0.7 + i) * 0.5,
        seconds * (0.5 + i * 0.35),
        0,
      );
    });

    // Everybody else
    cave.enemies.forEach((e, i) => {
      const s = slime(i);
      s.visible = true;
      const squash = THREE.MathUtils.clamp(e.vy * 0.16, -0.3, 0.3);
      s.position.set(e.x + 2, -(e.y + 2.2), -DEEP * 0.42);
      s.scale.set(1 - Math.abs(squash) * 0.6, 0.92 + Math.abs(squash), 1);
      s.rotation.y = e.face * 0.55;
      (s.children[0] as THREE.Mesh).material =
        skins[e.hurtT > 0 ? 2 : e.acid ? 1 : 0];
    });
    for (let i = cave.enemies.length; i < slimes.length; i++)
      slimes[i].visible = false;

    used = 0;
    for (const p of cave.shots) {
      tint.set(
        p.k === "bomb"
          ? (p.l >> 2) & 1
            ? 0xff5030
            : 0x35313f
          : (cave.tools.find((s) => s.id === p.k) ?? SPELLS[0]).col,
      );
      bit(
        p.x,
        p.y,
        -DEEP * 0.4,
        p.k === "bomb" ? 2.2 : p.k === "spark" ? 1.7 : 1.1,
        seconds * 9,
      );
    }
    cave.parts.forEach((q, i) => {
      const f = Math.min(1, (q.l / q.ml) * 1.4);
      tint.setRGB(q.r / 255, q.g / 255, q.b / 255, THREE.SRGBColorSpace);
      bit(
        q.x,
        q.y,
        -DEEP * (0.2 + ((i * 7) % 10) * 0.05),
        0.95 * f,
        i + seconds * 4,
      );
    });
    bits.count = used;
    bits.instanceMatrix.needsUpdate = true;
    bits.instanceColor!.needsUpdate = true;

    renderer.render(scene, camera);
  };

  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), DEEP * 0.4);
  const hit = new THREE.Vector3();
  /** Where a point on the screen lies in the cave. */
  const point = (x: number, y: number) => {
    const box = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(
      new THREE.Vector2(
        ((x - box.left) / box.width) * 2 - 1,
        1 - ((y - box.top) / box.height) * 2,
      ),
      camera,
    );
    return ray.ray.intersectPlane(plane, hit) ? { x: hit.x, y: -hit.y } : null;
  };

  return {
    size,
    resize,
    draw,
    point,
    canvas: renderer.domElement,
    /** Fewer pixels, same game, when the machine can't keep up. */
    ease() {
      if (size.ratio <= 0.6) return;
      size.ratio = Math.max(0.6, size.ratio * 0.8);
      resize();
    },
    dispose() {
      free(scene);
      edgeMap.dispose();
      cellMap.dispose();
      lightMap.dispose();
      reachMap.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
export type View = ReturnType<typeof createView>;
