import * as THREE from "three";
import { PLACES } from "./places";

export interface CarPose {
  x: number;
  z: number;
  heading: number;
}
export const START: CarPose = { x: 11, z: 11, heading: Math.PI / 4 };

const LAND_EDGE = 57;
const SEA_EDGE = 120;
const REACH = 7.5;

/** A small convertible. On water it puts on a swim ring and keeps going. */
export class Car {
  group = new THREE.Group();
  speed = 0;
  private wheels: THREE.Mesh[] = [];
  private ring: THREE.Mesh;
  private y = 0;
  private lean = 0;

  constructor(
    public pose: CarPose,
    mat: (color: string, extra?: object) => THREE.Material,
  ) {
    const add = (
      g: THREE.BufferGeometry,
      m: THREE.Material,
      x: number,
      y: number,
      z: number,
    ) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      this.group.add(mesh);
      return mesh;
    };
    const box = (w: number, h: number, d: number) =>
      new THREE.BoxGeometry(w, h, d);
    const red = mat("#ff3d5a");
    const dark = mat("#29304a");
    const glow = mat("#fff0c2", { emissive: "#ffd27a", emissiveIntensity: 2 });
    add(box(1.7, 0.5, 3.6), red, 0, 0.65, 0);
    add(box(1.6, 0.3, 1.2), red, 0, 1, 1.05);
    add(box(1.6, 0.3, 0.7), red, 0, 1, -1.4);
    add(box(1.3, 0.25, 1.3), mat("#f6e7cf"), 0, 0.95, -0.3);
    add(box(1.5, 0.5, 0.08), mat("#9fd6e8"), 0, 1.3, 0.45).rotation.x = -0.4;
    for (const x of [-0.6, 0.6]) {
      add(box(0.35, 0.2, 0.1), glow, x, 0.75, 1.82);
      add(
        box(0.35, 0.16, 0.1),
        mat("#ff2030", { emissive: "#ff2030" }),
        x,
        0.75,
        -1.82,
      );
    }
    const wheel = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 12).rotateZ(
      Math.PI / 2,
    );
    for (const x of [-0.85, 0.85])
      for (const z of [-1.15, 1.15])
        this.wheels.push(add(wheel, dark, x, 0.42, z));
    this.ring = add(
      new THREE.TorusGeometry(1.75, 0.42, 8, 20)
        .rotateX(Math.PI / 2)
        .scale(1, 1, 1.25),
      mat("#ffb13d"),
      0,
      0.55,
      0,
    );
    const shade = add(
      new THREE.CircleGeometry(1.7, 16)
        .rotateX(-Math.PI / 2)
        .scale(0.8, 1, 1.35),
      new THREE.MeshBasicMaterial({
        color: "#101830",
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      }),
      0,
      0.16,
      0,
    );
    shade.renderOrder = 1;
    this.place();
  }

  get afloat() {
    return Math.hypot(this.pose.x, this.pose.z) > LAND_EDGE;
  }

  /** The place whose door the car is at. */
  get near() {
    return PLACES.find(
      (p) => Math.hypot(p.x - this.pose.x, p.z - this.pose.z) < REACH,
    )?.slug;
  }

  step(
    dt: number,
    gas: number,
    steer: number,
    onRoad: boolean,
    trams: THREE.Object3D[],
  ) {
    const p = this.pose;
    const top = this.afloat ? 11 : onRoad ? 23 : 14;
    const target = gas * (gas < 0 ? top * 0.45 : top);
    const grip = Math.sign(target) === Math.sign(this.speed) ? 1.3 : 2.6;
    this.speed += (target - this.speed) * Math.min(1, dt * grip);
    // Turning eases in with speed, so the car never spins on the spot.
    const bite = THREE.MathUtils.clamp(this.speed / 6, -1, 1);
    p.heading -= steer * bite * dt * 2.1;
    p.x += Math.sin(p.heading) * this.speed * dt;
    p.z += Math.cos(p.heading) * this.speed * dt;
    this.lean += (steer * bite * 0.09 - this.lean) * Math.min(1, dt * 8);

    const bump = (x: number, z: number, r: number) => {
      const dx = p.x - x;
      const dz = p.z - z;
      const d = Math.hypot(dx, dz) || 0.01;
      if (d >= r) return;
      p.x = x + (dx / d) * r;
      p.z = z + (dz / d) * r;
      // Slide along walls, stop when hitting them head on.
      const into = -(dx * Math.sin(p.heading) + dz * Math.cos(p.heading)) / d;
      if (into * Math.sign(this.speed) > 0.5) this.speed *= 1 - dt * 8;
    };
    bump(0, 0, 3.4);
    PLACES.forEach((q) => bump(q.x, q.z, 4.6));
    trams.forEach((t) => bump(t.position.x, t.position.z, 2.9));
    const r = Math.hypot(p.x, p.z);
    if (r > SEA_EDGE) {
      p.x *= SEA_EDGE / r;
      p.z *= SEA_EDGE / r;
    }
    this.place(dt);
  }

  private place(dt = 1) {
    const { x, z, heading } = this.pose;
    const floor = this.afloat
      ? -2.1 + Math.sin(performance.now() / 450) * 0.12
      : 0.05;
    this.y += (floor - this.y) * Math.min(1, dt * 7);
    this.group.position.set(x, this.y, z);
    this.group.rotation.set(0, heading, this.lean);
    this.wheels.forEach((w) => {
      w.visible = !this.afloat;
      w.rotation.x += (this.speed * dt) / 0.42;
    });
    this.ring.visible = this.afloat;
  }
}
