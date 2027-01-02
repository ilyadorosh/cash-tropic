import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  DynamicDrawUsage,
  HemisphereLight,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  type Material,
  Mesh,
  MeshDepthMaterial,
  MeshLambertMaterial,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  RGBADepthPacking,
  Scene,
  ShaderMaterial,
  ShadowMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import type { Figure, Pen, Spot } from "./figures";
import { type Ink, type Inks, MANY, Stones } from "./stones";

const ink = (hex: string): Ink => {
  const c = new Color(hex);
  return [c.r, c.g, c.b];
};
/** The colours of the front page, and how they look at night. */
const BOTH = { black: ink("#14100d"), white: ink("#fff6e6") };
const DAY: Inks = {
  ...BOTH,
  pale: ink("#fff6e6"),
  ink: ink("#181410"),
  coral: ink("#ff5e4d"),
  wine: ink("#a81f45"),
  lav: ink("#a694ff"),
  mint: ink("#22c48f"),
  gold: ink("#ffb52e"),
};
const NIGHT: Inks = {
  ...BOTH,
  pale: ink("#40362c"),
  ink: ink("#efe2ca"),
  coral: ink("#ff6552"),
  wine: ink("#8f1c3c"),
  lav: ink("#9180ff"),
  mint: ink("#2fd39c"),
  gold: ink("#ffb340"),
};

/** A hexagon with a soft edge. Its top is at 0, and its bottom at -1. */
function hexagon() {
  const spot: number[] = [];
  const normal: number[] = [];
  const EDGE = 0.09;
  const corner = (k: number, wide: number, y: number) => {
    const a = ((k + 0.5) / 6) * Math.PI * 2;
    const r = (wide / Math.sqrt(3)) * 2;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  };
  const add = (p: number[][], n: number[][]) =>
    p.forEach((v, i) => {
      spot.push(...v);
      normal.push(...n[i]);
    });
  const UP = [0, 1, 0];
  for (let k = 0; k < 6; k++) {
    const a = ((k + 1) / 6) * Math.PI * 2;
    const out = [Math.cos(a), 0, Math.sin(a)];
    const [a0, a1] = [corner(k, 0.5 - EDGE, 0), corner(k + 1, 0.5 - EDGE, 0)];
    const [b0, b1] = [corner(k, 0.5, -EDGE), corner(k + 1, 0.5, -EDGE)];
    const [c0, c1] = [corner(k, 0.5, -1), corner(k + 1, 0.5, -1)];
    add([a0, a1, b0, b0, a1, b1], [UP, UP, out, out, UP, out]);
    add([b0, b1, c0, c0, b1, c1], [out, out, out, out, out, out]);
    if (k && k < 5) add([corner(0, 0.5 - EDGE, 0), a1, a0], [UP, UP, UP]);
  }
  return { spot: new Float32Array(spot), normal: new Float32Array(normal) };
}
const MOVE = `
attribute vec4 at; attribute vec2 body; attribute vec4 skin;
varying vec4 vSkin; varying float vDeep;
vec3 turned(vec3 p) {
  float c = cos(body.x), s = sin(body.x);
  return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
}`;
const PUT = `
vec3 transformed = turned(position);
transformed.xz = transformed.xz * at.w + at.xy;
transformed.y = position.y > -.5 ? at.z + position.y * at.w : at.z - body.y;
vSkin = skin;
vDeep = (at.z - transformed.y) / max(at.w, .001);`;
/** Teaches a material of three.js where every stone is. */
function teach(m: Material) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>${MOVE}`)
      .replace(
        "#include <beginnormal_vertex>",
        "vec3 objectNormal = turned(normal);",
      )
      .replace("#include <begin_vertex>", PUT);
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec4 vSkin; varying float vDeep;",
      )
      // Between two stones there is less light.
      .replace(
        "#include <color_fragment>",
        "diffuseColor.rgb = vSkin.rgb * mix(.4, 1., exp(-vDeep * .9));",
      )
      .replace(
        "#include <emissivemap_fragment>",
        "totalEmissiveRadiance += vSkin.rgb * vSkin.a;",
      );
  };
  return m;
}

/** So many threads and dots fit in one picture, and so many words. */
const THREADS = 1400;
const WORDS = 128;
const CELL = 84;
const [COLS, ROWS] = [12, 11];
const QUAD = new Float32Array([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0]);

/** A list in which every stone or thread has its own numbers. */
function each(
  g: InstancedBufferGeometry,
  name: string,
  data: Float32Array,
  n: number,
) {
  const a = new InstancedBufferAttribute(data, n).setUsage(DynamicDrawUsage);
  g.setAttribute(name, a);
  return a;
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const DEG = Math.PI / 180;

export interface Room {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
/**
 * Draws whatever a figure says. step is asked before every picture, and says if
 * something still moves. If nothing does, there are no more pictures.
 */
export function createStage(
  host: HTMLElement,
  step: (dt: number) => boolean,
  dark: boolean,
) {
  const canvas = document.createElement("canvas");
  host.append(canvas);
  const renderer = new WebGLRenderer({
    ...{ canvas, alpha: true, antialias: true },
    powerPreference: "high-performance",
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new Scene();
  const camera = new PerspectiveCamera(24, 1, 1, 120);
  let inks = dark ? NIGHT : DAY;

  // ── light ──
  const sky = new HemisphereLight("#ffffff", "#ffd9c0", 1);
  const sun = new DirectionalLight("#fff4e4", 1);
  sun.position.set(-4.5, 8.5, 1.5);
  sun.castShadow = true;
  const fine = host.clientWidth > 700 ? 2048 : 1024;
  sun.shadow.mapSize.set(fine, fine);
  sun.shadow.normalBias = 0.02;
  sun.shadow.bias = -0.0006;
  sun.shadow.radius = 2.5;
  Object.assign(sun.shadow.camera, {
    ...{ left: -5.4, right: 5.4, top: 5.4, bottom: -5.4, near: 1, far: 20 },
  });
  const floor = new Mesh(new PlaneGeometry(60, 60), new ShadowMaterial());
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(sky, sun, floor);

  // ── stones ──
  const to = new Stones();
  const now = new Stones();
  const body = new InstancedBufferGeometry();
  const shape = hexagon();
  body.setAttribute("position", new BufferAttribute(shape.spot, 3));
  body.setAttribute("normal", new BufferAttribute(shape.normal, 3));
  body.instanceCount = MANY;
  const lists = [
    each(body, "at", now.at, 4),
    each(body, "body", now.body, 2),
    each(body, "skin", now.skin, 4),
  ];
  // Lambert, not Standard: three r181 never lets go of a renderer that has drawn
  // something with Standard.
  const stones = new Mesh(body, teach(new MeshLambertMaterial()));
  stones.customDepthMaterial = teach(
    new MeshDepthMaterial({ depthPacking: RGBADepthPacking }),
  );
  stones.castShadow = stones.receiveShadow = true;
  stones.frustumCulled = false;
  scene.add(stones);

  // ── threads and dots ──
  const line = new InstancedBufferGeometry();
  line.setAttribute("position", new BufferAttribute(QUAD, 3));
  line.setIndex([0, 1, 2, 2, 1, 3]);
  const ends = [0, 1, 2].map((k) =>
    each(line, "abc"[k], new Float32Array(THREADS * 4), 4),
  );
  const size = new Vector2();
  const threads = new Mesh(
    line,
    new ShaderMaterial({
      ...{ transparent: true, depthWrite: false },
      uniforms: { size: { value: size }, unit: { value: 1 } },
      // From a to b with round ends, and never thinner than you can see.
      vertexShader: `attribute vec4 a, b, c; uniform vec2 size; uniform float unit;
varying vec2 on, reach; varying vec4 ink;
void main() {
  vec4 p = projectionMatrix * viewMatrix * vec4(a.xyz, 1.);
  vec4 q = projectionMatrix * viewMatrix * vec4(b.xyz, 1.);
  vec2 way = (q.xy / q.w - p.xy / p.w) * size;
  float far = length(way);
  vec2 u = far > .001 ? way / far : vec2(1., 0.);
  vec4 o = position.x < .5 ? p : q;
  float r = a.w * .5 * unit / o.w;
  ink = vec4(c.rgb, b.w * min(1., r / .6));
  r = max(r, .6) + 1.;
  float end = position.x * 2. - 1.;
  on = vec2(position.x * far + end * r, position.y * r);
  reach = vec2(far, r);
  o.xy += (u * end + vec2(-u.y, u.x) * position.y) * r / size * o.w;
  gl_Position = o;
}`,
      fragmentShader: `varying vec2 on, reach; varying vec4 ink;
void main() {
  float d = length(vec2(on.x - clamp(on.x, 0., reach.x), on.y));
  float k = clamp(reach.y - d, 0., 1.);
  if (k <= 0.) discard;
  gl_FragColor = vec4(ink.rgb, ink.a * k);
  #include <colorspace_fragment>
}`,
    }),
  );
  threads.frustumCulled = false;
  threads.renderOrder = 1;
  scene.add(threads);

  // ── words ──
  const page = document.createElement("canvas");
  page.width = COLS * CELL;
  page.height = ROWS * CELL;
  const write = page.getContext("2d")!;
  write.textAlign = "center";
  write.textBaseline = "middle";
  const sheet = new CanvasTexture(page);
  sheet.colorSpace = SRGBColorSpace;
  const sign = new InstancedBufferGeometry();
  sign.setAttribute("position", new BufferAttribute(QUAD, 3));
  sign.setIndex([0, 1, 2, 2, 1, 3]);
  const where = each(sign, "at", new Float32Array(WORDS * 4), 4);
  const which = each(sign, "cell", new Float32Array(WORDS * 2), 2);
  const words = new Mesh(
    sign,
    new ShaderMaterial({
      ...{ transparent: true, depthWrite: false },
      uniforms: { sheet: { value: sheet } },
      vertexShader: `attribute vec4 at; attribute vec2 cell; varying vec2 uvs; varying float clear;
void main() {
  vec2 p = vec2(position.x - .5, position.y * .5);
  vec4 v = viewMatrix * vec4(at.xyz, 1.);
  v.xy += p * at.w * 1.35;
  v.z += .12;
  gl_Position = projectionMatrix * v;
  vec2 c = vec2(mod(cell.x, ${COLS}.), floor(cell.x / ${COLS}.));
  uvs = vec2((c.x + p.x + .5) / ${COLS}., 1. - (c.y + .5 - p.y) / ${ROWS}.);
  clear = cell.y;
}`,
      fragmentShader: `uniform sampler2D sheet; varying vec2 uvs; varying float clear;
void main() {
  gl_FragColor = texture2D(sheet, uvs);
  gl_FragColor.a *= clear;
  if (gl_FragColor.a < .02) discard;
  #include <colorspace_fragment>
}`,
    }),
  );
  words.frustumCulled = false;
  words.renderOrder = 2;
  scene.add(words);
  const written: string[] = [];
  let fresh = false;

  let drawn = 0;
  let said = 0;
  const view = { yaw: 0, tilt: 52 * DEG, zoom: 1 };
  const goal = { ...view };
  const pen: Pen = {
    line(a, b, wide, c, clear = 1) {
      if (drawn === THREADS) return;
      const k = drawn++ * 4;
      ends[0].array.set([...a, wide], k);
      ends[1].array.set([...b, clear], k);
      ends[2].array.set([c[0], c[1], c[2], 0], k);
    },
    dot(a, wide, c) {
      pen.line(a, a, wide, c);
    },
    word(a, text, tall, c, side) {
      if (said === WORDS) return;
      const k = said++;
      const key = `${text} ${c}`;
      if (written[k] !== key) {
        written[k] = key;
        fresh = true;
        const [x, y] = [(k % COLS) * CELL, Math.floor(k / COLS) * CELL];
        write.clearRect(x, y, CELL, CELL);
        const large =
          text.length < 3 || /\p{Extended_Pictographic}/u.test(text);
        write.font = `700 ${large ? 54 : 25}px system-ui, sans-serif`;
        write.fillStyle = new Color(c[0], c[1], c[2]).getStyle();
        write.fillText(text, x + CELL / 2, y + CELL * 0.53);
      }
      // What only the side can show is gone when you look from above.
      const clear = side ? clamp((75 * DEG - view.tilt) / 0.4, 0, 0.8) : 1;
      where.array.set([a[0], a[1], a[2], tall], k * 4);
      which.array.set([k, clear], k * 2);
    },
  };

  // ── the picture ──
  let figure: Figure | null = null;
  let values: number[] = [];
  let since = 0;
  let moves = true;
  let room: Room = { top: 0, right: 0, bottom: 0, left: 0 };
  const look = new Vector3();

  /** Every stone goes to its place. Says if somebody is still on the way. */
  function settle(dt: number) {
    const part = Math.min(1, since / 1.2) ** 2;
    const quick = 3.4 + ((figure?.quick ?? 10) - 3.4) * part;
    let most = 0;
    for (let i = 0; i < MANY; i++) {
      // Not all at once: everybody is as quick as they are.
      const own = quick * (part < 1 ? 0.65 + ((i * 7919) % 100) / 130 : 1);
      const k = 1 - Math.exp(-dt * own);
      for (let n = i * 4; n < i * 4 + 4; n++) {
        const d = to.at[n] - now.at[n];
        now.at[n] += d * k;
        now.skin[n] += (to.skin[n] - now.skin[n]) * k;
        if (d > most) most = d;
        else if (-d > most) most = -d;
      }
      // After a sixth of a turn, a hexagon looks the same again.
      let turn = to.body[i * 2] - now.body[i * 2];
      turn -= Math.round(turn / (Math.PI / 3)) * (Math.PI / 3);
      now.body[i * 2] += turn * k;
      now.body[i * 2 + 1] += (to.body[i * 2 + 1] - now.body[i * 2 + 1]) * k;
    }
    return most > 0.0008;
  }
  function place() {
    const { clientWidth: w, clientHeight: h } = host;
    const wide = w - room.left - room.right;
    const high = h - room.top - room.bottom;
    // The ground is 7 wide, and what stands on it is 4 high.
    const unit = Math.min(wide / 7.5, high / 7.3) * view.zoom;
    // From above, the lens gets so long that only x and y are left.
    const steep = clamp((view.tilt / DEG - 58) / 30, 0, 1);
    camera.fov = 24 - 21 * steep * steep * (3 - 2 * steep);
    const focal = h / 2 / Math.tan((camera.fov / 2) * DEG);
    const far = focal / unit;
    const side = Math.cos(view.tilt);
    look.set(0, 0.5 + 1.35 * side, 0);
    camera.position.set(
      look.x + far * side * Math.sin(view.yaw),
      look.y + far * Math.sin(view.tilt),
      look.z + far * side * Math.cos(view.yaw),
    );
    // From straight above, up is where north is.
    camera.up.set(-Math.sin(view.yaw), side, -Math.cos(view.yaw));
    camera.lookAt(look);
    camera.near = Math.max(0.5, far - 14);
    camera.far = far + 40;
    camera.aspect = w / h;
    const [x, y] = [room.right - room.left, room.bottom - room.top];
    camera.setViewOffset(w, h, x / 2, y / 2, w, h);
    const dots = renderer.getPixelRatio();
    size.set((w * dots) / 2, (h * dots) / 2);
    (threads.material as ShaderMaterial).uniforms.unit.value = focal * dots;
  }

  let frame = 0;
  let before = 0;
  /** How reach the pictures took lately. Too reach: fewer dots. */
  let slow = 0;
  function draw(t: number) {
    frame = 0;
    const dt = Math.min(0.05, Math.max(0.001, (t - before) / 1000));
    if (before && t - before < 400) {
      slow += ((t - before > 24 ? 1 : 0) - slow) * 0.04;
      const dots = renderer.getPixelRatio();
      if (slow > 0.7 && dots > 1) {
        renderer.setPixelRatio(Math.max(1, dots - 0.5));
        slow = 0;
      }
    }
    before = t;
    const more = step(dt);
    since += dt;
    const k = 1 - Math.exp(-dt * 7);
    let turning = false;
    for (const n of ["yaw", "tilt", "zoom"] as const) {
      const d = goal[n] - view[n];
      view[n] += d * k;
      if (Math.abs(d) > 0.0006) turning = true;
    }
    if (moves) {
      moves = settle(dt);
      lists.forEach((l) => (l.needsUpdate = true));
      renderer.shadowMap.needsUpdate = true;
    }
    drawn = said = 0;
    figure?.draw(values, now, pen, inks);
    line.instanceCount = drawn;
    sign.instanceCount = said;
    threads.visible = drawn > 0;
    words.visible = said > 0;
    ends.forEach((a) => {
      a.clearUpdateRanges();
      a.addUpdateRange(0, drawn * 4);
      a.needsUpdate = true;
    });
    where.needsUpdate = which.needsUpdate = true;
    if (fresh) sheet.needsUpdate = true;
    fresh = false;
    place();
    renderer.render(scene, camera);
    if (more || moves || turning || since < 1.3) wake();
    else before = 0;
  }
  const wake = () => {
    frame ||= requestAnimationFrame(draw);
  };
  function shine() {
    const night = inks === NIGHT;
    sky.intensity = night ? 1.9 : 1.75;
    sun.intensity = night ? 2.1 : 1.95;
    (floor.material as ShadowMaterial).opacity = night ? 0.5 : 0.16;
  }
  shine();
  const fit = new ResizeObserver(() => {
    renderer.setSize(host.clientWidth, host.clientHeight);
    wake();
  });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  fit.observe(host);
  // In the beginning there is only the ground.
  now.ground(inks);

  return {
    canvas,
    wake,
    /** Another figure, or another number in it. */
    show(f: Figure, v: number[]) {
      if (f !== figure) {
        since = 0;
        if (figure) goal.zoom = 1;
        goal.yaw = Math.round(goal.yaw / (Math.PI * 2)) * Math.PI * 2;
      }
      figure = f;
      values = v;
      f.lay(v, to, inks);
      moves = true;
      wake();
    },
    /** Glides to where you look from above, or from the side. */
    tilt(deg: number) {
      goal.tilt = deg * DEG;
      wake();
    },
    look(dx: number, dy: number) {
      goal.yaw = view.yaw -= dx * 0.008;
      goal.tilt = view.tilt = clamp(view.tilt + dy * 0.007, 6 * DEG, 90 * DEG);
      wake();
    },
    zoom(by: number) {
      goal.zoom = view.zoom = clamp(view.zoom * by, 0.7, 4);
      wake();
    },
    get tilted() {
      return goal.tilt / DEG;
    },
    /** The part that nothing lies over. */
    leave(next: Room) {
      room = next;
      wake();
    },
    night(on: boolean) {
      inks = on ? NIGHT : DAY;
      shine();
      if (figure) this.show(figure, values);
    },
    /** Gives everything back to the browser. */
    free() {
      cancelAnimationFrame(frame);
      fit.disconnect();
      scene.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        (o.geometry as BufferGeometry).dispose();
        (o.material as Material).dispose();
        o.customDepthMaterial?.dispose();
      });
      sheet.dispose();
      sun.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
export type Stage = ReturnType<typeof createStage>;
export type { Spot };
