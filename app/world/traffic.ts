import * as THREE from "three";
import { DEPOT, type Hex, SPACING, center, neighbors, route } from "./roads";
import { PLACES } from "./places";

type Mat = (color: string, extra?: object) => THREE.Material;

const place = new Map(PLACES.map((p) => [p.slug, p]));
const o = new THREE.Object3D();

/** Draws the roads: a round hub per tile, joined by strips. */
export class RoadView {
  private hubs: THREE.InstancedMesh;
  private strips: THREE.InstancedMesh;
  private dashes: THREE.InstancedMesh;

  constructor(scene: THREE.Scene, mat: Mat) {
    const make = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => {
      const mesh = new THREE.InstancedMesh(g, m, n);
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    };
    const tar = mat("#4a4560");
    this.hubs = make(
      new THREE.CylinderGeometry(1.15, 1.15, 0.12, 14),
      tar,
      1000,
    );
    this.strips = make(new THREE.BoxGeometry(2.3, 0.11, 1), tar, 3000);
    this.dashes = make(
      new THREE.BoxGeometry(0.14, 0.02, 0.8),
      mat("#ffd58c", { emissive: "#ffb13d", emissiveIntensity: 0.4 }),
      3000,
    );
  }

  draw(roads: Set<Hex>, doors: Map<string, Hex>) {
    let hubs = 0;
    let strips = 0;
    const strip = (x1: number, z1: number, x2: number, z2: number) => {
      o.position.set((x1 + x2) / 2, 0.07, (z1 + z2) / 2);
      o.rotation.set(0, Math.atan2(x2 - x1, z2 - z1), 0);
      o.scale.set(1, 1, Math.hypot(x2 - x1, z2 - z1));
      o.updateMatrix();
      this.strips.setMatrixAt(strips, o.matrix);
      o.scale.setScalar(1);
      o.position.y = 0.14;
      o.updateMatrix();
      this.dashes.setMatrixAt(strips++, o.matrix);
    };
    roads.forEach((h) => {
      const [x, z] = center(h);
      o.position.set(x, 0.07, z);
      o.rotation.set(0, 0, 0);
      o.scale.setScalar(1);
      o.updateMatrix();
      this.hubs.setMatrixAt(hubs++, o.matrix);
      // Half the directions, so each pair is joined once.
      neighbors(h)
        .slice(0, 3)
        .filter((n) => roads.has(n))
        .forEach((n) => strip(x, z, ...center(n)));
    });
    doors.forEach((h, slug) => {
      const p = place.get(slug)!;
      strip(...center(h), p.x, p.z);
    });
    this.hubs.count = hubs;
    this.strips.count = this.dashes.count = strips;
    [this.hubs, this.strips, this.dashes].forEach(
      (m) => (m.instanceMatrix.needsUpdate = true),
    );
  }
}

interface Van {
  group: THREE.Group;
  lantern: THREE.Object3D;
  at: Hex;
  next: Hex | null;
  /** Progress from `at` to `next`, 0 to 1. */
  u: number;
  /** Where it is taking its light; null means going home. */
  to: string | null;
  wait: number;
}

/** Vans that carry light from the lighthouse to every place they can reach. */
export class Traffic {
  private vans: Van[];
  private last = new Map<string, number>();
  private clock = 0;
  private doors = new Map<string, Hex>();

  constructor(
    scene: THREE.Scene,
    mat: Mat,
    private roads: () => Set<Hex>,
    private isLit: (slug: string) => boolean,
    private deliver: (slug: string) => void,
  ) {
    const paint = [mat("#f6e7cf"), mat("#1fa99a"), mat("#ff7fb0")];
    const dark = mat("#29304a");
    const glow = mat("#ffe9b0", { emissive: "#ffb13d", emissiveIntensity: 2 });
    const body = new THREE.BoxGeometry(1, 0.8, 1.7);
    const cab = new THREE.BoxGeometry(0.95, 0.55, 0.5);
    const ball = new THREE.IcosahedronGeometry(0.42, 1);
    const depot = Array.from(DEPOT);
    this.vans = Array.from({ length: 9 }, (_, i) => {
      const group = new THREE.Group();
      const b = new THREE.Mesh(body, paint[i % 3]);
      b.position.set(0, 0.7, -0.2);
      const c = new THREE.Mesh(cab, dark);
      c.position.set(0, 0.6, 0.85);
      const lantern = new THREE.Mesh(ball, glow);
      lantern.position.set(0, 1.5, -0.2);
      group.add(b, c, lantern);
      scene.add(group);
      return {
        group,
        lantern,
        at: depot[i % depot.length],
        next: null,
        u: 0,
        to: null,
        wait: i * 0.9,
      };
    });
  }

  roadsChanged(doors: Map<string, Hex>) {
    this.doors = doors;
  }

  /** Unlit places first, then whichever has waited longest. */
  private pickJob(): string | null {
    const taken = new Set(this.vans.map((v) => v.to));
    const age = (s: string) =>
      (this.isLit(s) ? 0 : -1e6) + (this.last.get(s) ?? -1);
    const free = Array.from(this.doors.keys()).filter((s) => !taken.has(s));
    return free.sort((a, b) => age(a) - age(b))[0] ?? null;
  }

  private plan(van: Van) {
    const busy = new Map<Hex, number>();
    this.vans.forEach((v) => {
      if (v === van) return;
      const h = v.next ?? v.at;
      busy.set(h, (busy.get(h) ?? 0) + 1);
    });
    const goals =
      van.to === null
        ? DEPOT
        : this.doors.has(van.to)
          ? [this.doors.get(van.to)!]
          : [];
    // Planned again at every tile, so edits and jams reroute vans at once.
    return route(
      this.roads(),
      van.at,
      goals,
      (h) => 1 + 2 * (busy.get(h) ?? 0),
    );
  }

  step(dt: number) {
    this.clock += dt;
    const roads = this.roads();
    for (const van of this.vans) {
      if (van.wait > 0) van.wait -= dt;
      else if (van.next === null) this.decide(van, roads);
      else {
        van.u += (dt * 7) / SPACING;
        if (van.u >= 1) {
          van.at = van.next;
          van.next = null;
          van.u = 0;
          this.decide(van, roads);
        }
      }
      this.draw(van, dt);
    }
  }

  private decide(van: Van, roads: Set<Hex>) {
    if (!roads.has(van.at)) return this.sendHome(van);
    if (van.to === null && DEPOT.has(van.at)) {
      van.to = this.pickJob();
      if (van.to === null) {
        van.wait = 1;
        return;
      }
      this.last.set(van.to, this.clock);
    }
    if (van.to !== null && this.doors.get(van.to) === van.at) {
      this.deliver(van.to);
      van.to = null;
      van.wait = 0.7;
      return;
    }
    const path = this.plan(van);
    if (path && path.length > 1) van.next = path[1];
    else if (van.to !== null) van.to = null;
    else this.sendHome(van);
  }

  /** Its road was taken away, so it starts again from the lighthouse. */
  private sendHome(van: Van) {
    van.at = Array.from(DEPOT)[this.vans.indexOf(van) % DEPOT.size];
    van.next = null;
    van.to = null;
    van.u = 0;
    van.wait = 1;
    van.group.position.set(...this.spot(van.at));
  }

  private spot(h: Hex): [number, number, number] {
    const [x, z] = center(h);
    return [x, 0.1, z];
  }

  private draw(van: Van, dt: number) {
    const [x, y, z] = this.spot(van.at);
    const g = van.group;
    van.lantern.visible = van.to !== null;
    if (van.next === null) {
      if (!g.position.x && !g.position.z) g.position.set(x, y, z);
      return;
    }
    const [nx, , nz] = this.spot(van.next);
    const a = Math.atan2(nx - x, nz - z);
    // Keep right, so vans going both ways pass each other.
    const tx = x + (nx - x) * van.u - Math.cos(a) * 0.5;
    const tz = z + (nz - z) * van.u + Math.sin(a) * 0.5;
    const k = Math.min(1, dt * 9);
    g.position.x += (tx - g.position.x) * k;
    g.position.z += (tz - g.position.z) * k;
    g.position.y = y;
    const turn = a - g.rotation.y;
    g.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
  }
}

/** Fireworks for the moment every place is connected. */
export class Fireworks {
  private points: THREE.Points;
  private from: Float32Array;
  private speed: Float32Array;
  private age = Infinity;
  private readonly n = 900;

  constructor(scene: THREE.Scene) {
    const g = new THREE.BufferGeometry();
    this.from = new Float32Array(this.n * 3);
    this.speed = new Float32Array(this.n * 3);
    const colors = new Float32Array(this.n * 3);
    const palette = ["#ffd27a", "#ff6b57", "#ff7fb0", "#4fe0cf", "#fff4e2"].map(
      (c) => new THREE.Color(c),
    );
    for (let i = 0; i < this.n; i++) {
      const burst = Math.floor(i / 150);
      const a = burst * 1.05;
      const dir = new THREE.Vector3().randomDirection().multiplyScalar(13);
      this.from.set(
        [Math.cos(a) * 26, 34 + (burst % 3) * 6, Math.sin(a) * 26],
        i * 3,
      );
      this.speed.set(dir.toArray(), i * 3);
      palette[burst % 5].toArray(colors, i * 3);
    }
    g.setAttribute("position", new THREE.BufferAttribute(this.from.slice(), 3));
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.points = new THREE.Points(
      g,
      new THREE.PointsMaterial({
        size: 0.9,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    this.points.visible = false;
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  start() {
    this.age = 0;
  }

  step(dt: number) {
    this.age += dt;
    this.points.visible = this.age < 9;
    if (!this.points.visible) return;
    const pos = this.points.geometry.attributes.position;
    for (let i = 0; i < this.n; i++) {
      // Six bursts, one after the other, twice.
      const t = Math.max(0, (this.age % 4.5) - Math.floor(i / 150) * 0.4);
      const s = 1 - Math.exp(-t * 1.8);
      pos.setXYZ(
        i,
        this.from[i * 3] + this.speed[i * 3] * s,
        t === 0
          ? -50
          : this.from[i * 3 + 1] + this.speed[i * 3 + 1] * s - t * t * 1.6,
        this.from[i * 3 + 2] + this.speed[i * 3 + 2] * s,
      );
    }
    pos.needsUpdate = true;
    (this.points.material as THREE.PointsMaterial).opacity =
      1 - (this.age % 4.5) / 4.5;
  }
}
