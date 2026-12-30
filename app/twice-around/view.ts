import * as THREE from "three";
import {
  BLOCK,
  HEX,
  PILLAR,
  type Sim,
  TILES,
  WALL,
  randomFrom,
  wrap,
} from "./sim";

/**
 * Draws a room that winds around its pillar more than once.
 *
 * Light travels straight and cannot pass through the pillar, so from any point
 * you can see exactly half a turn to the left and half a turn to the right.
 * Each pixel therefore works out its own angle around the pillar and is thrown
 * away when it is further than that. The edge always falls behind the pillar,
 * where nobody can see it. No portals and no second camera are needed.
 */
// White rooms; the only colour is light, and it tells you which world this is.
const PALETTE = ["#0a9dff", "#ff7a00", "#12b76a", "#8a4dff"];
const HEIGHT = 4.4;

type Base = { value: number };

export class View {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(72, 1, 0.05, 60);
  private lamp = new THREE.PointLight("#ffffff", 3.2, 0, 1.1);
  private theta = { value: 0 };
  private period = { value: 0 };
  private room = new THREE.Group();
  private hunterAt: Base = { value: 0 };
  private hunter = new THREE.Group();
  private shards: THREE.Mesh[] = [];
  private eye!: THREE.MeshBasicMaterial;
  private lights: THREE.Group[] = [];
  private lids: THREE.Mesh[] = [];
  private sockets: THREE.MeshBasicMaterial[] = [];
  private bob = 0;
  private swing = 0;
  private opened = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private calm: boolean,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.scene.background = new THREE.Color("#dfe4ea");
    this.scene.fog = new THREE.FogExp2("#dfe4ea", 0.022);
    this.scene.add(new THREE.HemisphereLight("#ffffff", "#dde2e8", 2.75));
    this.scene.add(this.lamp, this.room);
    this.camera.rotation.order = "YXZ";
  }

  /**
   * `base` is the angle the object sits at. Things that look the same in every
   * world pass the viewer's own angle and are drawn once.
   */
  private wind<M extends THREE.Material>(m: M, base: Base, tint = 0): M {
    const palette = PALETTE.map((c) => new THREE.Color(c));
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        uTheta: this.theta,
        uPeriod: this.period,
        uBase: base,
        uTint: { value: tint },
        uPalette: { value: palette },
      });
      shader.vertexShader = shader.vertexShader
        .replace("void main() {", "varying vec3 vRoom;\nvoid main() {")
        .replace(
          "#include <project_vertex>",
          `#include <project_vertex>
          vec4 room = vec4(transformed, 1.);
          #ifdef USE_INSTANCING
            room = instanceMatrix * room;
          #endif
          vRoom = (modelMatrix * room).xyz;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "void main() {",
          `varying vec3 vRoom;
          uniform float uTheta, uPeriod, uBase, uTint;
          uniform vec3 uPalette[4];
          float near0(float a, float p) { return a - p * floor(a / p + .5); }
          void main() {
            float phi = uBase + near0(atan(vRoom.z, vRoom.x) - uBase, 6.2831853);
            if (abs(near0(phi - uTheta, uPeriod)) > 3.1415927) discard;`,
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          if (uTint > 0.) {
            float turns = uPeriod / 6.2831853;
            float at = mod(phi - .6, uPeriod) / 6.2831853;
            int i = int(at);
            int j = int(mod(float(i) + 1., turns));
            // One colour hands over to the next through white, never through mud.
            float f = smoothstep(.55, 1., fract(at));
            vec3 hue = f < .5 ? mix(uPalette[i], vec3(.8), f * 2.) : mix(vec3(.8), uPalette[j], f * 2. - 1.);
            diffuseColor.rgb *= mix(vec3(1.), hue * 1.25, uTint);
          }`,
        );
    };
    return m;
  }

  private solid(color: string, base: Base, tint = 0) {
    return this.wind(
      new THREE.MeshLambertMaterial({ color, flatShading: true }),
      base,
      tint,
    );
  }

  private glow(color: string, base: Base, opacity = 1, tint = 0) {
    return this.wind(
      new THREE.MeshBasicMaterial({
        color,
        transparent: opacity < 1,
        opacity,
        depthWrite: opacity === 1,
      }),
      base,
      tint,
    );
  }

  private add(
    g: THREE.BufferGeometry,
    m: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    parent: THREE.Object3D = this.room,
  ) {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    // Everything is within a few metres; culling by the wrong world is worse.
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  }

  load(sim: Sim) {
    this.empty(this.room);
    this.period.value = sim.period;
    this.lights = [];
    this.lids = [];
    this.sockets = [];
    this.shards = [];
    this.opened = 0;
    const here = this.theta;
    const rnd = randomFrom(7);

    // ── the shell, alike in every world but for its colour ───────────────
    const tiles = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(HEX * 0.985, HEX * 0.97, 0.3, 6),
      this.solid("#d3d8df", here, 0.1),
      TILES.length,
    );
    const o = new THREE.Object3D();
    TILES.forEach((t, i) => {
      o.position.set(t.x, -0.15 - rnd() * 0.02, t.z);
      o.updateMatrix();
      tiles.setMatrixAt(i, o.matrix);
      tiles.setColorAt(i, new THREE.Color().setScalar(0.94 + rnd() * 0.1));
    });
    tiles.frustumCulled = false;
    this.room.add(tiles);
    const dark = this.solid("#7d8794", here);
    this.add(
      new THREE.CircleGeometry(16, 6).rotateX(-Math.PI / 2),
      dark,
      0,
      -0.22,
    );
    this.add(
      new THREE.CircleGeometry(16, 6).rotateX(Math.PI / 2),
      this.solid("#eceff2", here, 0.05),
      0,
      HEIGHT,
    );
    // Ceiling: a few of the tiles are lamps.
    const lamps = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(HEX * 0.8, HEX * 0.8, 0.06, 6),
      this.glow("#ffffff", here),
      TILES.length,
    );
    TILES.forEach((t, i) => {
      o.position.set(t.x, (i + (i >> 2)) % 4 ? HEIGHT + 1 : HEIGHT - 0.02, t.z);
      o.updateMatrix();
      lamps.setMatrixAt(i, o.matrix);
    });
    lamps.frustumCulled = false;
    this.room.add(lamps);

    // Walls: loose white panels over a dark gap, between two lines of light.
    const gap = this.solid("#707b89", here);
    const strip = this.glow("#ffffff", here, 1, 1);
    const width = (WALL * 2) / Math.sqrt(3);
    const COLS = 5;
    const ROWS = [
      [0.3, 1.5],
      [1.8, 1.5],
      [3.3, 0.85],
    ];
    const panels = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 0.1),
      this.solid("#eef1f4", here, 0.07),
      6 * COLS * ROWS.length,
    );
    panels.frustumCulled = false;
    const spin = new THREE.Object3D();
    let n = 0;
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + (i * Math.PI) / 3;
      const side = new THREE.Group();
      side.position.set(Math.cos(a) * WALL, 0, Math.sin(a) * WALL);
      side.rotation.y = -Math.PI / 2 - a;
      this.room.add(side);
      this.add(
        new THREE.BoxGeometry(width + 0.4, HEIGHT, 0.4),
        gap,
        0,
        HEIGHT / 2,
        -0.2,
        side,
      );
      for (const y of [0.17, HEIGHT - 0.13])
        this.add(
          new THREE.BoxGeometry(width, 0.09, 0.05),
          strip,
          0,
          y,
          0.03,
          side,
        );
      spin.position.copy(side.position);
      spin.rotation.copy(side.rotation);
      const w = width / COLS;
      for (let c = 0; c < COLS; c++)
        for (const [y, h] of ROWS) {
          o.position.set(
            (c - (COLS - 1) / 2) * w,
            y + h / 2,
            0.03 + rnd() * 0.035,
          );
          o.scale.set(w - 0.05, h - 0.05, 1);
          o.updateMatrix();
          spin.updateMatrix();
          panels.setMatrixAt(n, o.matrix.premultiply(spin.matrix));
          panels.setColorAt(
            n++,
            new THREE.Color().setScalar(0.95 + rnd() * 0.06),
          );
        }
    }
    o.scale.set(1, 1, 1);
    this.room.add(panels);

    const white = this.solid("#f3f5f7", here, 0.05);
    const shade = (r: number, base: Base, x = 0, z = 0) =>
      this.add(
        new THREE.CircleGeometry(r, 24).rotateX(-Math.PI / 2),
        this.glow("#39424e", base, 0.16),
        x,
        0.012,
        z,
      );
    shade(PILLAR + 0.35, here);
    const pillar = new THREE.CylinderGeometry(PILLAR, PILLAR, HEIGHT, 6);
    this.add(pillar, white, 0, HEIGHT / 2);
    for (const y of [0.17, 1.8, 3.3, HEIGHT - 0.13])
      this.add(
        new THREE.CylinderGeometry(
          PILLAR + 0.02,
          PILLAR + 0.02,
          y > 1 && y < 4 ? 0.04 : 0.09,
          6,
        ),
        y > 1 && y < 4 ? gap : strip,
        0,
        y,
      );

    // ── what differs from world to world ─────────────────────────────────
    for (const b of sim.blocks) {
      const h = 2.3 + rnd() * 0.9;
      const base = { value: b.phi };
      shade(BLOCK + 0.25, base, b.x, b.z);
      this.add(
        new THREE.CylinderGeometry(BLOCK, BLOCK, h, 6),
        this.solid("#e6eaee", base, 0.06),
        b.x,
        h / 2,
        b.z,
      );
      this.add(
        new THREE.CylinderGeometry(BLOCK + 0.015, BLOCK + 0.015, 0.07, 6),
        this.glow("#ffffff", base, 1, 1),
        b.x,
        h - 0.3,
        b.z,
      );
    }
    // Somebody has been counting: each world's number, scratched on its walls.
    for (let w = 0; w < sim.worlds; w++)
      for (let i = 0; i < 6; i++) {
        if (w === 0 && i === 1) continue;
        const a = Math.PI / 6 + (i * Math.PI) / 3;
        const m = this.glow("#39424e", { value: a + w * Math.PI * 2 });
        const g = new THREE.Group();
        g.position.set(
          Math.cos(a) * (WALL - 0.17),
          2.1,
          Math.sin(a) * (WALL - 0.17),
        );
        g.rotation.y = -Math.PI / 2 - a;
        this.room.add(g);
        for (let k = 0; k <= w; k++)
          this.add(
            new THREE.BoxGeometry(0.13, 1.05, 0.04),
            m,
            (k - w / 2) * 0.42,
            0,
            0,
            g,
          ).rotation.z = 0.08 * (k % 2 ? -1 : 1);
      }
    for (const [world, l] of sim.lights.entries()) {
      const hue = PALETTE[world];

      const base = { value: l.phi };
      const g = new THREE.Group();
      g.position.set(l.x, 1.25, l.z);
      this.room.add(g);
      this.add(
        new THREE.OctahedronGeometry(0.27),
        this.glow(hue, base),
        0,
        0,
        0,
        g,
      );
      this.add(
        new THREE.IcosahedronGeometry(0.55, 2),
        this.glow(hue, base, 0.3),
        0,
        0,
        0,
        g,
      );
      this.add(
        new THREE.CylinderGeometry(0.05, 0.4, HEIGHT, 12, 1, true),
        this.glow(hue, base, 0.2),
        0,
        HEIGHT / 2 - 1.25,
        0,
        g,
      );
      this.lights.push(g);
    }

    // ── the door, in the first world only ────────────────────────────────
    const at = { value: sim.door.phi };
    const door = new THREE.Group();
    door.position.set(sim.door.x, 0, sim.door.z);
    door.rotation.y = Math.PI;
    this.room.add(door);
    const frame = this.solid("#39424e", at);
    for (const x of [-1.05, 1.05])
      this.add(new THREE.BoxGeometry(0.3, 3, 0.4), frame, x, 1.5, 0.2, door);
    this.add(new THREE.BoxGeometry(2.4, 0.35, 0.4), frame, 0, 3, 0.2, door);
    this.add(
      new THREE.BoxGeometry(1.8, 2.85, 0.02),
      this.glow("#ffffff", at),
      0,
      1.42,
      0.115,
      door,
    );
    for (const x of [-0.45, 0.45])
      this.lids.push(
        this.add(
          new THREE.BoxGeometry(0.9, 2.85, 0.12),
          this.solid("#c3cad3", at),
          x,
          1.42,
          0.2,
          door,
        ),
      );
    sim.lights.forEach((_, i) => {
      const m = this.glow("#5b6573", at);
      this.sockets.push(m);
      this.add(
        new THREE.OctahedronGeometry(0.15),
        m,
        (i - (sim.worlds - 1) / 2) * 0.5,
        3.6,
        0.12,
        door,
      );
    });

    // ── the hunter: a lantern that wants its light back ──────────────────
    this.hunter = new THREE.Group();
    this.room.add(this.hunter);
    this.eye = this.glow("#ff3b30", this.hunterAt);
    this.add(
      new THREE.SphereGeometry(0.2, 16, 12),
      this.eye,
      0,
      1.75,
      0,
      this.hunter,
    );
    this.add(
      new THREE.IcosahedronGeometry(0.5, 2),
      this.glow("#ff4d3d", this.hunterAt, 0.22),
      0,
      1.75,
      0,
      this.hunter,
    );
    const black = this.solid("#11142a", this.hunterAt);
    for (let i = 0; i < 11; i++) {
      const s = this.add(
        new THREE.OctahedronGeometry(0.3),
        black,
        0,
        0,
        0,
        this.hunter,
      );
      s.scale.set(0.55, 1.5 + (i % 3) * 0.5, 0.55);
      this.shards.push(s);
    }
  }

  /** `tour` shows the title view: an endless walk around the pillar. */
  draw(sim: Sim, pitch: number, dt: number, moving: number, tour?: number) {
    const now = performance.now() / 1000;
    const p = sim.player;
    if (tour === undefined) {
      this.bob += moving * dt * 7;
      const up = this.calm
        ? 0
        : Math.sin(this.bob) * 0.035 * Math.min(1, moving);
      this.camera.position.set(p.x, 1.62 + up, p.z);
      this.camera.rotation.set(pitch, sim.yaw, 0);
      this.theta.value = p.phi;
    } else {
      const r = 6.2;
      const phi = Math.PI / 2 + tour;
      this.camera.position.set(Math.cos(phi) * r, 2.1, Math.sin(phi) * r);
      this.camera.lookAt(0, 1.7, 0);
      this.theta.value = wrap(phi, this.period.value);
    }
    this.lamp.position.copy(this.camera.position).y += 0.9;

    this.lights.forEach((g, i) => {
      g.visible = !sim.lights[i].taken;
      g.children[0].rotation.y = now;
      g.position.y = 1.25 + (this.calm ? 0 : Math.sin(now * 1.6 + i) * 0.08);
    });
    const lit = sim.lights.length - sim.left;
    this.sockets.forEach((m, i) =>
      m.color.set(i < lit ? PALETTE[i] : "#5b6573"),
    );
    this.opened += ((sim.open ? 1 : 0) - this.opened) * Math.min(1, dt * 1.6);
    this.lids.forEach((d, i) => {
      d.scale.x = 1 - this.opened * 0.92;
      d.position.x = (i ? 1 : -1) * (0.45 + this.opened * 0.42);
    });

    const h = sim.hunter;
    this.hunterAt.value = h.phi;
    this.hunter.position.set(h.x, 0, h.z);
    const awake = sim.mood !== "asleep";
    this.swing += dt * (sim.mood === "hunt" ? 5 : awake ? 2 : 0.3);
    const wide = awake ? 0.42 : 0.26;
    this.shards.forEach((s, i) => {
      const a = this.swing * (i % 2 ? 0.6 : -0.45) + i * 2.4;
      const r = wide * (0.7 + (i % 4) * 0.22);
      const y = awake ? 0.5 + (i / 10) * 1.9 : 0.35 + (i / 10) * 1.2;
      s.position.set(
        Math.cos(a) * r,
        y + Math.sin(this.swing + i) * 0.06,
        Math.sin(a) * r,
      );
      s.rotation.y = a;
    });
    this.hunter.children[0].visible = this.hunter.children[1].visible = awake;
    this.eye.color.set(sim.mood === "hunt" ? "#ff1f1f" : "#ff7a00");
    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 84 : 72;
    this.camera.updateProjectionMatrix();
  }

  private empty(root: THREE.Object3D) {
    root.traverse((x) => {
      if (!(x instanceof THREE.Mesh)) return;
      x.geometry.dispose();
      (x.material as THREE.Material).dispose();
      if (x instanceof THREE.InstancedMesh) x.dispose();
    });
    root.clear();
  }

  dispose() {
    this.empty(this.room);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
