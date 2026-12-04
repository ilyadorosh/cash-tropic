"use client";

// KAIVOS — a teachable 4D garden.
//
// One mechanic at a time: drive, then steer into W, then portals, then the
// W ring, then building. The world comes from a seed (shareable via URL),
// player creations persist as a tiny diff layer on top of it.

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import MobileControls from "../game/MobileControls";
import {
  anomalyColorForW,
  BlockSpec,
  DiffLayer,
  generateWorld,
  MATERIAL_TIERS,
  randomSeedString,
} from "../game/WorldSeed";
import {
  getRingSlice,
  PortalSystem,
  ringWDistance,
  wrapW,
} from "../game/Topology4D";
import { GoalType, ProgressionManager } from "../game/Progression4D";

interface HudStats {
  money: number;
  rings: number;
  wPos: number;
  speed: number;
  levelName: string;
  objective: string;
  wSteering: boolean;
  portals: boolean;
  wrap: boolean;
  build: boolean;
  buildMode: boolean;
  tier: number;
  materialTier: number;
}

interface Toast {
  id: number;
  title: string;
  text: string;
}

// A platform in the collision + slicing lists. Player blocks are platforms.
interface SolidPlatform {
  x: number;
  y: number;
  z: number;
  w: number;
  width: number;
  height: number;
  depth: number;
  wExtent: number;
  mesh: THREE.Mesh;
  isRamp?: boolean;
  rampDir?: 0 | 1 | 2 | 3;
  blockId?: string;
}

export default function KaivosGame() {
  const mountRef = useRef<HTMLDivElement>(null);
  const wRingRef = useRef<HTMLCanvasElement>(null);
  const [seed, setSeed] = useState<string>("…");
  const [toast, setToast] = useState<Toast | null>(null);
  const [locked, setLocked] = useState(false);
  const [isTouch, setIsTouch] = useState(false);
  const [copied, setCopied] = useState(false);
  const [stats, setStats] = useState<HudStats>({
    money: 0,
    rings: 0,
    wPos: 0,
    speed: 0,
    levelName: "",
    objective: "",
    wSteering: false,
    portals: false,
    wrap: false,
    build: false,
    buildMode: false,
    tier: 0,
    materialTier: 0,
  });
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mobileKeysRef = useRef<Record<string, boolean>>({});
  const buildToggleRef = useRef<() => void>(() => {});
  const placeRef = useRef<() => void>(() => {});

  const showToast = (title: string, text: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), title, text });
    toastTimer.current = setTimeout(() => setToast(null), 10000);
  };
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  useEffect(() => {
    const mountNode = mountRef.current;
    if (!mountNode) return;

    // ========== SEED ==========
    const params = new URLSearchParams(window.location.search);
    const urlSeed = params.get("seed");
    const storedSeed = window.localStorage.getItem("kaivos-seed");
    const worldSeed: string = urlSeed || storedSeed || randomSeedString();
    window.localStorage.setItem("kaivos-seed", worldSeed);
    setSeed(worldSeed);
    const world = generateWorld(worldSeed);
    const PERIOD = world.wPeriod;

    const progression = ProgressionManager.load(worldSeed);
    const diffs = DiffLayer.loadFromStorage(worldSeed);
    const portalSystem = new PortalSystem();

    const touchDevice =
      "ontouchstart" in window || navigator.maxTouchPoints > 0;
    setIsTouch(touchDevice);
    const mobileKeys = mobileKeysRef.current;

    // ========== SCENE ==========
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x040818);
    scene.fog = new THREE.FogExp2(0x040818, 0.004);

    const camera = new THREE.PerspectiveCamera(
      75,
      window.innerWidth / window.innerHeight,
      0.5,
      500,
    );
    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: "high-performance",
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    mountNode.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0x8899bb, 0.7));
    const sun = new THREE.DirectionalLight(0xffffff, 1.1);
    sun.position.set(50, 80, 30);
    scene.add(sun);

    // Ground + grid
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 160),
      new THREE.MeshLambertMaterial({ color: 0x0a1428 }),
    );
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);
    const grid = new THREE.GridHelper(160, 40, 0x1a3a5a, 0x0f2440);
    grid.position.y = 0.05;
    scene.add(grid);

    // Stars — the garden floats in the void
    {
      const starGeo = new THREE.BufferGeometry();
      const starPos = new Float32Array(300 * 3);
      for (let i = 0; i < 300; i++) {
        const a = Math.random() * Math.PI * 2;
        const e = Math.random() * Math.PI * 0.5;
        const r = 220 + Math.random() * 200;
        starPos[i * 3] = Math.cos(a) * Math.cos(e) * r;
        starPos[i * 3 + 1] = Math.sin(e) * r + 10;
        starPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
      }
      starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
      scene.add(
        new THREE.Points(
          starGeo,
          new THREE.PointsMaterial({
            color: 0xaaccff,
            size: 1.2,
            sizeAttenuation: false,
          }),
        ),
      );
    }

    // Boundary walls
    const WORLD_HALF = 75;
    const wallMat = new THREE.MeshBasicMaterial({
      color: 0x112244,
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide,
    });
    const wallGeoNS = new THREE.PlaneGeometry(WORLD_HALF * 2, 12);
    const mkWall = (x: number, z: number, rotY: number) => {
      const wall = new THREE.Mesh(wallGeoNS, wallMat);
      wall.position.set(x, 6, z);
      wall.rotation.y = rotY;
      scene.add(wall);
    };
    mkWall(0, WORLD_HALF, 0);
    mkWall(0, -WORLD_HALF, 0);
    mkWall(WORLD_HALF, 0, Math.PI / 2);
    mkWall(-WORLD_HALF, 0, Math.PI / 2);

    // ========== WORLD FROM SEED ==========
    const platforms: SolidPlatform[] = [];

    const addPlatformMesh = (p: SolidPlatform, color: number, opacity = 1) => {
      const geo = new THREE.BoxGeometry(p.width, p.height, p.depth);
      const mat = new THREE.MeshLambertMaterial({
        color,
        transparent: true,
        opacity,
      });
      p.mesh = new THREE.Mesh(geo, mat);
      if (p.isRamp) {
        // Tilt the box into a ramp
        const angle = Math.atan2(p.height, p.depth);
        p.mesh.geometry = new THREE.BoxGeometry(p.width, 1, p.depth);
        if (p.rampDir === 0) p.mesh.rotation.z = -angle;
        if (p.rampDir === 1) p.mesh.rotation.z = angle;
        if (p.rampDir === 2) p.mesh.rotation.x = angle;
        if (p.rampDir === 3) p.mesh.rotation.x = -angle;
      }
      p.mesh.position.set(p.x, p.y + p.height / 2, p.z);
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(p.mesh.geometry),
        new THREE.LineBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.25,
        }),
      );
      p.mesh.add(edges);
      scene.add(p.mesh);
      platforms.push(p);
    };

    for (const p of world.platforms) {
      addPlatformMesh(
        {
          x: p.x,
          y: p.y,
          z: p.z,
          w: p.w,
          width: p.width,
          height: p.height,
          depth: p.depth,
          wExtent: p.wExtent,
          isRamp: p.isRamp,
          rampDir: p.rampDir,
          mesh: undefined as unknown as THREE.Mesh,
        },
        p.color,
      );
    }

    // Buildings
    interface BuildingMesh {
      x: number;
      z: number;
      w: number;
      width: number;
      height: number;
      depth: number;
      wExtent: number;
      mesh: THREE.Mesh;
    }
    const buildings: BuildingMesh[] = [];
    for (const b of world.buildings) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(b.width, b.height, b.depth),
        new THREE.MeshLambertMaterial({
          color: b.color,
          transparent: true,
          opacity: 1,
        }),
      );
      mesh.position.set(b.x, b.height / 2, b.z);
      scene.add(mesh);
      buildings.push({ ...b, mesh });
    }

    // Hypercubes + hyperspheres (decorative, slice-scaled)
    interface Deco {
      x: number;
      y: number;
      z: number;
      w: number;
      wExtent: number;
      mesh: THREE.Object3D;
    }
    const decos: Deco[] = [];
    for (const h of world.hypercubes) {
      const group = new THREE.Group();
      const outer = new THREE.Mesh(
        new THREE.BoxGeometry(h.size, h.size, h.size),
        new THREE.MeshLambertMaterial({
          color: h.color,
          transparent: true,
          opacity: 0.85,
        }),
      );
      group.add(outer);
      const inner = new THREE.Mesh(
        new THREE.BoxGeometry(h.size * 0.5, h.size * 0.5, h.size * 0.5),
        new THREE.MeshBasicMaterial({
          color: h.color,
          wireframe: true,
          transparent: true,
          opacity: 0.6,
        }),
      );
      group.add(inner);
      group.position.set(h.x, h.y + h.size / 2, h.z);
      scene.add(group);
      decos.push({
        x: h.x,
        y: h.y,
        z: h.z,
        w: h.w,
        wExtent: h.wExtent,
        mesh: group,
      });
    }
    for (const s of world.hyperspheres) {
      const group = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const r = s.radius * (1 - i * 0.25);
        group.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(r, 14, 10),
            new THREE.MeshBasicMaterial({
              color: s.color,
              wireframe: i > 0,
              transparent: true,
              opacity: 0.75 - i * 0.2,
            }),
          ),
        );
      }
      group.position.set(s.x, s.y + s.radius, s.z);
      scene.add(group);
      decos.push({
        x: s.x,
        y: s.y,
        z: s.z,
        w: s.w,
        wExtent: s.wExtent,
        mesh: group,
      });
    }

    // Rings
    interface RingObj {
      x: number;
      y: number;
      z: number;
      w: number;
      tier: string;
      mesh: THREE.Mesh;
      collected: boolean;
    }
    const rings: RingObj[] = [];
    const ringGeo = new THREE.TorusGeometry(2, 0.35, 8, 16);
    world.rings.forEach((r, i) => {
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
      rings.push({
        x: r.x,
        y: r.y,
        z: r.z,
        w: r.w,
        tier: r.tier,
        mesh,
        collected: false,
      });
    });

    // Portals — flat hoops you drive across
    interface PortalObj {
      id: string;
      group: THREE.Group;
      disc: THREE.Mesh;
      w: number;
      color: number;
    }
    const portalObjs: PortalObj[] = [];
    for (const p of world.portals) {
      portalSystem.addPortal({
        id: p.id,
        from: { x: p.x, y: p.y, z: p.z, w: p.w },
        to: { x: p.tx, y: p.ty, z: p.tz, w: p.tw },
        radius: p.radius,
        active: progression.mechanics.portals,
      });
      const group = new THREE.Group();
      const ringMesh = new THREE.Mesh(
        new THREE.TorusGeometry(p.radius, 0.4, 8, 32),
        new THREE.MeshBasicMaterial({
          color: progression.mechanics.portals ? p.color : 0x333344,
          transparent: true,
          opacity: 0.9,
        }),
      );
      ringMesh.rotation.x = Math.PI / 2;
      group.add(ringMesh);
      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(p.radius * 0.9, 32),
        new THREE.MeshBasicMaterial({
          color: p.color,
          transparent: true,
          opacity: 0.25,
          side: THREE.DoubleSide,
        }),
      );
      disc.rotation.x = Math.PI / 2;
      group.add(disc);
      group.position.set(p.x, p.y + 0.4, p.z);
      scene.add(group);
      portalObjs.push({ id: p.id, group, disc, w: p.w, color: p.color });
    }

    // ========== PLAYER BLOCKS (diff layer) ==========
    const placedBlocks: SolidPlatform[] = [];

    const spawnBlockMesh = (block: BlockSpec) => {
      const tier = MATERIAL_TIERS[block.tier] ?? MATERIAL_TIERS[0];
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(block.size, block.size, block.size),
        new THREE.MeshLambertMaterial({
          color: block.color,
          emissive: tier.emissive,
          transparent: true,
          opacity: 1,
        }),
      );
      mesh.position.set(block.x, block.y, block.z);
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(mesh.geometry),
        new THREE.LineBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.35,
        }),
      );
      mesh.add(edges);
      scene.add(mesh);
      const solid: SolidPlatform = {
        x: block.x,
        y: block.y - block.size / 2,
        z: block.z,
        w: block.w,
        width: block.size,
        height: block.size,
        depth: block.size,
        wExtent: 2.5,
        mesh,
        blockId: block.id,
      };
      placedBlocks.push(solid);
      platforms.push(solid);
    };

    // Restore persisted creations
    for (const block of diffs.materialize()) spawnBlockMesh(block);

    // ========== CAR ==========
    const carGroup = new THREE.Group();
    const carBody = new THREE.Mesh(
      new THREE.BoxGeometry(3, 1.5, 5),
      new THREE.MeshLambertMaterial({ color: 0xff3300 }),
    );
    carBody.position.y = 1;
    carGroup.add(carBody);
    const carCab = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 1, 2.5),
      new THREE.MeshLambertMaterial({ color: 0xcc1100 }),
    );
    carCab.position.set(0, 2, -0.5);
    carGroup.add(carCab);
    const wheelGeo = new THREE.CylinderGeometry(0.6, 0.6, 0.4, 8);
    const wheelMat = new THREE.MeshLambertMaterial({ color: 0x222222 });
    [
      [-1.5, 0.6, 1.5],
      [1.5, 0.6, 1.5],
      [-1.5, 0.6, -1.5],
      [1.5, 0.6, -1.5],
    ].forEach((pos) => {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(pos[0], pos[1], pos[2]);
      carGroup.add(wheel);
    });
    // Hypersphere wheel — hidden until 4D steering unlocks
    const hyperWheel = new THREE.Group();
    hyperWheel.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(1.1, 12, 8),
        new THREE.MeshBasicMaterial({
          color: 0xff00ff,
          wireframe: true,
          transparent: true,
          opacity: 0.45,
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
    hyperWheel.visible = progression.mechanics.wSteering;
    carGroup.add(hyperWheel);
    scene.add(carGroup);

    // Build ghost preview
    const ghost = new THREE.Mesh(
      new THREE.BoxGeometry(4, 4, 4),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.35,
        wireframe: true,
      }),
    );
    ghost.visible = false;
    scene.add(ghost);

    // ========== STATE ==========
    const keys: Record<string, boolean> = {};
    let playerX = world.spawn.x;
    let playerY = world.spawn.y;
    let playerZ = world.spawn.z;
    let playerW = world.spawn.w;
    let carAngleXZ = Math.PI; // face the plaza
    let carAngleW = 0;
    let speed = 0;
    let verticalVelocity = 0;
    let isGrounded = true;
    let money = 0;
    let ringsCollected = 0;
    let buildMode = false;
    let selectedTier = 0;
    let blockCounter = 0;
    let camYaw = Math.PI;
    let camPitch = 0.15;
    let isLocked = false;
    let hintedLockedSteering = false;
    let hasWrapped = false;
    let wClampGraceUntil = 0; // teleports may briefly park past the clamp
    let frame = 0;

    const maxSpeed = 0.9;
    const acceleration = 0.04;
    const braking = 0.07;
    const friction = 0.012;
    const turnSpeedXZ = 0.05;
    const turnSpeedW = 0.04;
    const maxWAngle = Math.PI / 3;
    const gravity = 0.025;
    const jumpForce = 0.6;
    const mouseSens = 0.002;

    // ========== INPUT ==========
    const handleClick = () => {
      if (!isLocked && !touchDevice) {
        renderer.domElement.requestPointerLock();
      }
    };
    const handlePointerLockChange = () => {
      isLocked = document.pointerLockElement === renderer.domElement;
      setLocked(isLocked);
    };
    renderer.domElement.addEventListener("click", handleClick);
    document.addEventListener("pointerlockchange", handlePointerLockChange);

    const handleMouseMove = (e: MouseEvent) => {
      if (!isLocked) return;
      camYaw -= e.movementX * mouseSens;
      camPitch = Math.max(
        -0.5,
        Math.min(0.8, camPitch + e.movementY * mouseSens),
      );
    };
    document.addEventListener("mousemove", handleMouseMove);

    const applyMechanicsVisuals = () => {
      hyperWheel.visible = progression.mechanics.wSteering;
      portalSystem.setActive(progression.mechanics.portals);
      for (const po of portalObjs) {
        const ringMesh = po.group.children[0] as THREE.Mesh;
        (ringMesh.material as THREE.MeshBasicMaterial).color.setHex(
          progression.mechanics.portals ? po.color : 0x333344,
        );
      }
    };

    const fireEvent = (type: GoalType, ctx: { absW?: number } = {}) => {
      const res = progression.onEvent(type, ctx);
      if (res.leveledUp && res.newLevel) {
        progression.save(worldSeed);
        applyMechanicsVisuals();
        if (res.newLevel.id === "free-play") {
          // The garden restocks: rings bloom again for free play
          for (const r of rings) {
            r.collected = false;
            r.mesh.visible = true;
          }
        }
        showToastRef.current(res.newLevel.name, res.newLevel.flavor);
      }
    };

    const buildTarget = () => {
      const dist = 7;
      const gx = Math.round((playerX + Math.sin(carAngleXZ) * dist) / 2) * 2;
      const gz = Math.round((playerZ + Math.cos(carAngleXZ) * dist) / 2) * 2;
      return { gx, gz, gy: 2, gw: playerW };
    };

    const placeBlock = () => {
      if (!buildMode || !progression.mechanics.build) return;
      const tier = Math.min(selectedTier, progression.mechanics.materialTier);
      const { gx, gy, gz, gw } = buildTarget();
      const def = MATERIAL_TIERS[tier];
      const color =
        tier === 4
          ? anomalyColorForW(gw, PERIOD)
          : def.colors[blockCounter % def.colors.length];
      const block: BlockSpec = {
        id: `b${Date.now().toString(36)}-${blockCounter++}`,
        x: gx,
        y: gy,
        z: gz,
        w: gw,
        size: 4,
        color,
        tier,
      };
      diffs.apply({
        id: `e${Date.now().toString(36)}-${blockCounter}`,
        kind: "place",
        block,
        t: Date.now(),
      });
      diffs.saveToStorage(worldSeed);
      spawnBlockMesh(block);
      fireEvent("build");
    };

    const removeBlock = () => {
      if (!buildMode || !progression.mechanics.build) return;
      let best: SolidPlatform | null = null;
      let bestDist = 10;
      for (const b of placedBlocks) {
        const d = Math.hypot(b.x - playerX, b.z - playerZ);
        const wd = ringWDistance(b.w, playerW, PERIOD);
        if (d < bestDist && wd < 4) {
          best = b;
          bestDist = d;
        }
      }
      if (!best || !best.blockId) return;
      diffs.apply({
        id: `e${Date.now().toString(36)}-r${blockCounter}`,
        kind: "remove",
        targetId: best.blockId,
        t: Date.now(),
      });
      diffs.saveToStorage(worldSeed);
      scene.remove(best.mesh);
      placedBlocks.splice(placedBlocks.indexOf(best), 1);
      platforms.splice(platforms.indexOf(best), 1);
    };

    const toggleBuild = () => {
      if (!progression.mechanics.build) return;
      buildMode = !buildMode;
      ghost.visible = buildMode;
      if (buildMode) {
        showToastRef.current(
          "Build mode",
          "Click to place · X to remove · 1-5 to pick material",
        );
      }
    };
    buildToggleRef.current = toggleBuild;
    placeRef.current = placeBlock;

    const handleKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keys[k] = true;
      if (k === " ") e.preventDefault();
      if (k === "Escape") document.exitPointerLock();
      if (k === "b") toggleBuild();
      if (k === "x") removeBlock();
      if (/^[1-5]$/.test(k)) {
        const t = Number.parseInt(k, 10) - 1;
        if (t <= progression.mechanics.materialTier) selectedTier = t;
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      keys[e.key.toLowerCase()] = false;
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    const handleMouseDown = () => {
      if (isLocked && buildMode) placeBlock();
    };
    renderer.domElement.addEventListener("mousedown", handleMouseDown);

    // ========== COLLISION (ring-aware slicing) ==========
    function checkPlatformCollision(
      px: number,
      py: number,
      pz: number,
      pw: number,
    ): { onGround: boolean; groundY: number; onRamp: boolean } {
      let onGround = false;
      let groundY = 0;
      let onRamp = false;

      if (py <= 0.5) {
        onGround = true;
        groundY = 0;
      }

      for (const plat of platforms) {
        const slice = getRingSlice(plat.w, plat.wExtent, pw, PERIOD);
        if (!slice.visible || slice.scale < 0.3) continue;

        const scaleXZ = 0.3 + slice.scale * 0.7;
        const halfW = (plat.width / 2) * scaleXZ + 1.5;
        const halfD = (plat.depth / 2) * scaleXZ + 1.5;
        const inX = px > plat.x - halfW && px < plat.x + halfW;
        const inZ = pz > plat.z - halfD && pz < plat.z + halfD;
        if (!inX || !inZ) continue;

        if (plat.isRamp) {
          let rampProgress = 0;
          if (plat.rampDir === 2 || plat.rampDir === 3) {
            rampProgress =
              (pz - (plat.z - (plat.depth / 2) * scaleXZ)) /
              (plat.depth * scaleXZ);
            if (plat.rampDir === 3) rampProgress = 1 - rampProgress;
          } else {
            rampProgress =
              (px - (plat.x - (plat.width / 2) * scaleXZ)) /
              (plat.width * scaleXZ);
            if (plat.rampDir === 1) rampProgress = 1 - rampProgress;
          }
          rampProgress = Math.max(0, Math.min(1, rampProgress));
          const rampY = plat.y + rampProgress * plat.height;
          if (py <= rampY + 1 && py > rampY - 2) {
            onGround = true;
            groundY = Math.max(groundY, rampY);
            onRamp = true;
          }
        } else {
          const platTop = plat.y + plat.height;
          if (py <= platTop + 1 && py > platTop - 2) {
            onGround = true;
            groundY = Math.max(groundY, platTop);
          }
        }
      }
      return { onGround, groundY, onRamp };
    }

    // ========== W-RING INDICATOR ==========
    const drawWIndicator = () => {
      const canvas = wRingRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const S = canvas.width;
      ctx.clearRect(0, 0, S, S);
      const wrapOn = progression.mechanics.wrap;
      ctx.font = "9px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      if (!wrapOn) {
        // W is still a line: -clamp ... +clamp with hard caps
        const x0 = 10;
        const x1 = S - 10;
        const y = S / 2;
        const grad = ctx.createLinearGradient(x0, 0, x1, 0);
        grad.addColorStop(0, "#ff0066");
        grad.addColorStop(0.5, "#00ff66");
        grad.addColorStop(1, "#0066ff");
        ctx.strokeStyle = grad;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.lineTo(x1, y);
        ctx.stroke();
        // Hard boundary caps
        ctx.fillStyle = "#ff3333";
        ctx.fillRect(x0 - 2, y - 8, 3, 16);
        ctx.fillRect(x1 - 1, y - 8, 3, 16);
        const px =
          x0 + ((playerW + world.wClamp) / (2 * world.wClamp)) * (x1 - x0);
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(px, y, 4, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      // W is a ring: draw it as one
      const cx = S / 2;
      const cy = S / 2;
      const R = S / 2 - 16;
      ctx.strokeStyle = "rgba(120,160,255,0.5)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.stroke();
      const districts = [
        { w: 0, color: "#00ff66", label: "P" },
        { w: 10, color: "#0088ff", label: "A" },
        { w: -10, color: "#ff4488", label: "R" },
        { w: PERIOD / 2, color: "#ffcc33", label: "★" },
      ];
      for (const d of districts) {
        const a = (2 * Math.PI * d.w) / PERIOD;
        const dx = cx + Math.cos(a) * R;
        const dy = cy + Math.sin(a) * R;
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.arc(dx, dy, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillText(
          d.label,
          cx + Math.cos(a) * (R + 10),
          cy + Math.sin(a) * (R + 10),
        );
      }
      const pa = (2 * Math.PI * playerW) / PERIOD;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx + Math.cos(pa) * R, cy + Math.sin(pa) * R, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.4)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(pa) * R, cy + Math.sin(pa) * R, 8, 0, Math.PI * 2);
      ctx.stroke();
    };

    // ========== INTRO TOAST ==========
    showToastRef.current(progression.level.name, progression.level.flavor);

    // ========== MAIN LOOP ==========
    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      const time = Date.now() * 0.001;
      frame++;

      const mech = progression.mechanics;

      if (isLocked || touchDevice) {
        // Drive
        if (keys["w"] || mobileKeys["w"]) {
          speed = Math.min(speed + acceleration, maxSpeed);
        } else if (keys["s"] || mobileKeys["s"]) {
          speed = Math.max(speed - braking, -maxSpeed * 0.4);
        } else {
          if (speed > 0) speed = Math.max(0, speed - friction);
          if (speed < 0) speed = Math.min(0, speed + friction);
        }

        if (Math.abs(speed) > 0.05) {
          const turnMult = speed > 0 ? 1 : -1;
          if (keys["a"] || mobileKeys["a"])
            carAngleXZ += turnSpeedXZ * turnMult;
          if (keys["d"] || mobileKeys["d"])
            carAngleXZ -= turnSpeedXZ * turnMult;
        }

        // 4D steering — gated until level 02
        if (mech.wSteering) {
          if (keys["q"] || mobileKeys["q"]) {
            carAngleW = Math.min(carAngleW + turnSpeedW, maxWAngle);
          } else if (keys["e"] || mobileKeys["e"]) {
            carAngleW = Math.max(carAngleW - turnSpeedW, -maxWAngle);
          } else {
            if (carAngleW > 0.01) carAngleW -= turnSpeedW * 0.3;
            else if (carAngleW < -0.01) carAngleW += turnSpeedW * 0.3;
            else carAngleW = 0;
          }
        } else {
          if ((keys["q"] || keys["e"]) && !hintedLockedSteering) {
            hintedLockedSteering = true;
            showToastRef.current(
              "4D steering: OFFLINE",
              "The wheels don't turn that way yet. Finish Wake Up first.",
            );
          }
          carAngleW = 0;
        }

        if ((keys[" "] || mobileKeys[" "]) && isGrounded) {
          verticalVelocity = jumpForce;
          isGrounded = false;
        }

        const xzComponent = Math.cos(carAngleW);
        const wComponent = Math.sin(carAngleW);
        playerX += Math.sin(carAngleXZ) * speed * xzComponent;
        playerZ += Math.cos(carAngleXZ) * speed * xzComponent;
        playerW += speed * wComponent;

        // The topology moment: clamped line vs endless ring
        if (mech.wrap) {
          const prevW = playerW;
          playerW = wrapW(playerW, PERIOD);
          if (Math.abs(playerW - prevW) > PERIOD / 4) {
            fireEvent("wrap");
            if (!hasWrapped) {
              hasWrapped = true;
              showToastRef.current(
                "Around the fourth dimension",
                "You left one side of W and arrived from the other. The Antipode was never far.",
              );
            }
          }
        } else if (time < wClampGraceUntil) {
          // Fresh out of a portal: the seam is briefly visitable, then the
          // boundary reasserts itself until The Loop unlocks.
          playerW = wrapW(playerW, PERIOD);
        } else {
          if (playerW > world.wClamp) {
            playerW = world.wClamp;
            carAngleW *= 0.5;
          }
          if (playerW < -world.wClamp) {
            playerW = -world.wClamp;
            carAngleW *= 0.5;
          }
        }

        // Gravity + ground
        verticalVelocity -= gravity;
        playerY += verticalVelocity;
        const collision = checkPlatformCollision(
          playerX,
          playerY,
          playerZ,
          playerW,
        );
        if (collision.onGround && playerY <= collision.groundY + 1.5) {
          playerY = collision.groundY + 0.5;
          verticalVelocity = 0;
          isGrounded = true;
          if (collision.onRamp && speed > 0.3) {
            verticalVelocity += speed * 0.3;
            isGrounded = false;
          }
        } else {
          isGrounded = false;
        }

        // Fall reset
        if (playerY < -40) {
          playerX = world.spawn.x;
          playerY = world.spawn.y + 3;
          playerZ = world.spawn.z;
          playerW = world.spawn.w;
          speed = 0;
          verticalVelocity = 0;
        }

        // XZ bounds
        const BOUND = 72;
        if (playerX > BOUND) {
          playerX = BOUND;
          speed *= -0.5;
        }
        if (playerX < -BOUND) {
          playerX = -BOUND;
          speed *= -0.5;
        }
        if (playerZ > BOUND) {
          playerZ = BOUND;
          speed *= -0.5;
        }
        if (playerZ < -BOUND) {
          playerZ = -BOUND;
          speed *= -0.5;
        }

        // Buildings push-out (ring slice)
        for (const b of buildings) {
          const slice = getRingSlice(b.w, b.wExtent, playerW, PERIOD);
          if (!slice.visible || slice.scale <= 0.3) continue;
          const sHW = (b.width / 2) * (0.4 + slice.scale * 0.6) + 2;
          const sHD = (b.depth / 2) * (0.4 + slice.scale * 0.6) + 2;
          if (
            playerX > b.x - sHW &&
            playerX < b.x + sHW &&
            playerZ > b.z - sHD &&
            playerZ < b.z + sHD &&
            playerY < b.height + 2
          ) {
            const dx = playerX - b.x;
            const dz = playerZ - b.z;
            if (Math.abs(dx / sHW) > Math.abs(dz / sHD)) {
              playerX = b.x + (dx > 0 ? sHW : -sHW);
            } else {
              playerZ = b.z + (dz > 0 ? sHD : -sHD);
            }
            speed *= 0.3;
          }
        }

        // Rings
        for (const r of rings) {
          if (r.collected) continue;
          const dXZ = Math.hypot(playerX - r.x, playerZ - r.z);
          const dY = Math.abs(playerY + 1 - r.y);
          if (dXZ < 3 && dY < 3 && ringWDistance(playerW, r.w, PERIOD) < 2.5) {
            r.collected = true;
            r.mesh.visible = false;
            money += 10;
            ringsCollected++;
            fireEvent("collect", { absW: Math.abs(playerW) });
          }
        }

        // Portals
        const teleported = portalSystem.tryTeleport(
          { x: playerX, y: playerY, z: playerZ, w: playerW },
          PERIOD,
          time,
        );
        if (teleported) {
          playerX = teleported.to.x;
          playerY = teleported.to.y + 1;
          playerZ = teleported.to.z;
          playerW = wrapW(teleported.to.w, PERIOD);
          speed = Math.max(speed, 0.8);
          wClampGraceUntil = time + 2.5;
          fireEvent("portal");
          showToastRef.current("Shortcut", "You were already there.");
        }
      }

      // ---- Per-frame slice visibility ----
      for (const plat of platforms) {
        const slice = getRingSlice(plat.w, plat.wExtent, playerW, PERIOD);
        if (!slice.visible) {
          plat.mesh.visible = false;
          continue;
        }
        plat.mesh.visible = true;
        const s = 0.3 + slice.scale * 0.7;
        plat.mesh.scale.set(s, 1, s);
        (plat.mesh.material as THREE.MeshLambertMaterial).opacity =
          0.35 + slice.scale * 0.65;
      }
      for (const b of buildings) {
        const slice = getRingSlice(b.w, b.wExtent, playerW, PERIOD);
        b.mesh.visible = slice.visible;
        if (slice.visible) {
          const s = 0.3 + slice.scale * 0.7;
          b.mesh.scale.set(s, 1, s);
          (b.mesh.material as THREE.MeshLambertMaterial).opacity =
            slice.opacity;
        }
      }
      for (const d of decos) {
        const slice = getRingSlice(d.w, d.wExtent, playerW, PERIOD);
        d.mesh.visible = slice.visible;
        if (slice.visible) {
          const s = Math.max(0.05, slice.scale);
          d.mesh.scale.setScalar(s);
          d.mesh.rotation.y = time * 0.3;
        }
      }
      for (const r of rings) {
        if (r.collected) continue;
        const wd = ringWDistance(playerW, r.w, PERIOD);
        r.mesh.visible = wd < 8;
        (r.mesh.material as THREE.MeshLambertMaterial).opacity = Math.max(
          0.1,
          1 - wd / 8,
        );
        r.mesh.rotation.z = time * 1.5;
        r.mesh.position.y = r.y + Math.sin(time * 2 + r.x) * 0.3;
      }
      for (const po of portalObjs) {
        const wd = ringWDistance(playerW, po.w, PERIOD);
        po.group.visible = wd < 12;
        if (progression.mechanics.portals) {
          po.disc.rotation.z = time * 2;
          (po.disc.material as THREE.MeshBasicMaterial).opacity =
            0.2 + Math.sin(time * 3) * 0.1;
        } else {
          (po.disc.material as THREE.MeshBasicMaterial).opacity = 0.05;
        }
      }

      // Build ghost follows the car's nose
      if (buildMode && mech.build) {
        const { gx, gy, gz } = buildTarget();
        ghost.position.set(gx, gy, gz);
        const tier = Math.min(selectedTier, mech.materialTier);
        const def = MATERIAL_TIERS[tier];
        (ghost.material as THREE.MeshBasicMaterial).color.setHex(
          tier === 4
            ? anomalyColorForW(playerW, PERIOD)
            : def.colors[blockCounter % def.colors.length],
        );
      }

      // Car transform
      carGroup.position.set(playerX, playerY, playerZ);
      carGroup.rotation.y = carAngleXZ;
      carGroup.rotation.x = isGrounded ? 0 : -verticalVelocity * 0.3;
      hyperWheel.rotation.y = carAngleW * 3;

      // Camera
      const camDist = 15 + Math.abs(speed) * 8;
      const camHeight = 6 + (isGrounded ? 0 : 4);
      camera.position.lerp(
        new THREE.Vector3(
          playerX - Math.sin(camYaw) * camDist,
          playerY + camHeight + camPitch * 10,
          playerZ - Math.cos(camYaw) * camDist,
        ),
        0.1,
      );
      camera.lookAt(playerX, playerY + 2, playerZ);

      drawWIndicator();

      if (frame % 6 === 0) {
        setStats({
          money,
          rings: ringsCollected,
          wPos: Math.round(playerW * 10) / 10,
          speed: Math.round(Math.abs(speed) * 100),
          levelName: progression.level.name,
          objective: progression.objectiveText,
          wSteering: mech.wSteering,
          portals: mech.portals,
          wrap: mech.wrap,
          build: mech.build,
          buildMode,
          tier: selectedTier,
          materialTier: mech.materialTier,
        });
      }

      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener(
        "pointerlockchange",
        handlePointerLockChange,
      );
      renderer.domElement.removeEventListener("click", handleClick);
      renderer.domElement.removeEventListener("mousedown", handleMouseDown);
      mountNode.removeChild(renderer.domElement);
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shareUrl = () => {
    const url = `${window.location.origin}/kaivos?seed=${seed}`;
    navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  const newWorld = () => {
    const s = randomSeedString();
    window.localStorage.setItem("kaivos-seed", s);
    window.location.href = `/kaivos?seed=${s}`;
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "#040818" }}>
      <div ref={mountRef} style={{ position: "absolute", inset: 0 }} />

      {/* Title + seed */}
      <div
        style={{
          position: "absolute",
          top: 16,
          left: 16,
          fontFamily: "monospace",
          color: "#aaccff",
          zIndex: 10,
        }}
      >
        <div style={{ fontSize: 18, fontWeight: "bold", letterSpacing: 2 }}>
          KAIVOS
        </div>
        <div style={{ fontSize: 11, color: "#5577aa", marginTop: 2 }}>
          seed: {seed}
        </div>
        <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
          <button
            onClick={shareUrl}
            style={{
              background: "rgba(0,40,80,0.7)",
              border: "1px solid #0088ff",
              color: "#88ccff",
              fontFamily: "monospace",
              fontSize: 11,
              padding: "4px 10px",
              borderRadius: 4,
              cursor: "pointer",
            }}
          >
            {copied ? "copied!" : "share seed"}
          </button>
          <button
            onClick={newWorld}
            style={{
              background: "rgba(40,0,40,0.7)",
              border: "1px solid #ff00aa",
              color: "#ff88cc",
              fontFamily: "monospace",
              fontSize: 11,
              padding: "4px 10px",
              borderRadius: 4,
              cursor: "pointer",
            }}
          >
            new world
          </button>
        </div>
      </div>

      {/* Level + objective */}
      <div
        style={{
          position: "absolute",
          top: 16,
          left: "50%",
          transform: "translateX(-50%)",
          textAlign: "center",
          fontFamily: "monospace",
          zIndex: 10,
          pointerEvents: "none",
        }}
      >
        <div style={{ color: "#ffcc33", fontSize: 14, fontWeight: "bold" }}>
          {stats.levelName}
        </div>
        <div style={{ color: "#88ffcc", fontSize: 12, marginTop: 3 }}>
          {stats.objective}
        </div>
      </div>

      {/* Toast (level intro / teaching moment) */}
      {toast && (
        <div
          key={toast.id}
          style={{
            position: "absolute",
            top: 70,
            left: "50%",
            transform: "translateX(-50%)",
            maxWidth: 480,
            background: "rgba(4,10,30,0.92)",
            border: "1px solid #ffcc33",
            borderRadius: 8,
            padding: "12px 18px",
            fontFamily: "monospace",
            zIndex: 20,
            pointerEvents: "none",
          }}
        >
          <div style={{ color: "#ffcc33", fontSize: 13, fontWeight: "bold" }}>
            {toast.title}
          </div>
          <div style={{ color: "#ccddee", fontSize: 12, marginTop: 4 }}>
            {toast.text}
          </div>
        </div>
      )}

      {/* Money */}
      <div
        style={{
          position: "absolute",
          top: 16,
          right: 16,
          fontFamily: "monospace",
          color: "#ffff66",
          fontSize: 16,
          zIndex: 10,
        }}
      >
        ${stats.money} · ◎ {stats.rings}
      </div>

      {/* W indicator */}
      <div
        style={{
          position: "absolute",
          bottom: 16,
          left: 16,
          background: "rgba(4,10,30,0.8)",
          border: "1px solid #334466",
          borderRadius: 8,
          padding: 8,
          zIndex: 10,
          textAlign: "center",
        }}
      >
        <canvas ref={wRingRef} width={110} height={110} />
        <div
          style={{
            fontFamily: "monospace",
            fontSize: 10,
            color: "#88aacc",
            marginTop: 2,
          }}
        >
          W {stats.wPos > 0 ? "+" : ""}
          {stats.wPos}
          {stats.wrap ? " · ring" : " · line"}
        </div>
      </div>

      {/* Adaptive controls help: mechanics appear as they unlock */}
      {!isTouch && (
        <div
          style={{
            position: "absolute",
            bottom: 16,
            right: 16,
            background: "rgba(4,10,30,0.7)",
            borderRadius: 6,
            padding: "8px 12px",
            fontFamily: "monospace",
            fontSize: 11,
            color: "#667788",
            zIndex: 10,
            textAlign: "right",
          }}
        >
          <div>WASD drive · SPACE jump</div>
          <div style={{ color: stats.wSteering ? "#ff88ff" : "#445" }}>
            Q/E 4D wheel{stats.wSteering ? "" : " — offline"}
          </div>
          {stats.portals && (
            <div style={{ color: "#66ccff" }}>hoops are doors</div>
          )}
          {stats.wrap && <div style={{ color: "#ffcc33" }}>W is a loop</div>}
          {stats.build && (
            <div style={{ color: "#88ff88" }}>
              B build · X remove · 1-5 material
            </div>
          )}
        </div>
      )}

      {/* Build palette */}
      {stats.build && stats.buildMode && (
        <div
          style={{
            position: "absolute",
            bottom: 16,
            left: "50%",
            transform: "translateX(-50%)",
            display: "flex",
            gap: 8,
            zIndex: 10,
          }}
        >
          {MATERIAL_TIERS.slice(0, stats.materialTier + 1).map((t, i) => (
            <div
              key={t.tier}
              style={{
                fontFamily: "monospace",
                fontSize: 10,
                padding: "4px 8px",
                borderRadius: 4,
                border: `1px solid ${i === stats.tier ? "#fff" : "#334"}`,
                background:
                  i === stats.tier
                    ? "rgba(80,80,120,0.8)"
                    : "rgba(10,10,30,0.7)",
                color: "#dde",
              }}
            >
              {i + 1} {t.name}
            </div>
          ))}
        </div>
      )}

      {/* Click to start overlay */}
      {!locked && !isTouch && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 5,
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              fontFamily: "monospace",
              color: "#aaccff",
              fontSize: 16,
              background: "rgba(4,10,30,0.85)",
              padding: "16px 28px",
              borderRadius: 8,
              border: "1px solid #334466",
            }}
          >
            click to drive
          </div>
        </div>
      )}

      <a
        href="/"
        style={{
          position: "absolute",
          top: 52,
          right: 16,
          zIndex: 10,
          color: "#5577aa",
          fontFamily: "monospace",
          fontSize: 12,
          textDecoration: "none",
        }}
      >
        ← home
      </a>

      <MobileControls
        showMissionButton={stats.build}
        show4DButtons={stats.wSteering}
        onMove={({ x, y }) => {
          const k = mobileKeysRef.current;
          k["w"] = y < -0.25;
          k["s"] = y > 0.25;
          k["a"] = x < -0.25;
          k["d"] = x > 0.25;
        }}
        onAction={(action) => {
          if (action === "brake") mobileKeysRef.current[" "] = true;
          if (action === "mission") buildToggleRef.current();
          if (action === "interact") placeRef.current();
        }}
        onActionEnd={(action) => {
          if (action === "brake") mobileKeysRef.current[" "] = false;
        }}
        onAction4D={(action) => {
          if (action === "steerWIn") mobileKeysRef.current["q"] = true;
          if (action === "steerWOut") mobileKeysRef.current["e"] = true;
        }}
        onAction4DEnd={(action) => {
          if (action === "steerWIn") mobileKeysRef.current["q"] = false;
          if (action === "steerWOut") mobileKeysRef.current["e"] = false;
        }}
      />
    </div>
  );
}
