import {
  createKaivosView,
  type BeaconSpec,
  type KaivosView,
} from "./KaivosView";
import {
  CAR_HEIGHT,
  CAR_RADIUS,
  STEP_UP,
  footprintScale,
  resolveWalls,
  SOLID_MIN_SCALE,
  solidTopAt,
  speedAfterContact,
  type Solid,
} from "./Collision4D";
import {
  anomalyColorForW,
  BlueprintStore,
  captureBlueprint,
  DiffLayer,
  generateWorld,
  MATERIAL_TIERS,
  placeBlueprint,
  type BlockSpec,
  type BlueprintSpec,
  type PlatformSpec,
} from "./WorldSeed";
import { PortalSystem, getRingSlice, ringWDistance, wrapW } from "./Topology4D";
import {
  ProgressionManager,
  type GoalType,
  type LevelDef,
  type Mechanics,
} from "./Progression4D";
import {
  describeGuide,
  nearestTarget,
  targetsForGoal,
  type GuideInfo,
} from "./Guidance";
import { getStyle, type StyleDef } from "./Styles";

const FIXED_DT = 1 / 60;
const MAX_FRAME_DT = 0.1;
const MAX_STEPS = 5;
const MAX_SPEED = 0.75;
const REVERSE_SPEED = 0.3;
const ACCEL = 0.035;
const BRAKE = 0.06;
const FRICTION = 0.01;
const GRAVITY = 0.025;
const JUMP_SPEED = 0.6;
const SNAP_DOWN = 0.7;
const W_RATE = 6;
const WORLD_LIMIT = 72;
const BLOCK_W_EXTENT = 2.5;
const BLOCK_SIZE = 4;

export interface KaivosStats {
  levelId: string;
  levelName: string;
  objective: string;
  mechanics: Mechanics;
  money: number;
  rings: number;
  w: number;
  speed: number;
  grounded: boolean;
  buildMode: boolean;
  tier: number;
  blocks: number;
  blueprintBlocks: number;
  guide: GuideInfo | null;
  paused: boolean;
}

export interface KaivosEngineOptions {
  container: HTMLElement;
  seed: string;
  styleId?: string;
  levelId?: string;
  debug?: boolean;
  onStats?: (stats: KaivosStats) => void;
  onToast?: (message: string) => void;
  onLevelStart?: (level: LevelDef) => void;
  onLevelComplete?: (level: LevelDef, next: LevelDef | null) => void;
}

export interface KaivosEngine {
  destroy(): void;
  setStyle(id: string): void;
  startLevel(id: string, options?: { reset?: boolean }): boolean;
  recall(): void;
  setKey(key: string, down: boolean): void;
  toggleBuild(): void;
  place(): boolean;
  removeNearest(): boolean;
  copyBlueprint(): boolean;
  pasteBlueprint(): boolean;
  setPaused(paused: boolean): void;
  setWCanvas(canvas: HTMLCanvasElement | null): void;
  getDebug(): KaivosDebugState;
}

interface KaivosDebugState {
  x: number;
  y: number;
  z: number;
  w: number;
  angle: number;
  speed: number;
  grounded: boolean;
  paused: boolean;
  levelId: string;
  cameraYaw: number;
  cameraPitch: number;
  cameraDistance: number;
  rings: boolean[];
  blocks: number;
}

interface KaivosDebugHandle {
  getState(): KaivosDebugState;
  setKey(key: string, down: boolean): void;
  teleport(pose: Partial<{ x: number; y: number; z: number; w: number }>): void;
  startLevel(id: string, options?: { reset?: boolean }): boolean;
}

declare global {
  interface Window {
    __kaivos?: KaivosDebugHandle;
  }
}

interface BuildTarget {
  x: number;
  y: number;
  z: number;
  w: number;
  color: number;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const approach = (value: number, target: number, amount: number) =>
  value < target
    ? Math.min(target, value + amount)
    : Math.max(target, value - amount);

const wrapPi = (angle: number) => {
  const twoPi = Math.PI * 2;
  return angle - twoPi * Math.floor((angle + Math.PI) / twoPi);
};

const isTypingTarget = (target: EventTarget | null) => {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return (
    tag === "input" ||
    tag === "textarea" ||
    tag === "select" ||
    target.isContentEditable
  );
};

function platformSolid(p: PlatformSpec): Solid | null {
  if (!p.isRamp) return null;
  return {
    x: p.x,
    z: p.z,
    hw: p.width / 2,
    hd: p.depth / 2,
    y0: p.y,
    y1: p.y + p.height,
    w: p.w,
    wExtent: p.wExtent,
    ramp: { dir: p.rampDir ?? 0, rise: p.height },
  };
}

function pointOnPlatform(
  x: number,
  z: number,
  p: PlatformSpec,
  footprintScaleValue: number,
) {
  return (
    Math.abs(x - p.x) <= (p.width / 2) * footprintScaleValue &&
    Math.abs(z - p.z) <= (p.depth / 2) * footprintScaleValue
  );
}

export function createKaivosEngine(options: KaivosEngineOptions): KaivosEngine {
  const { container, seed, debug = false } = options;
  const world = generateWorld(seed);
  const period = world.wPeriod;
  let style: StyleDef = getStyle(options.styleId);
  const view: KaivosView = createKaivosView(container, world, style);
  const progression = new ProgressionManager(options.levelId);
  const portals = new PortalSystem();
  for (const p of world.portals) {
    portals.addPortal({
      id: p.id,
      from: { x: p.x, y: p.y, z: p.z, w: p.w },
      to: { x: p.tx, y: p.ty, z: p.tz, w: p.tw },
      radius: p.radius,
      active: false,
    });
  }

  const diffs = DiffLayer.loadFromStorage(seed);
  let blocks = diffs.materialize();
  for (const block of blocks) view.addBlock(block);

  const staticSolids: Solid[] = [
    ...world.buildings.map((b): Solid => ({
      x: b.x,
      z: b.z,
      hw: b.width / 2,
      hd: b.depth / 2,
      y0: 0,
      y1: b.height,
      w: b.w,
      wExtent: b.wExtent,
    })),
    ...world.platforms
      .map(platformSolid)
      .filter((solid): solid is Solid => solid !== null),
  ];

  const keys = new Set<string>();
  const ringCollected = world.rings.map(() => false);
  let x = world.spawn.x;
  let feetY = world.spawn.y;
  let z = world.spawn.z;
  let w = world.spawn.w;
  let angle = Math.PI;
  let speed = 0;
  let verticalSpeed = 0;
  let wVelocity = 0;
  let grounded = false;
  let lastRise = 0;
  let carPitch = 0;
  let jumpQueued = false;
  let paused = false;
  let buildMode = false;
  let selectedTier = 0;
  let money = 0;
  let blockSequence = 0;
  let blueprint: BlueprintSpec | null = BlueprintStore.load();
  let simTime = 0;
  let lastWGravityGrace = -Infinity;
  let stuckFor = 0;
  let lastStuckToast = -Infinity;
  let lastWallToast = -Infinity;
  let lastWOfflineToast = -Infinity;
  let lastGuide: GuideInfo | null = null;
  let wCanvas: HTMLCanvasElement | null = null;

  let camYaw = angle;
  let camYawOffset = 0;
  let camPitch = 0.38;
  let camDistance = 14;
  let camFocusY = feetY + 1.8;
  let occlusionScale = 1;
  let lastLookInput = -Infinity;
  let cameraInitialized = false;
  let pointer:
    | {
        id: number;
        startX: number;
        startY: number;
        x: number;
        y: number;
        moved: boolean;
      }
    | undefined;

  let raf = 0;
  let destroyed = false;
  let accumulator = 0;
  let lastFrame = performance.now();
  let lastStatsAt = -Infinity;
  let renderFrames = 0;

  const toast = (message: string) => options.onToast?.(message);

  function blockSolid(block: BlockSpec): Solid {
    const half = block.size / 2;
    return {
      x: block.x,
      z: block.z,
      hw: half,
      hd: half,
      y0: block.y - half,
      y1: block.y + half,
      w: block.w,
      wExtent: BLOCK_W_EXTENT,
    };
  }

  function collisionSolids(): Solid[] {
    return [...staticSolids, ...blocks.map(blockSolid)];
  }

  function supportHeight(
    px: number,
    pz: number,
    playerW: number,
    maxTop = Infinity,
  ): number {
    let top = 0;
    for (const p of world.platforms) {
      const slice = getRingSlice(p.w, p.wExtent, playerW, period);
      if (!slice.visible || slice.scale <= SOLID_MIN_SCALE) continue;
      const scale = footprintScale(slice.scale);
      if (!pointOnPlatform(px, pz, p, scale)) continue;
      const surface = solidTopAt(
        {
          x: p.x,
          z: p.z,
          hw: p.width / 2,
          hd: p.depth / 2,
          y0: p.y,
          y1: p.y + p.height,
          w: p.w,
          wExtent: p.wExtent,
          ramp: p.isRamp ? { dir: p.rampDir ?? 0, rise: p.height } : undefined,
        },
        px,
        pz,
        scale,
      );
      if (surface <= maxTop) top = Math.max(top, surface);
    }
    for (const block of blocks) {
      const slice = getRingSlice(block.w, BLOCK_W_EXTENT, playerW, period);
      if (!slice.visible || slice.scale <= SOLID_MIN_SCALE) continue;
      const half = (block.size / 2) * footprintScale(slice.scale);
      if (Math.abs(px - block.x) > half || Math.abs(pz - block.z) > half)
        continue;
      const surface = block.y + block.size / 2;
      if (surface <= maxTop) top = Math.max(top, surface);
    }
    return top;
  }

  function buildTarget(): BuildTarget {
    const targetX = Math.round((x + Math.sin(angle) * 7) / 2) * 2;
    const targetZ = Math.round((z + Math.cos(angle) * 7) / 2) * 2;
    const targetW = Math.round(w);
    let base = supportHeight(targetX, targetZ, targetW);
    for (const block of blocks) {
      if (
        Math.abs(block.x - targetX) < BLOCK_SIZE / 2 &&
        Math.abs(block.z - targetZ) < BLOCK_SIZE / 2 &&
        ringWDistance(block.w, targetW, period) < 0.5
      ) {
        base = Math.max(base, block.y + block.size / 2);
      }
    }
    const material = MATERIAL_TIERS[selectedTier] ?? MATERIAL_TIERS[0];
    return {
      x: targetX,
      z: targetZ,
      y: base + BLOCK_SIZE / 2,
      w: targetW,
      color:
        selectedTier === 4
          ? anomalyColorForW(targetW, period)
          : material.colors[blockSequence % material.colors.length],
    };
  }

  function resetPose() {
    x = world.spawn.x;
    feetY = world.spawn.y;
    z = world.spawn.z;
    w = world.spawn.w;
    angle = Math.PI;
    speed = 0;
    verticalSpeed = 0;
    wVelocity = 0;
    grounded = false;
    carPitch = 0;
    lastRise = 0;
    camYawOffset = 0;
    camYaw = angle;
    camFocusY = feetY + 1.8;
    cameraInitialized = false;
    jumpQueued = false;
  }

  function finishEvent(type: GoalType) {
    const result = progression.onEvent(type);
    if (!result.completed) return;
    completeLevel(result.level, result.next);
  }

  function finishCollect(index: number) {
    const ring = world.rings[index];
    const result = progression.onEvent("collect", {
      absW: Math.abs(ring.w),
      tier: ring.tier,
    });
    money += 10;
    if (result.completed) completeLevel(result.level, result.next);
  }

  function completeLevel(level: LevelDef, next: LevelDef | null) {
    options.onLevelComplete?.(level, next);
    if (next) {
      beginLevel(next.id, { reset: false, announce: false });
      toast(`✓ ${level.name} complete. Next: ${next.flavor}`);
    } else {
      toast(`✓ ${level.name} complete.`);
    }
    emitStats();
  }

  function beginLevel(
    id: string,
    { reset, announce }: { reset: boolean; announce: boolean },
  ): boolean {
    if (!progression.setLevel(id)) return false;
    const mechanics = progression.mechanics;
    ringCollected.fill(false);
    portals.setActive(mechanics.portals);
    selectedTier = Math.min(selectedTier, mechanics.materialTier);
    if (!mechanics.build) buildMode = false;
    keys.clear();
    if (reset) resetPose();
    options.onLevelStart?.(progression.level);
    if (announce) toast(progression.level.flavor);
    if (!progression.level.goal) {
      options.onLevelComplete?.(progression.level, null);
    }
    emitStats();
    return true;
  }

  function recall() {
    resetPose();
    toast("Recalled to the plaza.");
    emitStats();
  }

  function setTier(tier: number) {
    const next = clamp(Math.floor(tier), 0, progression.mechanics.materialTier);
    if (tier > progression.mechanics.materialTier) {
      toast(
        `Material locked. Reach ${MATERIAL_TIERS[tier]?.unlockedAtLevel ?? "a later level"}.`,
      );
      return;
    }
    selectedTier = next;
    emitStats();
  }

  function toggleBuild() {
    if (!progression.mechanics.build) {
      toast("Build mode unlocks in The Garden.");
      return;
    }
    buildMode = !buildMode;
    emitStats();
  }

  function place(): boolean {
    if (!progression.mechanics.build || !buildMode || paused) return false;
    const target = buildTarget();
    const id = `b-${Date.now().toString(36)}-${blockSequence++}`;
    const block: BlockSpec = {
      id,
      x: target.x,
      y: target.y,
      z: target.z,
      w: target.w,
      size: BLOCK_SIZE,
      color: target.color,
      tier: selectedTier,
    };
    diffs.apply({ id: `e-${id}`, kind: "place", block, t: Date.now() });
    diffs.saveToStorage(seed);
    blocks.push(block);
    view.addBlock(block);
    const result = progression.onEvent("build");
    if (result.completed) completeLevel(result.level, result.next);
    emitStats();
    return true;
  }

  function removeNearest(): boolean {
    if (!progression.mechanics.build || !buildMode || paused) return false;
    const target = buildTarget();
    let nearest: BlockSpec | null = null;
    let bestScore = Infinity;
    for (const block of blocks) {
      if (ringWDistance(block.w, w, period) >= 3) continue;
      const horizontal = Math.hypot(block.x - target.x, block.z - target.z);
      const score = horizontal - block.y * 0.01;
      if (score < bestScore && horizontal <= 8) {
        bestScore = score;
        nearest = block;
      }
    }
    if (!nearest) return false;
    const id = `r-${nearest.id}-${Date.now().toString(36)}`;
    diffs.apply({ id, kind: "remove", targetId: nearest.id, t: Date.now() });
    diffs.saveToStorage(seed);
    blocks = blocks.filter((block) => block.id !== nearest?.id);
    view.removeBlock(nearest.id);
    emitStats();
    return true;
  }

  function copyStructure(): boolean {
    if (!progression.mechanics.build || !buildMode || paused) return false;
    const target = buildTarget();
    const next = captureBlueprint(
      blocks,
      { x: target.x, y: target.y, z: target.z, w: target.w },
      angle,
      period,
    );
    if (!next) {
      toast("No connected build nearby. Drive closer, then press C.");
      return false;
    }
    blueprint = next;
    const persisted = BlueprintStore.save(next);
    toast(
      persisted
        ? `Copied ${next.blocks.length} blocks. Press V to clone it anywhere.`
        : `Copied ${next.blocks.length} blocks for this session. Browser storage is blocked.`,
    );
    emitStats();
    return true;
  }

  function pasteStructure(): boolean {
    if (!progression.mechanics.build || !buildMode || paused || !blueprint)
      return false;
    const target = buildTarget();
    const anchor = { x: target.x, y: target.y, z: target.z, w: target.w };
    const additions = placeBlueprint(blueprint, anchor, angle, period);
    const cloneCells = new Set<string>();
    const duplicate = additions.some((addition) => {
      const key = `${Math.round(addition.x / 0.5)}:${Math.round(
        addition.y / 0.5,
      )}:${Math.round(addition.z / 0.5)}:${Math.round(addition.w / 0.5)}`;
      if (cloneCells.has(key)) return true;
      cloneCells.add(key);
      return false;
    });
    const blocked = additions.some(
      (addition) =>
        Math.abs(addition.x) > WORLD_LIMIT ||
        Math.abs(addition.z) > WORLD_LIMIT ||
        addition.y < 0 ||
        addition.y > 90 ||
        blocks.some(
          (block) =>
            Math.abs(block.x - addition.x) < 0.5 &&
            Math.abs(block.y - addition.y) < 0.5 &&
            Math.abs(block.z - addition.z) < 0.5 &&
            ringWDistance(block.w, addition.w, period) < 0.5,
        ) ||
        staticSolids.some(
          (solid) =>
            ringWDistance(solid.w, addition.w, period) <
              solid.wExtent + BLOCK_W_EXTENT &&
            Math.abs(solid.x - addition.x) <
              solid.hw + addition.size / 2 &&
            Math.abs(solid.z - addition.z) <
              solid.hd + addition.size / 2 &&
            Math.max(addition.y - addition.size / 2, solid.y0) <
              Math.min(addition.y + addition.size / 2, solid.y1),
        ),
    );
    if (duplicate || blocked) {
      toast("Blueprint blocked here. Move the clone into open space.");
      return false;
    }

    const crossedSeam = blueprint.blocks.some((block) => {
      const rawW = anchor.w + block.w;
      return Math.abs(rawW - wrapW(rawW, period)) > period / 2;
    });
    for (const addition of additions) {
      const id = `b-${Date.now().toString(36)}-${blockSequence++}`;
      const block: BlockSpec = { id, ...addition };
      diffs.apply({ id: `e-${id}`, kind: "place", block, t: Date.now() });
      blocks.push(block);
      view.addBlock(block);
    }
    diffs.saveToStorage(seed);
    const result = progression.onEvent("build");
    if (result.completed) completeLevel(result.level, result.next);
    toast(
      crossedSeam
        ? `Pasted ${additions.length} blocks through the Klein seam — the clone is mirrored.`
        : `Pasted ${additions.length} blocks. Press V again to repeat.`,
    );
    emitStats();
    return true;
  }

  function stepW(dtSeconds: number) {
    if (!progression.mechanics.wSteering) {
      wVelocity = 0;
      return;
    }
    const direction = Number(keys.has("q")) - Number(keys.has("e"));
    const speedFactor = 0.4 + 0.6 * Math.min(1, Math.abs(speed) / MAX_SPEED);
    const targetVelocity = direction * W_RATE * speedFactor;
    wVelocity += (targetVelocity - wVelocity) * 0.2;
    if (Math.abs(wVelocity) < 0.001) wVelocity = 0;
    const canWrap = progression.mechanics.wrap || simTime < lastWGravityGrace;
    if (!direction) {
      if (!canWrap) w = clamp(w, -world.wClamp, world.wClamp);
      return;
    }

    const rawW = w + wVelocity * dtSeconds;
    w = canWrap
      ? wrapW(rawW, period)
      : clamp(rawW, -world.wClamp, world.wClamp);
    if (canWrap && Math.abs(rawW - w) > period / 2) finishEvent("wrap");
  }

  function collectRings() {
    for (let i = 0; i < world.rings.length; i++) {
      if (ringCollected[i]) continue;
      const ring = world.rings[i];
      if (Math.hypot(ring.x - x, ring.z - z) > 3.5) continue;
      if (Math.abs(feetY + 1.5 - ring.y) > 4) continue;
      if (ringWDistance(w, ring.w, period) > 2.5) continue;
      ringCollected[i] = true;
      finishCollect(i);
    }
  }

  function tryPortal() {
    const portal = portals.tryTeleport(
      { x, y: feetY + 0.5, z, w },
      period,
      simTime,
    );
    if (!portal) return;
    x = portal.to.x;
    feetY = portal.to.y + 1;
    z = portal.to.z;
    w = wrapW(portal.to.w, period);
    speed = clamp(speed, 0.35, MAX_SPEED);
    verticalSpeed = 0;
    grounded = false;
    lastWGravityGrace = simTime + 2.5;
    toast("Shortcut!");
    const result = progression.onEvent("portal");
    if (result.completed) completeLevel(result.level, result.next);
  }

  function stepPhysics() {
    const throttle = Number(keys.has("w")) - Number(keys.has("s"));
    if (throttle > 0) speed += ACCEL;
    else if (throttle < 0) {
      speed = speed > 0 ? speed - BRAKE : speed - ACCEL * 0.7;
    } else speed = approach(speed, 0, FRICTION);

    if (keys.has(" ")) speed = approach(speed, 0, BRAKE);
    speed = clamp(speed, -REVERSE_SPEED, MAX_SPEED);

    const steer = Number(keys.has("a")) - Number(keys.has("d"));
    const steerFactor =
      (0.4 + 1.6 * Math.min(1, Math.abs(speed) / MAX_SPEED)) *
      (1 - 0.2 * Math.min(1, Math.abs(speed) / MAX_SPEED));
    const reverse = speed < -0.02 ? -1 : 1;
    angle = wrapPi(angle + steer * 0.045 * steerFactor * reverse);

    if (jumpQueued && grounded) {
      verticalSpeed = JUMP_SPEED;
      grounded = false;
    }
    jumpQueued = false;

    stepW(FIXED_DT);

    let nextX = x + Math.sin(angle) * speed;
    let nextZ = z + Math.cos(angle) * speed;
    const collision = resolveWalls(
      nextX,
      nextZ,
      feetY,
      w,
      collisionSolids(),
      period,
      CAR_RADIUS,
      CAR_HEIGHT,
    );
    nextX = collision.x;
    nextZ = collision.z;
    if (collision.hit) {
      speed = speedAfterContact(
        speed,
        Math.sin(angle),
        Math.cos(angle),
        collision.nx,
        collision.nz,
      );
      if (
        simTime - lastWallToast > 8 &&
        Math.abs(speed) > 0.2 &&
        progression.mechanics.wSteering
      ) {
        toast(
          "Solid here. Walls only exist in their own W slice: hold Q or E to slide out.",
        );
        lastWallToast = simTime;
      }
    }
    nextX = clamp(nextX, -WORLD_LIMIT, WORLD_LIMIT);
    nextZ = clamp(nextZ, -WORLD_LIMIT, WORLD_LIMIT);

    const oldFeet = feetY;
    x = nextX;
    z = nextZ;
    if (grounded) {
      const support = supportHeight(x, z, w, feetY + STEP_UP);
      if (feetY - support <= SNAP_DOWN) {
        feetY = support;
        verticalSpeed = 0;
        lastRise = feetY - oldFeet;
      } else {
        grounded = false;
        verticalSpeed = Math.max(0, lastRise);
      }
    }

    if (!grounded) {
      const previousFeet = feetY;
      verticalSpeed -= GRAVITY;
      feetY += verticalSpeed;
      const support = supportHeight(x, z, w);
      if (verticalSpeed <= 0 && previousFeet >= support && feetY <= support) {
        feetY = support;
        verticalSpeed = 0;
        grounded = true;
        lastRise = 0;
      }
    }

    if (feetY < -40) {
      recall();
    }

    if (collision.hit && Math.abs(speed) < 0.08 && throttle !== 0) {
      stuckFor += FIXED_DT;
      if (stuckFor > 1.5 && simTime - lastStuckToast > 8) {
        toast("Stuck? Press R to recall, or slide along W with Q/E.");
        lastStuckToast = simTime;
      }
    } else {
      stuckFor = 0;
    }

    const desiredPitch = clamp(
      (lastRise / Math.max(0.2, Math.abs(speed))) * 0.8,
      -0.25,
      0.25,
    );
    carPitch += (desiredPitch - carPitch) * 0.15;
    tryPortal();
    collectRings();
  }

  function updateInputLook(dt: number) {
    const horizontal =
      Number(keys.has("arrowleft")) - Number(keys.has("arrowright"));
    const vertical =
      Number(keys.has("arrowup")) - Number(keys.has("arrowdown"));
    if (horizontal || vertical) {
      camYawOffset += horizontal * 1.8 * dt;
      camPitch = clamp(camPitch + vertical * 1.2 * dt, 0.12, 1.2);
      lastLookInput = simTime;
    } else if (simTime - lastLookInput > 1.5) {
      camYawOffset *= Math.exp(-dt * 2);
    }
  }

  function solidVisibleAtPoint(
    solid: Solid,
    px: number,
    py: number,
    pz: number,
  ): boolean {
    const slice = getRingSlice(solid.w, solid.wExtent, w, period);
    if (!slice.visible || slice.scale <= SOLID_MIN_SCALE) return false;
    const scale = footprintScale(slice.scale);
    if (
      Math.abs(px - solid.x) > solid.hw * scale ||
      Math.abs(pz - solid.z) > solid.hd * scale
    ) {
      return false;
    }
    const top = solidTopAt(solid, px, pz, scale);
    return py >= solid.y0 - 0.2 && py <= top + 0.2;
  }

  function updateCamera(dt: number) {
    updateInputLook(dt);
    const desiredYaw = angle + camYawOffset;
    camYaw += wrapPi(desiredYaw - camYaw) * (1 - Math.exp(-dt * 6));
    const distanceWanted = camDistance + Math.abs(speed) * 6;
    const focusX = x + Math.sin(camYaw) * 2.5;
    const focusZ = z + Math.cos(camYaw) * 2.5;
    camFocusY += (feetY + 1.8 - camFocusY) * (1 - Math.exp(-dt * 7));
    const desired = {
      x: focusX - Math.sin(camYaw) * distanceWanted * Math.cos(camPitch),
      y: camFocusY + distanceWanted * Math.sin(camPitch),
      z: focusZ - Math.cos(camYaw) * distanceWanted * Math.cos(camPitch),
    };

    let clear = 1;
    const solids = collisionSolids();
    for (let sample = 1; sample >= 0.25; sample -= 0.125) {
      const px = focusX + (desired.x - focusX) * sample;
      const py = camFocusY + (desired.y - camFocusY) * sample;
      const pz = focusZ + (desired.z - focusZ) * sample;
      if (solids.some((solid) => solidVisibleAtPoint(solid, px, py, pz))) {
        clear = Math.max(0.25, sample - 0.08);
        break;
      }
    }
    const cameraEase = clear < occlusionScale ? 0.35 : 0.04;
    occlusionScale += (clear - occlusionScale) * cameraEase;
    const cameraX = focusX + (desired.x - focusX) * occlusionScale;
    const cameraY = camFocusY + (desired.y - camFocusY) * occlusionScale;
    const cameraZ = focusZ + (desired.z - focusZ) * occlusionScale;
    const cameraBlend = cameraInitialized ? 1 - Math.exp(-dt * 10) : 1;
    view.camera.position.x += (cameraX - view.camera.position.x) * cameraBlend;
    view.camera.position.y += (cameraY - view.camera.position.y) * cameraBlend;
    view.camera.position.z += (cameraZ - view.camera.position.z) * cameraBlend;
    view.camera.lookAt(focusX, camFocusY, focusZ);
    cameraInitialized = true;
  }

  function updateGuide() {
    const targets = targetsForGoal(progression.level.goal, {
      rings: world.rings.map((ring, index) => ({
        ...ring,
        collected: ringCollected[index],
      })),
      portals: progression.mechanics.portals ? world.portals : [],
      period,
    });
    const target = nearestTarget(targets, x, z, w, period);
    lastGuide = target
      ? describeGuide(
          target,
          x,
          z,
          w,
          camYaw,
          period,
          progression.mechanics.wSteering,
        )
      : null;
    return targets;
  }

  function stats(): KaivosStats {
    return {
      levelId: progression.level.id,
      levelName: progression.level.name,
      objective: progression.objectiveText,
      mechanics: progression.mechanics,
      money,
      rings: ringCollected.filter(Boolean).length,
      w,
      speed: Math.round((Math.abs(speed) / MAX_SPEED) * 100),
      grounded,
      buildMode,
      tier: selectedTier,
      blocks: blocks.length,
      blueprintBlocks: blueprint?.blocks.length ?? 0,
      guide: lastGuide,
      paused,
    };
  }

  function emitStats() {
    options.onStats?.(stats());
  }

  function drawWIndicator() {
    if (!wCanvas) return;
    const size = 110;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (wCanvas.width !== size * ratio || wCanvas.height !== size * ratio) {
      wCanvas.width = size * ratio;
      wCanvas.height = size * ratio;
      wCanvas.style.width = `${size}px`;
      wCanvas.style.height = `${size}px`;
    }
    const context = wCanvas.getContext("2d");
    if (!context) return;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, size, size);
    context.lineWidth = 4;
    context.strokeStyle = "rgba(255,255,255,.35)";
    context.fillStyle = "rgba(2,6,18,.72)";
    context.beginPath();
    context.arc(55, 55, 48, 0, Math.PI * 2);
    context.fill();

    if (progression.mechanics.wrap) {
      context.beginPath();
      context.arc(55, 55, 35, 0, Math.PI * 2);
      context.strokeStyle = style.accent;
      context.stroke();
      const angleW = (w / period) * Math.PI * 2 - Math.PI / 2;
      context.fillStyle = "#ffffff";
      context.beginPath();
      context.arc(
        55 + Math.cos(angleW) * 35,
        55 + Math.sin(angleW) * 35,
        5,
        0,
        Math.PI * 2,
      );
      context.fill();
    } else {
      context.beginPath();
      context.moveTo(14, 55);
      context.lineTo(96, 55);
      context.stroke();
      context.fillStyle = "#ff4a4a";
      context.fillRect(12, 45, 4, 20);
      context.fillRect(94, 45, 4, 20);
      const markerX = 14 + ((w + world.wClamp) / (world.wClamp * 2)) * 82;
      context.fillStyle = "#ffffff";
      context.beginPath();
      context.arc(markerX, 55, 5, 0, Math.PI * 2);
      context.fill();
    }

    if (lastGuide) {
      const targetAngle =
        (lastGuide.wDelta / period) * Math.PI * 2 -
        Math.PI / 2 +
        (progression.mechanics.wrap ? (w / period) * Math.PI * 2 : 0);
      if (progression.mechanics.wrap) {
        context.fillStyle = "#ffcc33";
        context.save();
        context.translate(
          55 + Math.cos(targetAngle) * 27,
          55 + Math.sin(targetAngle) * 27,
        );
        context.rotate(Math.PI / 4);
        context.fillRect(-4, -4, 8, 8);
        context.restore();
      }
    }
    context.fillStyle = "rgba(255,255,255,.8)";
    context.font = "bold 12px ui-monospace, monospace";
    context.textAlign = "center";
    context.fillText(`W ${w.toFixed(1)}`, 55, 99);
  }

  function beaconSpecs(targets: ReturnType<typeof updateGuide>): BeaconSpec[] {
    return targets
      .filter((target) => target.hasXZ)
      .slice(0, 8)
      .map((target) => ({
        x: target.x,
        z: target.z,
        w: target.w,
        color:
          target.kind === "portal"
            ? (world.portals.find((p) => target.id === `portal-${p.id}`)
                ?.color ?? null)
            : null,
        primary: target.id === lastGuide?.id,
      }));
  }

  function renderFrame(now: number) {
    const dt = Math.min(MAX_FRAME_DT, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    if (!paused) {
      accumulator += dt;
      let steps = 0;
      while (accumulator >= FIXED_DT && steps < MAX_STEPS) {
        simTime += FIXED_DT;
        stepPhysics();
        accumulator -= FIXED_DT;
        steps++;
      }
      if (steps === MAX_STEPS) accumulator = 0;
    } else {
      accumulator = 0;
    }
    updateCamera(dt || FIXED_DT);
    const targets = updateGuide();
    view.sync({
      time: now / 1000,
      w,
      ringCollected,
      portalsActive: progression.mechanics.portals,
      car: {
        x,
        y: feetY,
        z,
        angle,
        pitch: carPitch,
        wSteer: clamp(wVelocity / W_RATE, -1, 1),
        hyperWheel: progression.mechanics.wSteering,
      },
      ghost: buildMode && progression.mechanics.build ? buildTarget() : null,
      beacons: beaconSpecs(targets),
    });
    view.render();
    renderFrames++;
    if (renderFrames % 3 === 0) drawWIndicator();
    if (now - lastStatsAt >= 100) {
      lastStatsAt = now;
      emitStats();
    }
    if (!destroyed) raf = requestAnimationFrame(renderFrame);
  }

  function setKey(rawKey: string, down: boolean) {
    const key = rawKey.toLowerCase();
    if (!down) {
      keys.delete(key);
      return;
    }
    const wasDown = keys.has(key);
    keys.add(key);
    if (key === " " && !wasDown) jumpQueued = true;
    if (
      (key === "q" || key === "e") &&
      !progression.mechanics.wSteering &&
      !wasDown &&
      simTime - lastWOfflineToast > 2
    ) {
      toast("4D steering is offline in this level.");
      lastWOfflineToast = simTime;
    }
    if (/^[1-5]$/.test(key) && !wasDown) setTier(Number(key) - 1);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (isTypingTarget(event.target)) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === "tab" || key === "escape") return;
    if (
      [" ", "arrowleft", "arrowright", "arrowup", "arrowdown"].includes(key)
    ) {
      event.preventDefault();
    }
    if (key === "r" && !event.repeat) recall();
    else if (key === "b" && !event.repeat) toggleBuild();
    else if (key === "x" && !event.repeat) removeNearest();
    else if (key === "c" && !event.repeat) copyStructure();
    else if (key === "v" && !event.repeat) pasteStructure();
    else if (key === "enter" && buildMode && !event.repeat) place();
    else setKey(key, true);
  }

  function onKeyUp(event: KeyboardEvent) {
    if (isTypingTarget(event.target)) return;
    setKey(event.key.toLowerCase(), false);
  }

  function onBlur() {
    keys.clear();
    jumpQueued = false;
  }

  function onPointerDown(event: PointerEvent) {
    (document.activeElement as HTMLElement | null)?.blur?.();
    pointer = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      moved: false,
    };
    view.camera.userData.pointerId = event.pointerId;
    const canvas = event.currentTarget as HTMLCanvasElement;
    canvas.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent) {
    if (!pointer || pointer.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    if (
      Math.hypot(
        event.clientX - pointer.startX,
        event.clientY - pointer.startY,
      ) > 5
    ) {
      pointer.moved = true;
    }
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    camYawOffset -= dx * 0.006;
    camPitch = clamp(camPitch + dy * 0.004, 0.12, 1.2);
    lastLookInput = simTime;
  }

  function onPointerUp(event: PointerEvent) {
    if (!pointer || pointer.id !== event.pointerId) return;
    const shouldPlace = buildMode && !pointer.moved;
    pointer = undefined;
    if (shouldPlace) place();
  }

  function onPointerCancel(event: PointerEvent) {
    if (pointer?.id === event.pointerId) pointer = undefined;
  }

  function onWheel(event: WheelEvent) {
    event.preventDefault();
    camDistance = clamp(camDistance + event.deltaY * 0.015, 7, 32);
    lastLookInput = simTime;
  }

  const canvas = container.querySelector("canvas");
  canvas?.addEventListener("pointerdown", onPointerDown);
  canvas?.addEventListener("pointermove", onPointerMove);
  canvas?.addEventListener("pointerup", onPointerUp);
  canvas?.addEventListener("pointercancel", onPointerCancel);
  canvas?.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);

  const resizeObserver =
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver(() => view.resize());
  resizeObserver?.observe(container);

  const debugState = (): KaivosDebugState => ({
    x,
    y: feetY,
    z,
    w,
    angle,
    speed,
    grounded,
    paused,
    levelId: progression.level.id,
    cameraYaw: camYaw,
    cameraPitch: camPitch,
    cameraDistance: camDistance,
    rings: [...ringCollected],
    blocks: blocks.length,
  });

  const engine: KaivosEngine = {
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      resizeObserver?.disconnect();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      canvas?.removeEventListener("pointerdown", onPointerDown);
      canvas?.removeEventListener("pointermove", onPointerMove);
      canvas?.removeEventListener("pointerup", onPointerUp);
      canvas?.removeEventListener("pointercancel", onPointerCancel);
      canvas?.removeEventListener("wheel", onWheel);
      if (debug && window.__kaivos) delete window.__kaivos;
      view.dispose();
    },
    setStyle(id) {
      style = getStyle(id);
      view.setStyle(style);
      drawWIndicator();
    },
    startLevel(id, startOptions = {}) {
      return beginLevel(id, {
        reset: startOptions.reset ?? false,
        announce: true,
      });
    },
    recall,
    setKey,
    toggleBuild,
    place,
    removeNearest,
    copyBlueprint: copyStructure,
    pasteBlueprint: pasteStructure,
    setPaused(nextPaused) {
      paused = nextPaused;
      if (paused) {
        keys.clear();
        jumpQueued = false;
      }
      emitStats();
    },
    setWCanvas(next) {
      wCanvas = next;
      drawWIndicator();
    },
    getDebug: debugState,
  };

  if (debug) {
    window.__kaivos = {
      getState: debugState,
      setKey,
      teleport(pose) {
        x = pose.x ?? x;
        feetY = pose.y ?? feetY;
        z = pose.z ?? z;
        w = pose.w ?? w;
        speed = 0;
        verticalSpeed = 0;
        grounded = false;
        cameraInitialized = false;
      },
      startLevel: engine.startLevel,
    };
  }

  beginLevel(options.levelId ?? progression.level.id, {
    reset: true,
    announce: true,
  });
  raf = requestAnimationFrame(renderFrame);
  return engine;
}
