import * as THREE from "three";
import { BASE, H, type Heaven, LB, LG, LR, SPELLS, W } from "./sim";

/** How far the cave reaches back from the glass, in cells. */
const DEEP = 13;
/** Cells across the shorter side of the screen. */
const ACROSS = 84;
/** Cells per light cell. */
const L = 8;
const LW = W / L;
const LH = H / L;
const MOST = 1200;

/** Rock behind the glass, and the air in front of it, for each gate. */
const AIR = [
  { wall: 0x3a2c5c, fog: 0x0b0814 },
  { wall: 0x1f4a58, fog: 0x061016 },
  { wall: 0x9a6a5a, fog: 0x2a1420 },
];

const RAY = /* glsl */ `
  varying vec3 vFar;
  void main() {
    vec4 far = inverse(projectionMatrix * viewMatrix) * vec4(position.xy, 1.0, 1.0);
    vFar = far.xyz / far.w;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

/** Both passes walk the same grid: each cell is a bar running into the screen. */
const WALK = /* glsl */ `
  precision highp float;
  uniform mat4 projectionMatrix;
  uniform sampler2D uCells, uLight;
  uniform vec3 uTones[15];
  uniform vec3 uHero, uWall, uFog;
  uniform float uTime, uGlow;
  varying vec3 vFar;
  const float DEEP = ${DEEP.toFixed(1)};
  const vec2 SIZE = vec2(${W}.0, ${H}.0);

  vec3 cell(vec2 c) {
    if (c.x < 0.0 || c.y < 0.0 || c.x >= SIZE.x || c.y >= SIZE.y) return vec3(13.0, 90.0, 0.0);
    return floor(texture2D(uCells, (c + 0.5) / SIZE).rgb * 255.0 + 0.5);
  }
  bool stops(float t) {
    return (t > 0.5 && t < 2.5) || (t > 5.5 && t < 6.5) || (t > 7.5 && t < 8.5) || t > 10.5;
  }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float depthOf(vec2 g, float z) {
    vec4 c = projectionMatrix * viewMatrix * vec4(g.x, -g.y, -z, 1.0);
    return 0.5 * c.z / c.w + 0.5;
  }
  vec3 glow(vec2 g) { return texture2D(uLight, g / SIZE).rgb; }
`;

const WALLS = /* glsl */ `
  /** Light from the wand, dimmed by what stands between. */
  float reach(vec2 g, float z) {
    vec2 to = uHero.xy - g;
    float d = length(to), f = max(0.0, 1.0 - d * d / 6400.0);
    if (f <= 0.0) return 0.0;
    float shade = 0.0;
    vec2 pace = to / 20.0;
    for (int i = 1; i < 19; i++) {
      float t = cell(floor(g + pace * (float(i) + 0.3))).r;
      if (stops(t)) shade += length(pace);
    }
    return f * f * exp(-shade * 0.16) * uGlow;
  }

  void main() {
    vec3 rd = vFar - cameraPosition;
    vec3 front = cameraPosition - rd * cameraPosition.z / rd.z;
    vec2 g = vec2(front.x, -front.y), run = vec2(rd.x, -rd.y) / -rd.z;
    run += vec2(equal(run, vec2(0.0))) * 1e-5;
    vec2 c = floor(g), way = sign(run), gap = abs(1.0 / run);
    vec2 next = vec2(way.x > 0.0 ? c.x + 1.0 - g.x : g.x - c.x, way.y > 0.0 ? c.y + 1.0 - g.y : g.y - c.y) * gap;
    vec3 n = vec3(0.0, 0.0, 1.0), it = cell(c);
    float z = 0.0;
    bool wall = false;
    if (!stops(it.r)) {
      for (int i = 0; i < 48; i++) {
        if (next.x < next.y) { z = next.x; next.x += gap.x; c.x += way.x; n = vec3(-way.x, 0.0, 0.0); }
        else { z = next.y; next.y += gap.y; c.y += way.y; n = vec3(0.0, -way.y, 0.0); }
        if (z > DEEP) { wall = true; z = DEEP; n = vec3(0.0, 0.0, 1.0); break; }
        it = cell(c);
        if (stops(it.r)) break;
      }
    }
    vec2 at = g + run * z;
    float t = it.r, grain = it.g / 255.0, own = 0.0;
    vec3 col;
    if (wall) {
      vec2 b = floor(at / 2.0);
      col = uWall * (0.55 + 0.35 * hash(b) + 0.2 * hash(floor(at / vec2(11.0, 5.0) + hash(floor(at.yy / 5.0)))));
    } else {
      col = uTones[int(t + 0.5)];
      col += (grain - 0.5) * (t < 1.5 ? 0.09 : 0.13);
      if (t > 7.5 && t < 8.5) col *= mod(c.y, 3.0) < 1.0 ? 0.72 : 1.0;
      if (t > 0.5 && t < 1.5) col *= mod(c.y + floor(grain * 3.0), 9.0) < 1.0 ? 0.78 : 1.0;
      if (t > 11.5 && t < 12.5) { own = 0.35; col += step(0.985, fract(grain + uTime * 0.31)) * 0.7; }
      if (t > 5.5 && t < 6.5) {
        float f = 0.5 + 0.5 * sin(uTime * 1.4 + grain * 6.28 + at.x * 0.2);
        col = mix(vec3(1.0, 0.26, 0.05), vec3(1.0, 0.72, 0.2), f * f);
        own = 1.0;
      }
      // A thin bright lip where a front face ends in the open.
      if (z == 0.0 && t < 12.5) {
        vec2 f = fract(g);
        float up = stops(cell(c - vec2(0.0, 1.0)).r) ? 0.0 : 1.0;
        col *= 0.93 + 0.12 * up * step(f.y, 0.5) + 0.07 * step(0.12, min(f.x, f.y));
        col += up * step(f.y, 0.55) * 0.12;
      }
    }
    float back = z / DEEP;
    vec3 ray = vec3(uHero.x - at.x, uHero.y - at.y, uHero.z + z);
    float face = wall ? 0.75 : z == 0.0 ? 0.62 : 0.35 + 0.95 * max(0.0, dot(n, normalize(vec3(ray.xy, 0.001))));
    float sky = 0.33 + max(0.0, 0.32 - at.y * 0.006) + (n.y < -0.5 ? 0.14 : 0.0);
    vec3 lit = vec3(sky) + glow(at) * (wall ? 0.75 : 1.0) + vec3(1.0, 0.94, 0.86) * reach(at + n.xy * 0.6, z) * face * 1.7;
    if (wall) lit *= 0.8; else lit *= 1.0 - 0.4 * back;
    col *= max(lit, vec3(own));
    col = mix(col, uFog, wall ? 0.12 : 0.0);
    gl_FragColor = vec4(col, 1.0);
    gl_FragDepth = depthOf(at, z + 0.02);
  }`;

const AIRS = /* glsl */ `
  /** What one cell of water, fire or smoke adds, per cell of thickness. */
  vec4 stuff(vec3 it, vec2 at, bool top) {
    float t = it.r, s = it.g / 255.0;
    if (t < 3.5) return vec4(vec3(0.16, 0.45, 0.92) + (top ? 0.45 : 0.0) + 0.06 * sin(uTime * 2.0 + at.x * 0.5 + s * 5.0), top ? 0.4 : 0.13);
    if (t < 4.5) return vec4(vec3(0.27, 0.18, 0.12) + (top ? 0.18 : 0.0), 0.5);
    if (t < 5.5) {
      float l = it.b / 60.0;
      vec3 hot = l > 0.7 ? vec3(1.0, 0.9, 0.55) : l > 0.3 ? vec3(1.0, 0.6, 0.16) : vec3(0.9, 0.28, 0.08);
      return vec4(hot * (0.9 + 0.3 * sin(uTime * 17.0 + s * 40.0)) * 1.25, 0.2);
    }
    if (t < 7.5) return vec4(vec3(0.42, 0.95, 0.2) + (top ? 0.3 : 0.0), top ? 0.4 : 0.22);
    if (t < 9.5) return vec4(0.78, 0.82, 0.9, 0.035);
    return vec4(0.2, 0.18, 0.23, 0.07);
  }
  void main() {
    vec3 rd = vFar - cameraPosition;
    vec3 front = cameraPosition - rd * cameraPosition.z / rd.z;
    vec2 g = vec2(front.x, -front.y), run = vec2(rd.x, -rd.y) / -rd.z;
    run += vec2(equal(run, vec2(0.0))) * 1e-5;
    vec2 c = floor(g), way = sign(run), gap = abs(1.0 / run);
    vec2 next = vec2(way.x > 0.0 ? c.x + 1.0 - g.x : g.x - c.x, way.y > 0.0 ? c.y + 1.0 - g.y : g.y - c.y) * gap;
    float z = 0.0, first = -1.0, clear = 1.0;
    vec3 sum = vec3(0.0);
    bool fell = false;
    for (int i = 0; i < 48; i++) {
      vec3 it = cell(c);
      if (stops(it.r)) break;
      float till = min(min(next.x, next.y), DEEP);
      if (it.r > 0.5) {
        vec2 at = g + run * z;
        bool top = (fell || fract(at.y) < 0.4) && cell(c - vec2(0.0, 1.0)).r < 0.5;
        vec4 m = stuff(it, at, top);
        float a = 1.0 - pow(1.0 - m.a, max(till - z, 0.15));
        bool fire = it.r > 4.5 && it.r < 5.5;
        vec3 lit = fire ? vec3(1.0) : min(vec3(1.2), 0.3 + glow(at) + uGlow * 0.9 * exp(-distance(at, uHero.xy) / 34.0));
        sum += clear * a * m.rgb * lit;
        clear *= 1.0 - a;
        if (first < 0.0) first = z;
      }
      if (till >= DEEP) break;
      z = till;
      if (next.x < next.y) { next.x += gap.x; c.x += way.x; fell = false; }
      else { next.y += gap.y; c.y += way.y; fell = way.y > 0.0; }
    }
    if (first < 0.0) discard;
    gl_FragColor = vec4(sum, 1.0 - clear);
    gl_FragDepth = depthOf(g + run * first, first);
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

export function createView(mount: HTMLElement, heaven: Heaven) {
  const renderer = new THREE.WebGLRenderer({
    powerPreference: "high-performance",
  });
  mount.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 10, 900);

  // Material, grain and life of every cell, and a small blurred map of light.
  const cells = new Uint8Array(W * H * 4);
  const cellMap = new THREE.DataTexture(cells, W, H);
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

  const uniforms = {
    uCells: { value: cellMap },
    uLight: { value: lightMap },
    uTones: {
      value: BASE.map(([r, g, b]) =>
        new THREE.Vector3(r, g, b).divideScalar(255),
      ),
    },
    uHero: { value: new THREE.Vector3() },
    uWall: { value: new THREE.Vector3() },
    uFog: { value: new THREE.Vector3() },
    uTime: { value: 0 },
    uGlow: { value: 1 },
  };
  const sheet = new THREE.BufferGeometry();
  sheet.setAttribute(
    "position",
    new THREE.BufferAttribute(
      new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]),
      3,
    ),
  );
  const pass = (fragment: string, air: boolean) => {
    const m = new THREE.Mesh(
      sheet,
      new THREE.ShaderMaterial({
        vertexShader: RAY,
        fragmentShader: WALK + fragment,
        uniforms,
        transparent: air,
        depthWrite: !air,
        ...(air && {
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneMinusSrcAlphaFactor,
        }),
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = air ? 2 : -1;
    scene.add(m);
    return m;
  };
  const passes = [pass(WALLS, false), pass(AIRS, true)];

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
  /** Everything that shines, gathered and blurred. */
  const gather = () => {
    const { type, cam } = heaven;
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
    lamp(heaven.portal.x, heaven.portal.y, 3, 1.8, 4.6);
    for (const p of heaven.shots) {
      if (p.k === "spark") lamp(p.x, p.y, 1.6, 1.3, 0.7);
      else if (p.k === "fire") lamp(p.x, p.y, 0.5, 0.25, 0.05);
      else if (p.k === "dig") lamp(p.x, p.y, 0.6, 0.35, 1.3);
    }
    for (const f of heaven.flashes) {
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
    const { type, shade, life, cam, frame } = heaven;
    const h = heaven.hero;
    for (let i = 0, o = 0; i < W * H; i++, o += 4) {
      cells[o] = type[i];
      cells[o + 1] = shade[i];
      cells[o + 2] = life[i];
    }
    cellMap.needsUpdate = true;
    gather();

    const shake = heaven.shake > 0.3 ? heaven.shake * 0.5 : 0;
    // The camera leans towards what you aim at, so the depth moves.
    lean.lerp(
      new THREE.Vector2(
        THREE.MathUtils.clamp((heaven.aim.x - cam.x) / size.w, -0.6, 0.6),
        THREE.MathUtils.clamp((heaven.aim.y - cam.y) / size.h, -0.6, 0.6),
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

    const air = AIR[heaven.depth - 1];
    const wall = tint.set(air.wall).convertLinearToSRGB();
    uniforms.uWall.value.set(wall.r, wall.g, wall.b);
    const fog = tint.set(air.fog).convertLinearToSRGB();
    uniforms.uFog.value.set(fog.r, fog.g, fog.b);
    uniforms.uTime.value = seconds % 1000;
    uniforms.uGlow.value = h.dead ? 0.25 : 1;

    // You
    const cx = h.x + h.w / 2;
    const cy = h.y + h.h / 2;
    uniforms.uHero.value.set(cx, cy - 0.5, 3);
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
      -(heaven.aim.y - (h.y + 3.5)),
      heaven.aim.x - cx,
    );
    (hero.tip.material as THREE.MeshBasicMaterial).color.set(
      SPELLS[heaven.spell].col,
    );
    hero.tip.rotation.y = seconds * 3;

    // The way on
    gate.position.set(heaven.portal.x, -heaven.portal.y, -DEEP * 0.45);
    rings.forEach((r, i) => {
      r.rotation.set(
        Math.sin(seconds * 0.7 + i) * 0.5,
        seconds * (0.5 + i * 0.35),
        0,
      );
    });

    // Everybody else
    heaven.enemies.forEach((e, i) => {
      const s = slime(i);
      s.visible = true;
      const squash = THREE.MathUtils.clamp(e.vy * 0.16, -0.3, 0.3);
      s.position.set(e.x + 2, -(e.y + 2.2), -DEEP * 0.42);
      s.scale.set(1 - Math.abs(squash) * 0.6, 0.92 + Math.abs(squash), 1);
      s.rotation.y = e.face * 0.55;
      (s.children[0] as THREE.Mesh).material =
        skins[e.hurtT > 0 ? 2 : e.acid ? 1 : 0];
    });
    for (let i = heaven.enemies.length; i < slimes.length; i++)
      slimes[i].visible = false;

    used = 0;
    for (const p of heaven.shots) {
      tint.set(
        p.k === "bomb"
          ? (p.l >> 2) & 1
            ? 0xff5030
            : 0x35313f
          : SPELLS.find((s) => s.id === p.k)!.col,
      );
      bit(
        p.x,
        p.y,
        -DEEP * 0.4,
        p.k === "bomb" ? 2.2 : p.k === "spark" ? 1.7 : 1.1,
        seconds * 9,
      );
    }
    heaven.parts.forEach((q, i) => {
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
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        for (const mat of [m.material].flat()) mat?.dispose();
      });
      for (const p of passes) p.geometry.dispose();
      cellMap.dispose();
      lightMap.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
export type View = ReturnType<typeof createView>;
