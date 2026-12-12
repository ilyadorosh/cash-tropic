// DimensionalBloom.ts — a reverse battle-royale that grows from 0D to 5D.
// Pure game logic: no React, canvas, or DOM so the progression can be tested.

export interface Vec2 {
  x: number;
  y: number;
}

export interface Quantum {
  id: number;
  pos: Vec2;
  value: number;
}

export interface Entropy {
  id: number;
  pos: Vec2;
  vel: Vec2;
}

export interface Anchor {
  id: number;
  pos: Vec2;
  pulseIn: number;
}

export type FutureKind = "city" | "atlas" | "kaivos";

export interface FutureGate {
  id: number;
  pos: Vec2;
  kind: FutureKind;
}

export interface BloomInput {
  dx: number;
  dy: number;
  pulse: boolean;
  build: boolean;
  timeWarp: boolean;
  enter: boolean;
}

export interface DimensionalState {
  seed: string;
  rng: number;
  dimension: 0 | 1 | 2 | 3 | 4 | 5;
  pos: Vec2;
  vel: Vec2;
  radius: number;
  coherence: number;
  value: number;
  lifetimeValue: number;
  quanta: Quantum[];
  entropy: Entropy[];
  anchors: Anchor[];
  gates: FutureGate[];
  futuresVisited: FutureKind[];
  pulseRadius: number;
  pulseCooldown: number;
  buildCooldown: number;
  timeWarp: number;
  timeWarpCooldown: number;
  entropyIn: number;
  time: number;
  collected: number;
  collapses: number;
  won: boolean;
  message: string;
  messageT: number;
  nextId: number;
}

export interface BloomStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const DIMENSION_THRESHOLDS = [0, 24, 64, 128, 224, 336] as const;
export const WIN_LIFETIME_VALUE = 520;
export const WIN_FUTURES = 3;
export const BLOOM_STORAGE_KEY = "dimensional-bloom:v1";

export const DIMENSION_INFO = [
  {
    name: "0D · Singularity",
    action: "Pulse the point until value condenses.",
    color: "#f5f5f7",
  },
  {
    name: "1D · Line",
    action: "Move along the golden line.",
    color: "#ffd60a",
  },
  {
    name: "2D · Field",
    action: "The plane opens. Stay inside the growing green edge.",
    color: "#91e0af",
  },
  {
    name: "3D · Volume",
    action: "Build anchors that harvest value for you.",
    color: "#64d2ff",
  },
  {
    name: "4D · Time",
    action: "Bend time and slow the entropy outside the zone.",
    color: "#bf5af2",
  },
  {
    name: "5D · Meaning",
    action: "Enter future gates and turn possibility into value.",
    color: "#ff9f0a",
  },
] as const;

export const FUTURE_GATES: Array<{
  kind: FutureKind;
  label: string;
  color: string;
  effect: string;
}> = [
  {
    kind: "city",
    label: "Real City",
    color: "#64d2ff",
    effect: "+80 value",
  },
  {
    kind: "atlas",
    label: "Meaning Atlas",
    color: "#ffd60a",
    effect: "+35 coherence",
  },
  {
    kind: "kaivos",
    label: "Kaivos Time",
    color: "#bf5af2",
    effect: "time slows",
  },
];

const PLAYER_ACCEL = 2.8;
const PLAYER_FRICTION = 5.8;
const PLAYER_MAX_SPEED = 0.58;
const QUANTUM_VALUE = 8;
const QUANTUM_COLLECT_RADIUS = 0.048;
const PULSE_RADIUS = 0.28;
const PULSE_COOLDOWN = 0.75;
export const ANCHOR_COST = 25;
const ANCHOR_MAX = 6;
const ANCHOR_PERIOD = 2.2;
export const TIME_WARP_COST = 15;
const OUTSIDE_DAMAGE_PER_SEC = 11;
const ENTROPY_DAMAGE = 14;

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0 || 1;
}

function random(state: DimensionalState): number {
  state.rng = (Math.imul(state.rng, 1664525) + 1013904223) >>> 0;
  return state.rng / 4294967296;
}

function setMessage(
  state: DimensionalState,
  message: string,
  seconds = 3,
): void {
  state.message = message;
  state.messageT = seconds;
}

export function currentRadius(state: DimensionalState): number {
  return clamp(
    0.075 +
      state.dimension * 0.135 +
      Math.min(state.lifetimeValue, 700) * 0.00055,
    0.075,
    0.92,
  );
}

export function createDimensionalState(seed = "illia"): DimensionalState {
  const state: DimensionalState = {
    seed,
    rng: hashSeed(seed),
    dimension: 0,
    pos: { x: 0, y: 0 },
    vel: { x: 0, y: 0 },
    radius: 0.075,
    coherence: 100,
    value: 0,
    lifetimeValue: 0,
    quanta: [],
    entropy: [],
    anchors: [],
    gates: [],
    futuresVisited: [],
    pulseRadius: 0,
    pulseCooldown: 0,
    buildCooldown: 0,
    timeWarp: 0,
    timeWarpCooldown: 0,
    entropyIn: 3.8,
    time: 0,
    collected: 0,
    collapses: 0,
    won: false,
    message: "0D. A point is enough — pulse to begin.",
    messageT: 5,
    nextId: 1,
  };
  for (let i = 0; i < 5; i++) spawnQuantum(state);
  return state;
}

function spawnQuantum(state: DimensionalState): void {
  const angle = random(state) * Math.PI * 2;
  const maxDistance = Math.max(0.14, state.radius * 0.78);
  const spread =
    state.dimension === 0
      ? 0.12 + random(state) * 0.18
      : 0.06 + random(state) * maxDistance;
  let pos: Vec2;
  if (state.dimension === 0) {
    pos = { x: Math.cos(angle) * spread, y: Math.sin(angle) * spread };
  } else if (state.dimension === 1) {
    pos = {
      x: (random(state) * 2 - 1) * Math.min(0.82, maxDistance),
      y: 0,
    };
  } else {
    pos = { x: Math.cos(angle) * spread, y: Math.sin(angle) * spread };
  }
  if (distance(pos, state.pos) < 0.16) {
    if (state.dimension === 1) {
      pos = { x: pos.x < 0 ? -0.18 : 0.18, y: 0 };
    } else {
      const away =
        Math.atan2(pos.y - state.pos.y, pos.x - state.pos.x) || angle;
      pos = {
        x: state.pos.x + Math.cos(away) * 0.18,
        y: state.pos.y + Math.sin(away) * 0.18,
      };
    }
  }
  state.quanta.push({ id: state.nextId++, pos, value: QUANTUM_VALUE });
}

function spawnEntropy(state: DimensionalState): void {
  const angle = random(state) * Math.PI * 2;
  const start = state.radius * (1.08 + random(state) * 0.12);
  const speed = 0.12 + state.dimension * 0.022 + random(state) * 0.035;
  state.entropy.push({
    id: state.nextId++,
    pos: { x: Math.cos(angle) * start, y: Math.sin(angle) * start },
    vel: {
      x: -Math.cos(angle) * speed + (random(state) - 0.5) * 0.035,
      y: -Math.sin(angle) * speed + (random(state) - 0.5) * 0.035,
    },
  });
}

function spawnGate(state: DimensionalState): void {
  const gate = FUTURE_GATES[state.gates.length % FUTURE_GATES.length];
  const angle = random(state) * Math.PI * 2;
  const spread = Math.max(0.2, state.radius * (0.45 + random(state) * 0.25));
  state.gates.push({
    id: state.nextId++,
    kind: gate.kind,
    pos: { x: Math.cos(angle) * spread, y: Math.sin(angle) * spread },
  });
}

function collectQuantum(state: DimensionalState, quantum: Quantum): void {
  state.value += quantum.value;
  state.lifetimeValue += quantum.value;
  state.coherence = clamp(state.coherence + 1.2, 0, 100);
  state.collected += 1;
}

function collectNearby(
  state: DimensionalState,
  center: Vec2,
  radius: number,
): void {
  const kept: Quantum[] = [];
  for (const quantum of state.quanta) {
    if (distance(quantum.pos, center) <= radius) collectQuantum(state, quantum);
    else kept.push(quantum);
  }
  state.quanta = kept;
}

function destroyEntropyNear(
  state: DimensionalState,
  center: Vec2,
  radius: number,
): number {
  const before = state.entropy.length;
  state.entropy = state.entropy.filter(
    (entropy) => distance(entropy.pos, center) > radius,
  );
  return before - state.entropy.length;
}

function updateProgression(state: DimensionalState, announce = true): void {
  while (
    state.dimension < 5 &&
    state.lifetimeValue >= DIMENSION_THRESHOLDS[state.dimension + 1]
  ) {
    state.dimension = (state.dimension + 1) as DimensionalState["dimension"];
    state.coherence = clamp(state.coherence + 12, 0, 100);
    if (announce) {
      const info = DIMENSION_INFO[state.dimension];
      setMessage(state, `${info.name} unlocked — ${info.action}`, 4.5);
    }
  }
}

function collapse(state: DimensionalState): void {
  state.collapses += 1;
  state.dimension = 0;
  state.pos = { x: 0, y: 0 };
  state.vel = { x: 0, y: 0 };
  state.coherence = 100;
  state.value = 0;
  state.lifetimeValue = 0;
  state.quanta = [];
  state.entropy = [];
  state.anchors = [];
  state.gates = [];
  state.futuresVisited = [];
  state.timeWarp = 0;
  state.radius = currentRadius(state);
  for (let i = 0; i < 5; i++) spawnQuantum(state);
  setMessage(state, "The void folded you back to 0D. Pulse again.", 4);
}

function applyFuture(state: DimensionalState, gate: FutureGate): void {
  if (!state.futuresVisited.includes(gate.kind)) {
    state.futuresVisited.push(gate.kind);
  }
  if (gate.kind === "city") {
    state.value += 80;
    state.lifetimeValue += 80;
    setMessage(state, "🏙️ The city future became real: +80 value.", 3.5);
  } else if (gate.kind === "atlas") {
    state.coherence = clamp(state.coherence + 35, 0, 100);
    setMessage(
      state,
      "🗺️ The atlas future stabilized you: +35 coherence.",
      3.5,
    );
  } else {
    state.value += 20;
    state.lifetimeValue += 20;
    state.timeWarp = Math.max(state.timeWarp, 3.5);
    setMessage(state, "⏳ Kaivos future: entropy slows and +20 value.", 3.5);
  }
}

export function nearestGate(state: DimensionalState): FutureGate | null {
  let best: FutureGate | null = null;
  let bestDistance = Infinity;
  for (const gate of state.gates) {
    const d = distance(state.pos, gate.pos);
    if (d < bestDistance) {
      best = gate;
      bestDistance = d;
    }
  }
  return best;
}

export function tickDimensionalBloom(
  state: DimensionalState,
  input: BloomInput,
  rawDt: number,
): void {
  const dt = clamp(rawDt, 0, 0.1);
  state.time += dt;
  state.pulseCooldown = Math.max(0, state.pulseCooldown - dt);
  state.buildCooldown = Math.max(0, state.buildCooldown - dt);
  state.timeWarpCooldown = Math.max(0, state.timeWarpCooldown - dt);
  state.timeWarp = Math.max(0, state.timeWarp - dt);
  state.messageT = Math.max(0, state.messageT - dt);
  state.pulseRadius = Math.max(0, state.pulseRadius - dt * 0.34);
  state.radius = currentRadius(state);

  const targetQuanta = Math.min(18, 5 + state.dimension * 2);
  while (state.quanta.length < targetQuanta) spawnQuantum(state);

  if (input.pulse && state.pulseCooldown <= 0) {
    state.pulseCooldown = PULSE_COOLDOWN;
    state.pulseRadius = PULSE_RADIUS;
    collectNearby(state, state.pos, PULSE_RADIUS);
    const destroyed = destroyEntropyNear(state, state.pos, PULSE_RADIUS);
    if (destroyed > 0) {
      state.value += destroyed * 4;
      state.lifetimeValue += destroyed * 4;
    }
  }

  let dx = clamp(input.dx, -1, 1);
  let dy = clamp(input.dy, -1, 1);
  const inputLength = Math.hypot(dx, dy);
  if (inputLength > 1) {
    dx /= inputLength;
    dy /= inputLength;
  }
  if (state.dimension === 0) {
    dx = 0;
    dy = 0;
    state.pos.x += (0 - state.pos.x) * Math.min(1, dt * 8);
    state.pos.y += (0 - state.pos.y) * Math.min(1, dt * 8);
  } else if (state.dimension === 1) {
    dy = 0;
    state.pos.y += (0 - state.pos.y) * Math.min(1, dt * 8);
  }

  state.vel.x += dx * PLAYER_ACCEL * dt;
  state.vel.y += dy * PLAYER_ACCEL * dt;
  const friction = Math.max(0, 1 - PLAYER_FRICTION * dt);
  state.vel.x *= friction;
  state.vel.y *= friction;
  const speed = Math.hypot(state.vel.x, state.vel.y);
  if (speed > PLAYER_MAX_SPEED) {
    state.vel.x = (state.vel.x / speed) * PLAYER_MAX_SPEED;
    state.vel.y = (state.vel.y / speed) * PLAYER_MAX_SPEED;
  }
  state.pos.x = clamp(state.pos.x + state.vel.x * dt, -1.08, 1.08);
  state.pos.y = clamp(state.pos.y + state.vel.y * dt, -1.08, 1.08);

  if (distance(state.pos, { x: 0, y: 0 }) > state.radius) {
    state.coherence -= OUTSIDE_DAMAGE_PER_SEC * dt;
  }

  for (const quantum of state.quanta) {
    if (state.dimension === 0) {
      const orbit = clamp(
        Math.hypot(quantum.pos.x, quantum.pos.y) || 0.12,
        0.12,
        0.32,
      );
      const angle =
        Math.atan2(quantum.pos.y, quantum.pos.x) +
        dt * (0.28 + (quantum.id % 5) * 0.035);
      quantum.pos.x = Math.cos(angle) * orbit;
      quantum.pos.y = Math.sin(angle) * orbit;
    } else if (state.dimension === 1) {
      quantum.pos.y += (0 - quantum.pos.y) * Math.min(1, dt * 1.5);
    }
  }
  collectNearby(state, state.pos, QUANTUM_COLLECT_RADIUS);

  if (input.timeWarp) {
    if (state.dimension < 4) {
      setMessage(state, "Time bending unlocks in 4D.", 2);
    } else if (state.timeWarpCooldown <= 0) {
      if (state.value < TIME_WARP_COST) {
        setMessage(state, `Time costs ${TIME_WARP_COST} value.`, 2);
      } else {
        state.value -= TIME_WARP_COST;
        state.timeWarp = 4;
        state.timeWarpCooldown = 8;
        setMessage(state, "⏳ Time bends. Entropy moves in slow motion.", 3);
      }
    }
  }

  state.entropyIn -= dt * (state.timeWarp > 0 ? 0.45 : 1);
  if (state.entropyIn <= 0) {
    spawnEntropy(state);
    state.entropyIn = Math.max(1.1, 4.1 - state.dimension * 0.55);
  }
  const entropyDt = state.timeWarp > 0 ? dt * 0.35 : dt;
  const survivors: Entropy[] = [];
  for (const entropy of state.entropy) {
    entropy.pos.x += entropy.vel.x * entropyDt;
    entropy.pos.y += entropy.vel.y * entropyDt;
    if (distance(entropy.pos, state.pos) < 0.048) {
      state.coherence -= ENTROPY_DAMAGE;
      setMessage(state, "⚠️ Entropy touched the point. Pulse it away.", 2.5);
      continue;
    }
    if (distance(entropy.pos, { x: 0, y: 0 }) < 1.25) survivors.push(entropy);
  }
  state.entropy = survivors;

  if (input.build) {
    if (state.dimension < 3) {
      setMessage(state, "Anchors unlock in 3D Volume.", 2);
    } else if (state.buildCooldown <= 0) {
      if (state.value < ANCHOR_COST) {
        setMessage(state, `An anchor costs ${ANCHOR_COST} value.`, 2);
      } else if (state.anchors.length >= ANCHOR_MAX) {
        setMessage(state, `Only ${ANCHOR_MAX} anchors can hold the field.`, 2);
      } else {
        state.value -= ANCHOR_COST;
        state.buildCooldown = 0.9;
        state.anchors.push({
          id: state.nextId++,
          pos: { ...state.pos },
          pulseIn: 0.35,
        });
        setMessage(state, "🔺 Anchor built — it harvests nearby value.", 2.5);
      }
    }
  }

  for (const anchor of state.anchors) {
    anchor.pulseIn -= dt;
    if (anchor.pulseIn <= 0) {
      anchor.pulseIn = ANCHOR_PERIOD;
      collectNearby(state, anchor.pos, 0.15);
      destroyEntropyNear(state, anchor.pos, 0.17);
    }
  }

  if (state.dimension >= 5) {
    while (state.gates.length < 3) spawnGate(state);
  }
  if (input.enter) {
    const gate = nearestGate(state);
    if (state.dimension < 5) {
      setMessage(state, "Future gates appear in 5D Meaning.", 2);
    } else if (gate && distance(gate.pos, state.pos) < 0.09) {
      state.gates = state.gates.filter((candidate) => candidate.id !== gate.id);
      applyFuture(state, gate);
    } else {
      setMessage(state, "Move into a diamond gate to choose a future.", 2);
    }
  }

  updateProgression(state);
  if (
    !state.won &&
    state.dimension >= 5 &&
    state.lifetimeValue >= WIN_LIFETIME_VALUE &&
    state.futuresVisited.length >= WIN_FUTURES
  ) {
    state.won = true;
    setMessage(
      state,
      "✨ 5D complete: possibility became real value. Keep expanding.",
      8,
    );
  }
  if (state.coherence <= 0) collapse(state);
}

export function saveBloomProgress(
  state: DimensionalState,
  storage: BloomStorage,
): void {
  storage.setItem(
    BLOOM_STORAGE_KEY,
    JSON.stringify({
      seed: state.seed,
      value: state.value,
      lifetimeValue: state.lifetimeValue,
      coherence: state.coherence,
      collected: state.collected,
      collapses: state.collapses,
      futuresVisited: state.futuresVisited,
      won: state.won,
    }),
  );
}

export function loadBloomProgress(
  state: DimensionalState,
  storage: BloomStorage,
): DimensionalState {
  try {
    const raw = storage.getItem(BLOOM_STORAGE_KEY);
    if (!raw) return state;
    const saved = JSON.parse(raw) as Partial<DimensionalState>;
    if (typeof saved.seed === "string" && saved.seed === state.seed) {
      const savedCoherence = clamp(Number(saved.coherence) || 100, 1, 100);
      state.value = Number(saved.value) || 0;
      state.lifetimeValue = Number(saved.lifetimeValue) || 0;
      state.collected = Number(saved.collected) || 0;
      state.collapses = Number(saved.collapses) || 0;
      state.futuresVisited = Array.isArray(saved.futuresVisited)
        ? saved.futuresVisited.filter(
            (kind): kind is FutureKind =>
              kind === "city" || kind === "atlas" || kind === "kaivos",
          )
        : [];
      state.won = saved.won === true;
      state.dimension = 0;
      updateProgression(state, false);
      state.coherence = savedCoherence;
      state.radius = currentRadius(state);
      state.message = state.won
        ? "Your 5D bloom is still alive. Keep expanding."
        : DIMENSION_INFO[state.dimension].action;
      state.messageT = 4;
    }
  } catch {
    // Corrupt saves should never block a new run.
  }
  return state;
}
