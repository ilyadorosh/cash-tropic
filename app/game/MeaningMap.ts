// MeaningMap.ts — "Maps of Meaning" playable dimension.
//
// A second map layered over the city: a unit disc of meaning-space.
//   x: -1 = Order  ...  +1 = Chaos
//   y: -1 = Mundane ...  +1 = Transcendent
//
// Crossing into IP-hazardous territory (the Matrix District, DMCA Desert)
// builds legal "heat"; heat crystallizes into lawsuit stars (⚖️), the
// maps-of-meaning equivalent of a GTA wanted level. Stars spawn Lawyer
// chasers — get cornered and you are SERVED (health damage + fine).
// Stunts (SPACE, unlocked by real driving speed from the 3D engine) burn
// off heat and a star, GTA-style escape. LLM temperature is the chaos
// dial: higher temperature = faster heat gain.

export interface Vec2 {
  x: number;
  y: number;
}

export type ZoneKind = "safe" | "fairuse" | "hazard" | "matrix" | "limbo";

export interface MeaningZone {
  id: string;
  name: string;
  center: Vec2;
  radius: number;
  kind: ZoneKind;
  /** heat gained per second while inside (before temperature scaling) */
  heatPerSec: number;
  /** reputation gained per second while inside */
  repPerSec: number;
  color: string;
  blurb: string;
}

export interface Lawyer {
  pos: Vec2;
  speed: number;
}

export interface Pickup {
  id: number;
  pos: Vec2;
}

export interface EngineStatsSnapshot {
  health: number;
  wanted: number;
  speed: number;
  money: number;
}

export interface MeaningState {
  player: Vec2;
  vel: Vec2;
  suit: number; // lawsuit stars 0..5 (⚖️)
  heat: number; // 0..1, crystallizes into the next star
  health: number; // 0..100
  reputation: number; // 0..100
  money: number;
  temperature: number; // mirrors modelConfig.temperature
  engineSpeed: number; // last synced MPH from the driving engine
  stuntCooldown: number;
  stuntCount: number;
  lawyers: Lawyer[];
  pickups: Pickup[];
  time: number;
  servedFlash: number; // seconds remaining of "SERVED!" flash
  message: string;
  messageT: number; // seconds remaining for the toast
  visitedZones: string[];
  pendingLoreZone: string | null; // zone that just triggered an LLM lore fetch
}

export const MAX_SUIT = 5;
export const STUNT_COOLDOWN_SEC = 6;
export const STUNT_MIN_SPEED_MPH = 40;
export const LAWYER_CATCH_RADIUS = 0.06;
export const PICKUP_RADIUS = 0.05;
export const SERVED_HEALTH_DAMAGE = 8;
export const SERVED_REP_DAMAGE = 3;

export const MEANING_ZONES: MeaningZone[] = [
  {
    id: "public-domain-plains",
    name: "Public Domain Plains",
    center: { x: -0.55, y: -0.35 },
    radius: 0.42,
    kind: "safe",
    heatPerSec: 0,
    repPerSec: 0.4,
    color: "#2e7d32",
    blurb: "Order. Original work only. The lawyers can't even see you here.",
  },
  {
    id: "fair-use-falls",
    name: "Fair Use Falls",
    center: { x: -0.15, y: 0.55 },
    radius: 0.3,
    kind: "fairuse",
    heatPerSec: 0.02,
    repPerSec: 1.5,
    color: "#00838f",
    blurb: "Transformative territory. Risky, but the culture loves you for it.",
  },
  {
    id: "dmca-desert",
    name: "DMCA Desert",
    center: { x: 0.45, y: -0.5 },
    radius: 0.35,
    kind: "hazard",
    heatPerSec: 0.08,
    repPerSec: 0,
    color: "#c17900",
    blurb: "Takedown notices drift like sand. Keep moving.",
  },
  {
    id: "matrix-district",
    name: "The Matrix District",
    center: { x: 0.6, y: 0.45 },
    radius: 0.3,
    kind: "matrix",
    heatPerSec: 0.2,
    repPerSec: 0.5,
    color: "#00ff41",
    blurb:
      "You used the Matrix assets. Warner's legal department has been notified.",
  },
  {
    id: "llm-limbo",
    name: "LLM Limbo",
    center: { x: 0.05, y: -0.05 },
    radius: 0.18,
    kind: "limbo",
    heatPerSec: 0.05,
    repPerSec: 0.8,
    color: "#7b1fa2",
    blurb:
      "Where the model dreams. Temperature is gravity here — crank it and drift.",
  },
];

const PICKUP_SPOTS: Vec2[] = [
  { x: -0.7, y: 0.1 },
  { x: -0.3, y: -0.65 },
  { x: 0.25, y: 0.7 },
  { x: 0.75, y: -0.15 },
  { x: -0.05, y: 0.85 },
  { x: 0.55, y: 0.05 },
];

export function createMeaningState(): MeaningState {
  return {
    player: { x: -0.55, y: -0.35 },
    vel: { x: 0, y: 0 },
    suit: 0,
    heat: 0,
    health: 100,
    reputation: 10,
    money: 500,
    temperature: 0.7,
    engineSpeed: 0,
    stuntCooldown: 0,
    stuntCount: 0,
    lawyers: [],
    pickups: PICKUP_SPOTS.map((pos, id) => ({ id, pos: { ...pos } })),
    time: 0,
    servedFlash: 0,
    message: "",
    messageT: 0,
    visitedZones: [],
    pendingLoreZone: null,
  };
}

export function zoneAt(pos: Vec2): MeaningZone | null {
  let best: MeaningZone | null = null;
  let bestDist = Infinity;
  for (const zone of MEANING_ZONES) {
    const d = Math.hypot(pos.x - zone.center.x, pos.y - zone.center.y);
    if (d < zone.radius && d < bestDist) {
      best = zone;
      bestDist = d;
    }
  }
  return best;
}

/** Higher LLM temperature = more chaos = lawyers notice you faster. */
export function temperatureHeatMultiplier(temperature: number): number {
  return 0.5 + Math.max(0, temperature);
}

export function setMessage(
  state: MeaningState,
  message: string,
  seconds = 3,
): void {
  state.message = message;
  state.messageT = seconds;
}

export interface TickInput {
  dx: number; // -1..1 (arrow keys / WASD)
  dy: number; // -1..1
  stunt: boolean;
}

const PLAYER_ACCEL = 1.6;
const PLAYER_FRICTION = 3.2;
const PLAYER_MAX_SPEED = 0.9;
const LAWYER_BASE_SPEED = 0.32;
const HEAT_PER_STAR = 1;
const SAFE_HEAT_DECAY = 0.12;
const SAFE_SUIT_DECAY_SEC = 20;
const HEALTH_REGEN_SAFE = 1.5;

export function tickMeaning(
  state: MeaningState,
  input: TickInput,
  dt: number,
): void {
  dt = Math.min(dt, 0.1);
  state.time += dt;
  state.stuntCooldown = Math.max(0, state.stuntCooldown - dt);
  state.servedFlash = Math.max(0, state.servedFlash - dt);
  state.messageT = Math.max(0, state.messageT - dt);

  // --- movement (clamped to the unit disc of meaning) ---
  state.vel.x += input.dx * PLAYER_ACCEL * dt;
  state.vel.y += input.dy * PLAYER_ACCEL * dt;
  const friction = Math.max(0, 1 - PLAYER_FRICTION * dt);
  state.vel.x *= friction;
  state.vel.y *= friction;
  const sp = Math.hypot(state.vel.x, state.vel.y);
  if (sp > PLAYER_MAX_SPEED) {
    state.vel.x = (state.vel.x / sp) * PLAYER_MAX_SPEED;
    state.vel.y = (state.vel.y / sp) * PLAYER_MAX_SPEED;
  }
  state.player.x += state.vel.x * dt;
  state.player.y += state.vel.y * dt;
  const r = Math.hypot(state.player.x, state.player.y);
  if (r > 1) {
    state.player.x /= r;
    state.player.y /= r;
  }

  // --- zone effects ---
  const zone = zoneAt(state.player);
  if (zone && !state.visitedZones.includes(zone.id)) {
    state.visitedZones.push(zone.id);
    state.pendingLoreZone = zone.id;
    setMessage(state, `🗺️ ${zone.name} — ${zone.blurb}`, 5);
  }
  const inSafe = zone?.kind === "safe";
  const tempMul = temperatureHeatMultiplier(state.temperature);

  if (zone) {
    state.heat += zone.heatPerSec * tempMul * dt;
    state.reputation = clamp(state.reputation + zone.repPerSec * dt, 0, 100);
    if (zone.kind === "limbo") {
      // LLM Limbo: the model's temperature literally pushes you around.
      const wobble = state.temperature * 0.35;
      state.vel.x += Math.sin(state.time * 2.3) * wobble * dt;
      state.vel.y += Math.cos(state.time * 1.7) * wobble * dt;
    }
  }
  if (inSafe) {
    state.heat = Math.max(0, state.heat - SAFE_HEAT_DECAY * dt);
    state.health = clamp(state.health + HEALTH_REGEN_SAFE * dt, 0, 100);
  }

  // --- heat crystallizes into lawsuit stars ---
  while (state.heat >= HEAT_PER_STAR && state.suit < MAX_SUIT) {
    state.heat -= HEAT_PER_STAR;
    state.suit += 1;
    spawnLawyer(state);
    setMessage(state, `⚖️ CEASE & DESIST! Lawsuit level ${state.suit} ⚖️`, 4);
  }
  if (state.suit >= MAX_SUIT) state.heat = Math.min(state.heat, HEAT_PER_STAR);
  if (inSafe && state.suit > 0 && state.time % SAFE_SUIT_DECAY_SEC < dt) {
    state.suit -= 1;
    if (state.lawyers.length > 0) state.lawyers.pop();
  }

  // --- stunt: burn heat + a star, GTA-style escape ---
  if (input.stunt && state.stuntCooldown <= 0) {
    if (state.engineSpeed >= STUNT_MIN_SPEED_MPH || state.suit > 0) {
      state.suit = Math.max(0, state.suit - 1);
      state.heat *= 0.25;
      state.reputation = clamp(state.reputation + 2, 0, 100);
      state.stuntCount += 1;
      state.stuntCooldown = STUNT_COOLDOWN_SEC;
      if (state.lawyers.length > 0) state.lawyers.pop();
      setMessage(state, "🛹 STUNT! You jumped the subpoena. Heat reduced.", 3);
    } else {
      state.stuntCooldown = 1;
      setMessage(
        state,
        `Stunt needs speed — drive ${STUNT_MIN_SPEED_MPH}+ MPH in the city first!`,
        2.5,
      );
    }
  }

  // --- lawyers pursue ---
  for (let i = state.lawyers.length - 1; i >= 0; i--) {
    const lawyer = state.lawyers[i];
    const dx = state.player.x - lawyer.pos.x;
    const dy = state.player.y - lawyer.pos.y;
    const d = Math.hypot(dx, dy) || 1e-6;
    const speed = lawyer.speed * (0.7 + 0.3 * tempMul);
    lawyer.pos.x += (dx / d) * speed * dt;
    lawyer.pos.y += (dy / d) * speed * dt;
    if (d < LAWYER_CATCH_RADIUS) {
      state.lawyers.splice(i, 1);
      state.health = clamp(state.health - SERVED_HEALTH_DAMAGE, 0, 100);
      state.reputation = clamp(state.reputation - SERVED_REP_DAMAGE, 0, 100);
      state.servedFlash = 1.2;
      setMessage(
        state,
        `📜 SERVED! -${SERVED_HEALTH_DAMAGE} HP, -${SERVED_REP_DAMAGE} rep. The settlement is a matter of public record.`,
        4,
      );
    }
  }
  // keep lawyer count in line with suit level
  while (state.lawyers.length > state.suit) state.lawyers.pop();

  // --- pickups: original ideas feed reputation ---
  for (const pickup of state.pickups) {
    if (
      Math.hypot(state.player.x - pickup.pos.x, state.player.y - pickup.pos.y) <
      PICKUP_RADIUS
    ) {
      state.reputation = clamp(state.reputation + 5, 0, 100);
      state.money += 25;
      const spot =
        PICKUP_SPOTS[Math.floor(Math.random() * PICKUP_SPOTS.length)];
      pickup.pos = { ...spot };
      setMessage(state, "💡 Original idea! +5 rep, +$25.", 2);
    }
  }
}

function spawnLawyer(state: MeaningState): void {
  // spawn at the disc edge opposite the player so there is room to run
  const angle = Math.atan2(state.player.y, state.player.x) + Math.PI;
  state.lawyers.push({
    pos: { x: Math.cos(angle) * 0.95, y: Math.sin(angle) * 0.95 },
    speed: LAWYER_BASE_SPEED,
  });
}

/** Mirror live stats coming from the driving engine (Engine3D broadcast). */
export function syncFromEngine(
  state: MeaningState,
  snap: EngineStatsSnapshot,
): void {
  state.engineSpeed = snap.speed;
  state.money = snap.money;
  // police attention bleeds into legal attention
  if (snap.wanted > 0) {
    state.heat = Math.min(HEAT_PER_STAR, state.heat + snap.wanted * 0.004);
  }
  // real crashes hurt in both worlds; never heal from here
  if (snap.health < state.health) state.health = snap.health;
}

export function setTemperature(state: MeaningState, temperature: number): void {
  state.temperature = clamp(temperature, 0, 2);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

// --- persistence -----------------------------------------------------------

const SAVE_KEY = "meaning-map-save-v1";

export function saveMeaningProgress(
  state: MeaningState,
  storage?: Pick<Storage, "setItem">,
): void {
  const payload = {
    reputation: state.reputation,
    stuntCount: state.stuntCount,
    visitedZones: state.visitedZones,
  };
  try {
    storage?.setItem(SAVE_KEY, JSON.stringify(payload));
  } catch {
    /* private mode etc. */
  }
}

export function loadMeaningProgress(
  state: MeaningState,
  storage?: Pick<Storage, "getItem">,
): MeaningState {
  try {
    const raw = storage?.getItem(SAVE_KEY);
    if (!raw) return state;
    const payload = JSON.parse(raw);
    if (typeof payload.reputation === "number")
      state.reputation = clamp(payload.reputation, 0, 100);
    if (typeof payload.stuntCount === "number")
      state.stuntCount = Math.max(0, payload.stuntCount);
    if (Array.isArray(payload.visitedZones))
      state.visitedZones = payload.visitedZones.filter(
        (z: unknown) => typeof z === "string",
      );
  } catch {
    /* corrupted save — start fresh */
  }
  return state;
}

// --- LLM lore ----------------------------------------------------------------

export const LLM_LORE_SYSTEM_PROMPT =
  "You are the cartographer of a satirical open-world game about meaning, " +
  "intellectual property law and large language models. Write 2-3 punchy " +
  "sentences of in-game flavor text for a region of the 'Map of Meaning'. " +
  "Tone: Grand-Theft-Auto loading screen meets legal thriller. Never give " +
  "real legal advice.";

export function buildLoreContext(
  zoneName: string,
  temperature: number,
): string {
  return (
    `Region: ${zoneName}. The player's model temperature is ` +
    `${temperature.toFixed(1)} — higher temperature means a more chaotic, ` +
    `hallucinatory description.`
  );
}
