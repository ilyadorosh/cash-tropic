"use client";

import { useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { makeBuilding, setLit, type Building } from "./buildings";
import { Car, type CarPose } from "./car";
import { PLACES } from "./places";
import {
  DEPOT,
  type Hex,
  LAND,
  center,
  hexAt,
  line,
  loadRoads,
  neighbors,
  saveRoads,
  served,
  tileCount,
} from "./roads";
import { Fireworks, RoadView, Traffic } from "./traffic";
import styles from "./world.module.scss";

export type Mode = "look" | "drive" | "build";

/** What the toolbar can ask of the island while it is on screen. */
export interface IslandActions {
  undo(): void;
  clear(): void;
}

interface IslandProps {
  mode: Mode;
  onMode(mode: Mode): void;
  /** Kept by the parent, so the car waits where it was left. */
  pose: CarPose;
  onNear(slug?: string): void;
  onLight(slug: string): void;
  onRoads(tiles: number, connected: number): void;
  actions: { current: IslandActions | null };
  lit: Set<string>;
  /** Place the visitor just left; the camera starts there and pulls back. */
  from?: string;
  onEnter(slug: string): void;
  onThanks(): void;
  onFail(): void;
}

const HOME = new THREE.Vector3(0, 32, 100);
const PLAN_VIEW = new THREE.Vector3(0, 125, 45);
const KEYS: Record<string, [number, number]> = {
  KeyW: [1, 0],
  ArrowUp: [1, 0],
  KeyS: [-1, 0],
  ArrowDown: [-1, 0],
  KeyA: [0, -1],
  ArrowLeft: [0, -1],
  KeyD: [0, 1],
  ArrowRight: [0, 1],
};
const ease = (u: number) => u * u * (3 - 2 * u);

/**
 * Draws the island. Everything it allocates is released on unmount, so the
 * place being visited has the machine to itself.
 */
export default function Island(props: IslandProps) {
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const nub = useRef<HTMLDivElement>(null);
  const cb = useRef(props);
  cb.current = props;

  // A layout effect cleans up while the canvas is still in the page, where
  // OrbitControls can still find the document listener it has to remove.
  useLayoutEffect(() => {
    const el = host.current!;
    const labelEls = Array.from(
      labels.current!.querySelectorAll<HTMLButtonElement>("button"),
    );
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      cb.current.onFail();
      return;
    }
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.4;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog("#f58061", 150, 420);
    const camera = new THREE.PerspectiveCamera(38, 1, 1, 900);

    // ── light ──────────────────────────────────────────────────────────────
    scene.add(new THREE.HemisphereLight("#9fb0ff", "#5a3b4a", 1.5));
    const sun = new THREE.DirectionalLight("#ff9d6e", 2.6);
    sun.position.set(-70, 42, -50);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.08;
    Object.assign(sun.shadow.camera, {
      left: -66,
      right: 66,
      top: 66,
      bottom: -66,
      near: 1,
      far: 220,
    });
    scene.add(sun);

    // ── sky and sea ────────────────────────────────────────────────────────
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(600, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        vertexShader:
          "varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
        fragmentShader: `varying vec3 p;
          float star(vec3 d){ vec3 c = floor(d*190.); return step(.9985, fract(sin(dot(c, vec3(12.98,78.23,37.72)))*43758.5)); }
          void main(){
            float h = p.y;
            vec3 low = vec3(.96,.50,.38), mid = vec3(.42,.27,.48), top = vec3(.07,.09,.21);
            vec3 c = mix(low, mid, smoothstep(-.02,.22,h));
            c = mix(c, top, smoothstep(.16,.62,h));
            c += star(p) * smoothstep(.18,.5,h) * .8;
            gl_FragColor = vec4(c,1.);
          }`,
      }),
    );
    scene.add(sky);
    // Lambert, not Standard: three r181 registers every renderer on a shared
    // Standard lookup texture and never lets go, which leaks one per visit.
    const mat = (color: string, extra = {}) =>
      new THREE.MeshLambertMaterial({
        color,
        flatShading: true,
        ...extra,
      });
    const put = (
      g: THREE.BufferGeometry,
      m: THREE.Material,
      x = 0,
      y = 0,
      z = 0,
    ) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      scene.add(mesh);
      return mesh;
    };
    const sea = put(
      new THREE.CircleGeometry(600, 48),
      new THREE.MeshBasicMaterial({ color: "#2f6f86", toneMapped: false }),
      0,
      -2.2,
    );
    sea.rotation.x = -Math.PI / 2;

    // ── ground, railway ─────────────────────────────────────────────
    put(new THREE.CylinderGeometry(57, 60, 2, 40), mat("#e2bd8f"), 0, -1.7);
    // The top is cut into small pieces: a camera standing on 54 m triangles
    // loses them to rounding on some graphics chips.
    const grass = mat("#5d9a6c");
    put(new THREE.CylinderGeometry(54, 56, 2, 40, 1, true), grass, 0, -1);
    put(new THREE.RingGeometry(0, 54, 40, 14).rotateX(-Math.PI / 2), grass);
    const paving = mat("#d9c3a3");
    const flat = (
      inner: number,
      outer: number,
      m: THREE.Material,
      y: number,
    ) => {
      const r = put(new THREE.RingGeometry(inner, outer, 72), m, 0, y);
      r.rotation.x = -Math.PI / 2;
    };
    flat(0, 5.4, paving, 0.04);
    flat(18.6, 21.4, mat("#8a7a6d"), 0.04);
    const rail = mat("#29304a");
    flat(19.35, 19.55, rail, 0.09);
    flat(20.45, 20.65, rail, 0.09);
    const tramPaint = [mat("#ff6b57"), mat("#f6e7cf"), mat("#ff6b57")];
    const glass = mat("#ffd58c", {
      emissive: "#ffc46b",
      emissiveIntensity: 1.1,
    });
    const tram = tramPaint.map((paint) => {
      const car = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.7, 4), paint);
      const windows = new THREE.Mesh(
        new THREE.BoxGeometry(1.76, 0.6, 3.3),
        glass,
      );
      body.position.y = 1.25;
      windows.position.y = 1.5;
      body.castShadow = false;
      car.add(body, windows);
      scene.add(car);
      return car;
    });

    // ── lighthouse of thanks ───────────────────────────────────────────────
    const lighthouse = new THREE.Group();
    const stripe = [mat("#f6e7cf"), mat("#ff6b57")];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(2.1 - i * 0.2, 2.3 - i * 0.2, 2.2, 14),
        stripe[i % 2],
      );
      m.position.y = 1.1 + i * 2.2;
      m.castShadow = true;
      lighthouse.add(m);
    }
    const lampMat = mat("#fff0c2", {
      emissive: "#ffd27a",
      emissiveIntensity: 1.8,
    });
    const lamp = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.15, 2),
      lampMat,
    );
    lamp.position.y = 14.3;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.7, 1.5, 14), stripe[1]);
    cap.position.y = 16;
    lighthouse.add(lamp, cap);
    scene.add(lighthouse);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 4.5, 60, 20, 1, true).translate(
        0,
        -30,
        0,
      ),
      new THREE.MeshBasicMaterial({
        color: "#ffdf9e",
        transparent: true,
        opacity: 0.12,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      }),
    );
    beam.position.y = 14.3;
    beam.rotation.order = "YXZ";
    beam.rotation.x = Math.PI / 2 + 0.1;
    scene.add(beam);

    // ── places ─────────────────────────────────────────────────────────────
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hits: THREE.Mesh[] = [];
    const tops: THREE.Vector3[] = [];
    const litPaving = mat("#ffd890", {
      emissive: "#ff9d3c",
      emissiveIntensity: 0.55,
    });
    const plazas: THREE.Mesh[] = [];
    const buildings: Building[] = PLACES.map((p) => {
      const b = makeBuilding(p.slug);
      const size = new THREE.Box3().setFromObject(b.group);
      b.group.position.set(p.x, 0, p.z);
      b.group.rotation.y = Math.atan2(p.x, p.z);
      scene.add(b.group);
      setLit(b, cb.current.lit.has(p.slug));
      const plaza = put(
        new THREE.CylinderGeometry(4.7, 4.9, 0.24, 20),
        cb.current.lit.has(p.slug) ? litPaving : paving,
      );
      plazas.push(plaza);
      plaza.position.set(p.x, 0, p.z);
      const h = size.max.y;
      const hit = new THREE.Mesh(
        new THREE.CylinderGeometry(4.2, 4.2, h + 1, 8),
        hitMat,
      );
      hit.position.set(p.x, h / 2, p.z);
      hit.userData.slug = p.slug;
      hits.push(hit);
      scene.add(hit);
      tops.push(new THREE.Vector3(p.x, h + 1.4, p.z));
      return b;
    });
    const thanksHit = new THREE.Mesh(
      new THREE.CylinderGeometry(3, 3, 17, 8),
      hitMat,
    );
    thanksHit.position.y = 8.5;
    hits.push(thanksHit);
    scene.add(thanksHit);

    /** Seconds since each place was lit, for a small jump of joy. */
    const joy = new Map<number, number>();
    const isLit = (slug: string) => cb.current.lit.has(slug);
    const light = (slug: string) => {
      const i = PLACES.findIndex((p) => p.slug === slug);
      if (plazas[i].material === litPaving) return;
      plazas[i].material = litPaving;
      setLit(buildings[i], true);
      joy.set(i, 0);
      cb.current.onLight(slug);
    };

    // ── trees ──────────────────────────────────────────────────────────────
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const spots: [number, number, number][] = [];
    for (let tries = 0; spots.length < 170 && tries < 4000; tries++) {
      const r = 8 + rnd() * 44;
      const a = rnd() * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const clear =
        (r < 17.5 || r > 22.6) &&
        Math.hypot(x - 10, z - 10) > 6 &&
        PLACES.every((p) => Math.hypot(p.x - x, p.z - z) > 6);
      if (clear) spots.push([x, z, 0.7 + rnd() * 0.9]);
    }
    const crown = new THREE.InstancedMesh(
      new THREE.ConeGeometry(1, 2.8, 7).translate(0, 2.2, 0),
      mat("#ffffff"),
      spots.length,
    );
    const trunk = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.16, 0.22, 1, 6).translate(0, 0.5, 0),
      mat("#6d4b3d"),
      spots.length,
    );
    const greens = ["#2f7d62", "#3f9468", "#e08a4f", "#266a5c"];
    const pivot = new THREE.Object3D();
    const fallen = new Map<number, { age: number; heading: number }>();
    const setTree = (i: number) => {
      const [x, z, size] = spots[i];
      const fall = fallen.get(i);
      const clear = [hexAt(x, z), ...neighbors(hexAt(x, z))].some(
        (h) =>
          roads.has(h) && Math.hypot(center(h)[0] - x, center(h)[1] - z) < 2.1,
      );
      // Knocked over, lies there for a while, then grows back.
      const grow = fall ? THREE.MathUtils.clamp(fall.age - 6, 0, 1) : 1;
      const tilt = fall && fall.age < 6 ? Math.min(1, fall.age * 3.5) ** 2 : 0;
      pivot.position.set(x, 0, z);
      pivot.rotation.set(tilt * 1.45, fall?.heading ?? 0, 0, "YXZ");
      pivot.scale.setScalar(
        clear ? 0 : size * (fall && fall.age >= 6 ? grow : 1),
      );
      pivot.updateMatrix();
      crown.setMatrixAt(i, pivot.matrix);
      trunk.setMatrixAt(i, pivot.matrix);
      crown.instanceMatrix.needsUpdate = true;
      trunk.instanceMatrix.needsUpdate = true;
      return !clear;
    };
    spots.forEach((_, i) => {
      crown.setColorAt(
        i,
        new THREE.Color(greens[i % 7 === 0 ? 2 : i % 4 === 2 ? 0 : i % 4]),
      );
    });
    crown.castShadow = true;
    crown.frustumCulled = trunk.frustumCulled = false;
    scene.add(crown, trunk);

    // ── roads and vans ─────────────────────────────────────────────────────
    let roads = loadRoads();
    const history: Set<Hex>[] = [];
    const roadView = new RoadView(scene, mat);
    const fireworks = new Fireworks(scene);
    const traffic = new Traffic(scene, mat, () => roads, isLit, light);
    let connected = PLACES.length;
    const redraw = () => {
      const doors = served(roads);
      traffic.roadsChanged(doors);
      roadView.draw(roads, doors);
      spots.forEach((_, i) => setTree(i));
      renderer.shadowMap.needsUpdate = true;
      if (doors.size === PLACES.length && connected < doors.size)
        fireworks.start();
      connected = doors.size;
      cb.current.onRoads(tileCount(roads), doors.size);
    };
    redraw();
    const commit = (next: Set<Hex>) => {
      history.push(roads);
      roads = next;
      redraw();
      saveRoads(roads);
    };
    cb.current.actions.current = {
      undo() {
        const before = history.pop();
        if (!before) return;
        roads = before;
        redraw();
        saveRoads(roads);
      },
      clear() {
        if (tileCount(roads)) commit(new Set(DEPOT));
      },
    };

    // One dot per free tile, shown while building.
    const plots = new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.3, 6).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: "#fff4e2",
        transparent: true,
        opacity: 0.55,
      }),
      LAND.size,
    );
    Array.from(LAND).forEach((h, i) => {
      const [x, z] = center(h);
      plots.setMatrixAt(i, new THREE.Matrix4().setPosition(x, 0.17, z));
    });
    const brush = new THREE.Mesh(
      new THREE.CylinderGeometry(1.8, 1.8, 0.3, 6),
      new THREE.MeshBasicMaterial({
        color: "#ffd27a",
        transparent: true,
        opacity: 0.6,
      }),
    );
    plots.visible = brush.visible = false;
    scene.add(plots, brush);

    // ── car ────────────────────────────────────────────────────────────────
    const car = new Car(cb.current.pose, mat);
    scene.add(car.group);
    let nearSlug: string | undefined;
    const held = new Set<string>();
    const stick = { x: 0, y: 0 };

    // ── camera ─────────────────────────────────────────────────────────────
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 34;
    controls.maxDistance = 210;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = 1.36;
    controls.autoRotate = !calm;
    controls.autoRotateSpeed = 0.35;
    const stopSpin = () => (controls.autoRotate = false);
    controls.addEventListener("start", stopSpin);

    const near = (slug: string) => {
      const p = PLACES.find((q) => q.slug === slug)!;
      const r = Math.hypot(p.x, p.z);
      return {
        eye: new THREE.Vector3((p.x * (r + 15)) / r, 7, (p.z * (r + 15)) / r),
        at: new THREE.Vector3(p.x, 3, p.z),
      };
    };
    let flight: {
      start: number;
      ms: number;
      eye: [THREE.Vector3, THREE.Vector3];
      at: [THREE.Vector3, THREE.Vector3];
      done(): void;
    } | null = null;
    const fly = (
      eye: THREE.Vector3,
      at: THREE.Vector3,
      ms: number,
      done: () => void,
    ) => {
      controls.enabled = false;
      flight = {
        start: performance.now(),
        ms: calm ? 1 : ms,
        eye: [camera.position.clone(), eye],
        at: [controls.target.clone(), at],
        done,
      };
    };
    const enter = (slug: string) => {
      if (flight) return;
      const { eye, at } = near(slug);
      fly(eye, at, 1100, () => cb.current.onEnter(slug));
    };

    const { from } = cb.current;
    let mode: Mode = "look";
    const fit = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      return HOME.clone().multiplyScalar(w < h ? 1.8 : 1);
    };
    const home = fit();
    controls.target.set(0, 8, 0);
    camera.position.copy(home);
    if (from && cb.current.mode === "look") {
      const { eye, at } = near(from);
      camera.position.copy(eye);
      controls.target.copy(at);
      const back = eye
        .clone()
        .setY(0)
        .setLength(home.length() * 0.88);
      fly(back.setY(home.y), new THREE.Vector3(0, 8, 0), 1500, () => {
        controls.enabled = true;
      });
      controls.autoRotate = false;
    }
    const eye = new THREE.Vector3();
    const aim = new THREE.Vector3();
    /** Where the camera wants to be to follow the car. */
    const chase = () => {
      const { x, z, heading } = car.pose;
      const dx = -Math.sin(heading);
      const dz = -Math.cos(heading);
      // Come closer when a building would stand between camera and car.
      let back = camera.aspect < 1 ? 21 : 16;
      for (const o of [{ x: 0, z: 0 }, ...PLACES]) {
        const along = (o.x - x) * dx + (o.z - z) * dz;
        const aside = Math.abs((o.x - x) * dz - (o.z - z) * dx);
        if (along > 0 && aside < 3.6) back = Math.min(back, along - 3.8);
      }
      back = Math.max(back, 5);
      eye.set(x - Math.sin(heading) * back, 8, z - Math.cos(heading) * back);
      aim.set(x + Math.sin(heading) * 4, 0.8, z + Math.cos(heading) * 4);
    };
    const setMode = (next: Mode) => {
      const first = mode === "look" && next === "drive" && !!from;
      mode = next;
      flight = null;
      // The key that started the drive is still down, so it must count.
      if (next !== "drive") held.clear();
      stick.x = stick.y = 0;
      controls.autoRotate = false;
      plots.visible = next === "build";
      brush.visible = false;
      // Building: one finger draws, two fingers or the right button look round.
      const building = next === "build";
      controls.enablePan = building;
      controls.screenSpacePanning = false;
      controls.mouseButtons = {
        LEFT: building ? null : THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: building ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN,
      };
      controls.touches = {
        ONE: building ? null : THREE.TOUCH.ROTATE,
        TWO: building ? THREE.TOUCH.DOLLY_PAN : THREE.TOUCH.DOLLY_ROTATE,
      };
      canvas.style.cursor = building ? "crosshair" : "grab";
      if (next === "drive") {
        controls.enabled = false;
        if (first) {
          chase();
          camera.position.copy(eye);
          controls.target.copy(aim);
        }
        return;
      }
      nearSlug = undefined;
      cb.current.onNear(undefined);
      const to = building
        ? PLAN_VIEW.clone().multiplyScalar(camera.aspect < 1 ? 1.35 : 1)
        : home.clone();
      const at = building
        ? new THREE.Vector3(0, 0, 4)
        : new THREE.Vector3(0, 8, 0);
      fly(to, at, 1100, () => (controls.enabled = true));
    };
    const resize = new ResizeObserver(fit);
    resize.observe(el);

    // ── pointing ───────────────────────────────────────────────────────────
    const ray = new THREE.Raycaster();
    const aimRay = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      ray.setFromCamera(
        new THREE.Vector2(
          ((e.clientX - r.left) / r.width) * 2 - 1,
          1 - ((e.clientY - r.top) / r.height) * 2,
        ),
        camera,
      );
    };
    const pick = (e: PointerEvent) => {
      aimRay(e);
      return ray.intersectObjects(hits)[0]?.object;
    };
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const tileUnder = (e: PointerEvent): Hex | null => {
      aimRay(e);
      const p = ray.ray.intersectPlane(ground, v);
      if (!p || Math.hypot(p.x, p.z) > 60) return null;
      const h = hexAt(p.x, p.z);
      return LAND.has(h) ? h : null;
    };
    // The first tile decides whether a stroke lays road or takes it away.
    let stroke: {
      id: number;
      before: Set<Hex>;
      lay: boolean;
      last: Hex;
    } | null = null;
    const paint = (h: Hex) => {
      if (!stroke) return;
      const next = new Set(roads);
      line(stroke.last, h).forEach((t) => {
        if (!LAND.has(t) || DEPOT.has(t)) return;
        if (stroke!.lay) next.add(t);
        else next.delete(t);
      });
      stroke.last = h;
      if (next.size === roads.size) return;
      roads = next;
      redraw();
    };
    const endStroke = (keep: boolean) => {
      if (!stroke) return;
      const after = roads;
      roads = stroke.before;
      stroke = null;
      if (keep && after.size !== roads.size) commit(after);
      else redraw();
    };
    let driving: { id: number; x: number; y: number } | null = null;
    const steerTo = (e: PointerEvent) => {
      const reach = 55;
      stick.x = THREE.MathUtils.clamp((e.clientX - driving!.x) / reach, -1, 1);
      stick.y = THREE.MathUtils.clamp((driving!.y - e.clientY) / reach, -1, 1);
      nub.current!.style.transform = `translate(${driving!.x + stick.x * reach}px, ${driving!.y - stick.y * reach}px)`;
    };
    let down: [number, number] | null = null;
    let hovered = "";
    const canvas = renderer.domElement;
    const onDown = (e: PointerEvent) => {
      if (mode === "drive") {
        if (driving) return;
        driving = { id: e.pointerId, x: e.clientX, y: e.clientY };
        canvas.setPointerCapture(e.pointerId);
        nub.current!.style.opacity = "1";
        steerTo(e);
      } else if (mode === "build") {
        // A second finger means "move the map", so the first drew by mistake.
        if (stroke) return endStroke(false);
        const h = e.button === 0 && e.isPrimary && !flight && tileUnder(e);
        if (!h || DEPOT.has(h)) return;
        stroke = {
          id: e.pointerId,
          before: roads,
          lay: !roads.has(h),
          last: h,
        };
        paint(h);
      } else down = [e.clientX, e.clientY];
    };
    const onMove = (e: PointerEvent) => {
      if (mode === "drive") {
        if (driving?.id === e.pointerId) steerTo(e);
        return;
      }
      if (mode === "build") {
        const h = tileUnder(e);
        brush.visible = h !== null && e.pointerType === "mouse";
        if (h === null) return;
        const [x, z] = center(h);
        brush.position.set(x, 0.1, z);
        if (stroke?.id === e.pointerId) paint(h);
        return;
      }
      if (e.pointerType !== "mouse" || e.buttons) return;
      const hit = pick(e);
      hovered = hit?.userData.slug ?? "";
      canvas.style.cursor = hit ? "pointer" : "grab";
    };
    const onUp = (e: PointerEvent) => {
      if (driving?.id === e.pointerId) {
        driving = null;
        stick.x = stick.y = 0;
        nub.current!.style.opacity = "0";
      }
      if (stroke?.id === e.pointerId) endStroke(e.type === "pointerup");
      if (mode !== "look" || e.type !== "pointerup") return;
      const still =
        down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 8;
      down = null;
      if (!still || flight) return;
      const hit = pick(e);
      if (hit === thanksHit) cb.current.onThanks();
      else if (hit) enter(hit.userData.slug);
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector("dialog[open]")) return;
      if (e.type === "keyup") return void held.delete(e.code);
      if (KEYS[e.code]) {
        e.preventDefault();
        if (mode === "look") cb.current.onMode("drive");
        held.add(e.code);
      } else if (e.code === "KeyE" && mode === "drive" && nearSlug)
        enter(nearSlug);
      else if (e.code === "KeyB")
        cb.current.onMode(mode === "build" ? "look" : "build");
      else if (e.code === "Escape" && mode !== "look")
        cb.current.onMode("look");
    };
    const letGo = () => held.clear();
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", letGo);
    const onLabel = (e: Event) =>
      mode !== "build" && enter((e.currentTarget as HTMLElement).dataset.slug!);
    labelEls.forEach((b) => b.addEventListener("click", onLabel));
    const onLost = (e: Event) => {
      e.preventDefault();
      cb.current.onFail();
    };
    canvas.addEventListener("webglcontextlost", onLost);

    // ── labels: nearest first, and never on top of each other ──────────────
    const widths = labelEls.map((b) => b.offsetWidth);
    const v = new THREE.Vector3();
    const placeLabels = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const taken: [number, number, number][] = [];
      tops
        .map((top, i) => ({ i, d: top.distanceTo(camera.position) }))
        .sort(
          (a, b) =>
            Number(PLACES[b.i].slug === hovered) -
              Number(PLACES[a.i].slug === hovered) || a.d - b.d,
        )
        .forEach(({ i }) => {
          v.copy(tops[i]).project(camera);
          const x = ((v.x + 1) / 2) * w;
          const y = ((1 - v.y) / 2) * h;
          const half = widths[i] / 2;
          const show =
            !flight &&
            mode !== "build" &&
            v.z < 1 &&
            (mode === "look" || tops[i].distanceTo(camera.position) < 70) &&
            x > half &&
            x < w - half &&
            y > 125 &&
            y < h - 110 &&
            taken.every(
              ([tx, ty, th]) =>
                Math.abs(tx - x) > th + half + 6 || Math.abs(ty - y) > 32,
            );
          const b = labelEls[i];
          // Keyboard users can still tab to a label that has no room.
          b.style.opacity = show || b === document.activeElement ? "1" : "0";
          b.style.pointerEvents = show ? "auto" : "none";
          b.style.transform = `translate(${x - half}px, ${y - 28}px)`;
          if (show) taken.push([x, y, half]);
        });
    };

    // ── loop ───────────────────────────────────────────────────────────────
    let raf = 0;
    let first = true;
    let last = performance.now();
    const drive = (dt: number) => {
      let gas = stick.y;
      let steer = stick.x;
      held.forEach((k) => {
        gas += KEYS[k][0];
        steer += KEYS[k][1];
      });
      const { x, z } = car.pose;
      car.step(
        dt,
        THREE.MathUtils.clamp(gas, -1, 1),
        THREE.MathUtils.clamp(steer, -1, 1),
        roads.has(hexAt(x, z)),
        tram,
      );
      if (Math.abs(car.speed) > 3)
        spots.forEach(([tx, tz], i) => {
          if (fallen.has(i) || Math.hypot(tx - x, tz - z) > 1.7) return;
          const flip = car.speed < 0 ? Math.PI : 0;
          if (setTree(i))
            fallen.set(i, { age: 0, heading: car.pose.heading + flip });
        });
      if (car.near !== nearSlug) {
        nearSlug = car.near;
        cb.current.onNear(nearSlug);
        // The car carries light too.
        if (nearSlug) light(nearSlug);
      }
      chase();
      const k = 1 - Math.exp(-dt * 4);
      camera.position.lerp(eye, k);
      controls.target.lerp(aim, k * 1.4);
      camera.lookAt(controls.target);
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (cb.current.mode !== mode) setMode(cb.current.mode);
      traffic.step(dt);
      fireworks.step(dt);
      fallen.forEach((f, i) => {
        f.age += dt;
        setTree(i);
        if (f.age > 7) fallen.delete(i);
      });
      joy.forEach((age, i) => {
        const u = Math.min(1, age + dt);
        buildings[i].group.scale.y =
          1 + Math.sin(u * Math.PI * 3) * 0.18 * (1 - u);
        if (u === 1) joy.delete(i);
        else joy.set(i, u);
      });
      const t = calm ? 0 : now / 1000;
      tram.forEach((car, i) => {
        const a = t * 0.14 - i * 0.225;
        car.position.set(Math.cos(a) * 20, 0, Math.sin(a) * 20);
        car.rotation.y = -a;
      });
      beam.rotation.y = t * 0.3;
      buildings.forEach((b) => b.animate?.(t));
      if (flight) {
        const u = Math.min(1, (now - flight.start) / flight.ms);
        camera.position.lerpVectors(...flight.eye, ease(u));
        controls.target.lerpVectors(...flight.at, ease(u));
        camera.lookAt(controls.target);
        if (u === 1) {
          const { done } = flight;
          flight = null;
          done();
        }
      } else if (mode === "drive") drive(dt);
      else controls.update();
      renderer.render(scene, camera);
      placeLabels();
      if (first) {
        // The sun does not move, so the shadows are only drawn once.
        renderer.shadowMap.autoUpdate = false;
        first = false;
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      resize.disconnect();
      controls.dispose();
      cb.current.actions.current = null;
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", letGo);
      canvas.removeEventListener("webglcontextlost", onLost);
      labelEls.forEach((b) => b.removeEventListener("click", onLabel));
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        if (m.material) [m.material].flat().forEach((x) => x.dispose());
        if (o instanceof THREE.InstancedMesh) o.dispose();
      });
      sun.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    };
  }, []);

  return (
    <div ref={host} className={styles.island}>
      <div ref={labels} className={styles.labels}>
        {PLACES.map((p) => (
          <button
            key={p.slug}
            type="button"
            data-slug={p.slug}
            data-lit={props.lit.has(p.slug)}
            title={p.note}
          >
            {p.title}
          </button>
        ))}
      </div>
      <div ref={nub} className={styles.nub} aria-hidden />
    </div>
  );
}
