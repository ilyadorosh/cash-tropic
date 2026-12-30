"use client";

import { useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { makeBuilding, setLit, type Building } from "./buildings";
import { PLACES } from "./places";
import styles from "./world.module.scss";

interface IslandProps {
  lit: Set<string>;
  /** Place the visitor just left; the camera starts there and pulls back. */
  from?: string;
  onEnter(slug: string): void;
  onThanks(): void;
  onFail(): void;
}

const HOME = new THREE.Vector3(0, 32, 100);
const ease = (u: number) => u * u * (3 - 2 * u);

/**
 * Draws the island. Everything it allocates is released on unmount, so the
 * place being visited has the machine to itself.
 */
export default function Island(props: IslandProps) {
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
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

    // ── ground, roads, railway ─────────────────────────────────────────────
    put(new THREE.CylinderGeometry(57, 60, 2, 40), mat("#e2bd8f"), 0, -1.7);
    put(new THREE.CylinderGeometry(54, 56, 2, 40), mat("#5d9a6c"), 0, -1);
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
    flat(0, 9.5, paving, 0.04);
    flat(36, 38.4, paving, 0.04);
    flat(18.6, 21.4, mat("#8a7a6d"), 0.04);
    const rail = mat("#29304a");
    flat(19.35, 19.55, rail, 0.09);
    flat(20.45, 20.65, rail, 0.09);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const road = put(new THREE.BoxGeometry(46, 0.1, 2.4), paving);
      road.position.set(Math.cos(a) * 30, 0.03, Math.sin(a) * 30);
      road.rotation.y = -a;
    }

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
    const buildings: Building[] = PLACES.map((p) => {
      const b = makeBuilding(p.slug);
      const size = new THREE.Box3().setFromObject(b.group);
      b.group.position.set(p.x, 0, p.z);
      b.group.rotation.y = Math.atan2(p.x, p.z);
      scene.add(b.group);
      setLit(b, cb.current.lit.has(p.slug));
      const plaza = put(
        new THREE.CylinderGeometry(4.7, 4.9, 0.24, 20),
        cb.current.lit.has(p.slug)
          ? mat("#ffd890", { emissive: "#ff9d3c", emissiveIntensity: 0.55 })
          : paving,
      );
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

    // ── trees ──────────────────────────────────────────────────────────────
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const spots: [number, number, number][] = [];
    for (let tries = 0; spots.length < 150 && tries < 4000; tries++) {
      const r = 11 + rnd() * 41;
      const a = rnd() * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const clear =
        (r < 17.5 || r > 22.6) &&
        (r < 35 || r > 39.5) &&
        Math.min(Math.abs(x), Math.abs(z)) > 2.4 &&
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
    const m4 = new THREE.Matrix4();
    spots.forEach(([x, z, s], i) => {
      m4.makeScale(s, s, s).setPosition(x, 0, z);
      crown.setMatrixAt(i, m4);
      trunk.setMatrixAt(i, m4);
      crown.setColorAt(
        i,
        new THREE.Color(greens[i % 7 === 0 ? 2 : i % 4 === 2 ? 0 : i % 4]),
      );
    });
    crown.castShadow = true;
    scene.add(crown, trunk);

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
    if (from) {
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
    const resize = new ResizeObserver(fit);
    resize.observe(el);

    // ── pointing ───────────────────────────────────────────────────────────
    const ray = new THREE.Raycaster();
    const pick = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      ray.setFromCamera(
        new THREE.Vector2(
          ((e.clientX - r.left) / r.width) * 2 - 1,
          1 - ((e.clientY - r.top) / r.height) * 2,
        ),
        camera,
      );
      return ray.intersectObjects(hits)[0]?.object;
    };
    let down: [number, number] | null = null;
    let hovered = "";
    const canvas = renderer.domElement;
    const onDown = (e: PointerEvent) => (down = [e.clientX, e.clientY]);
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.buttons) return;
      const hit = pick(e);
      hovered = hit?.userData.slug ?? "";
      canvas.style.cursor = hit ? "pointer" : "grab";
    };
    const onUp = (e: PointerEvent) => {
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
    const onLabel = (e: Event) =>
      enter((e.currentTarget as HTMLElement).dataset.slug!);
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
            v.z < 1 &&
            x > half &&
            x < w - half &&
            y > 90 &&
            y < h - 60 &&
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
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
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
      } else controls.update();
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
    </div>
  );
}
