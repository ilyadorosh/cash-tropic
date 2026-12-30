export interface ViceStreet {
  n: string;
  t: "main" | "side" | "alley";
  w: number;
  speed: number;
  pts: Array<[number, number]>;
}

export interface ViceBuilding {
  n?: string;
  x: number;
  z: number;
  w: number;
  d: number;
  rot: number;
  h: number;
  lm?: boolean;
}

export interface ViceMap {
  id: string;
  name: string;
  attribution: string;
  sizeMeters: number;
  streets: ViceStreet[];
  buildings: ViceBuilding[];
  pois?: Array<{ n: string; x: number; z: number }>;
}

export interface VehicleState {
  x: number;
  z: number;
  heading: number;
  speed: number;
}

export interface DriveInput {
  throttle: number;
  brake: number;
  steering: number;
  handbrake: boolean;
}

export interface MissionDefinition {
  id: string;
  title: string;
  target: string;
  description: string;
  reward: number;
  x: number;
  z: number;
}

export const MAX_FORWARD_SPEED = 42;
export const MAX_REVERSE_SPEED = -10;

const PLAYER_RADIUS = 1.6;

const MISSION_BLUEPRINTS = [
  {
    id: "neon-tapes",
    title: "Neon tape delivery",
    target: "Frauenkirche",
    description: "Deliver the demo tapes beside the Frauenkirche.",
    reward: 250,
  },
  {
    id: "durer-after-dark",
    title: "Dürer after dark",
    target: "Albrecht-Dürer-Haus",
    description: "Pick up a synth score near the Albrecht-Dürer-Haus.",
    reward: 400,
  },
  {
    id: "castle-cruise",
    title: "Kaiserburg midnight cruise",
    target: "Kaiserburg",
    description: "Cruise up to the Kaiserburg before midnight.",
    reward: 600,
  },
  {
    id: "last-broadcast",
    title: "The last Mitte broadcast",
    target: "St. Lorenz",
    description: "Take the master tape to St. Lorenz and end the night.",
    reward: 1000,
  },
] as const;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function distance2d(
  a: { x: number; z: number },
  b: { x: number; z: number },
): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function stepVehicle(
  state: VehicleState,
  input: DriveInput,
  deltaSeconds: number,
): VehicleState {
  const dt = clamp(deltaSeconds, 0, 0.05);
  const throttle = clamp(input.throttle, 0, 1);
  const brake = clamp(input.brake, 0, 1);
  const steering = clamp(input.steering, -1, 1);
  let speed = state.speed;

  if (throttle > 0) {
    const powerFade =
      1 - Math.min(Math.max(speed, 0) / MAX_FORWARD_SPEED, 0.85);
    speed += 17 * powerFade * throttle * dt;
  }

  if (brake > 0) {
    if (speed > 0.5) speed = Math.max(0, speed - 30 * brake * dt);
    else speed = Math.max(MAX_REVERSE_SPEED, speed - 10 * brake * dt);
  }

  speed *= Math.exp(-(input.handbrake ? 2.8 : 0.38) * dt);
  if (throttle === 0 && brake === 0) {
    const rollingResistance = (input.handbrake ? 5 : 1.4) * dt;
    speed =
      Math.abs(speed) <= rollingResistance
        ? 0
        : speed - Math.sign(speed) * rollingResistance;
  }
  speed = clamp(speed, MAX_REVERSE_SPEED, MAX_FORWARD_SPEED);

  const direction = Math.abs(speed) < 0.15 ? 0 : Math.sign(speed);
  const steeringTraction = Math.min(Math.abs(speed) / 8, 1);
  const handbrakeTurn = input.handbrake ? 1.8 : 1.15;
  const heading =
    state.heading +
    steering * direction * steeringTraction * handbrakeTurn * dt;

  return {
    x: state.x + Math.sin(heading) * speed * dt,
    z: state.z + Math.cos(heading) * speed * dt,
    heading,
    speed,
  };
}

function buildingCorrection(
  state: VehicleState,
  building: ViceBuilding,
  radius = PLAYER_RADIUS,
): { x: number; z: number } | null {
  const dx = state.x - building.x;
  const dz = state.z - building.z;
  const cos = Math.cos(building.rot);
  const sin = Math.sin(building.rot);
  const localX = cos * dx - sin * dz;
  const localZ = sin * dx + cos * dz;
  const halfW = Math.max(2, building.w - 0.6) / 2 + radius;
  const halfD = Math.max(2, building.d - 0.6) / 2 + radius;

  if (Math.abs(localX) >= halfW || Math.abs(localZ) >= halfD) return null;

  const penetrationX = halfW - Math.abs(localX);
  const penetrationZ = halfD - Math.abs(localZ);
  let correctionX = 0;
  let correctionZ = 0;

  if (penetrationX < penetrationZ) {
    correctionX = (localX < 0 ? -1 : 1) * (penetrationX + 0.02);
  } else {
    correctionZ = (localZ < 0 ? -1 : 1) * (penetrationZ + 0.02);
  }

  return {
    x: cos * correctionX + sin * correctionZ,
    z: -sin * correctionX + cos * correctionZ,
  };
}

export function isPositionClear(
  x: number,
  z: number,
  buildings: ViceBuilding[],
  radius = PLAYER_RADIUS,
): boolean {
  const state = { x, z, heading: 0, speed: 0 };
  return buildings.every(
    (building) => !buildingCorrection(state, building, radius),
  );
}

export function resolveWorldCollisions(
  state: VehicleState,
  map: ViceMap,
): { state: VehicleState; collided: boolean } {
  const next = { ...state };
  let collided = false;

  for (let pass = 0; pass < 2; pass += 1) {
    for (const building of map.buildings) {
      const correction = buildingCorrection(next, building);
      if (!correction) continue;
      next.x += correction.x;
      next.z += correction.z;
      collided = true;
    }
  }

  if (collided) next.speed *= -0.18;

  const limit = Math.max(20, map.sizeMeters / 2 - 12);
  const boundedX = clamp(next.x, -limit, limit);
  const boundedZ = clamp(next.z, -limit, limit);
  if (boundedX !== next.x || boundedZ !== next.z) {
    next.x = boundedX;
    next.z = boundedZ;
    next.speed *= 0.5;
    collided = true;
  }

  return { state: next, collided };
}

export function nearestStreetPoint(
  map: ViceMap,
  x: number,
  z: number,
): { x: number; z: number; distance: number } {
  let best = { x: 0, z: 0, distance: Number.POSITIVE_INFINITY };

  for (const street of map.streets) {
    for (let index = 0; index < street.pts.length - 1; index += 1) {
      const [ax, az] = street.pts[index];
      const [bx, bz] = street.pts[index + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const lengthSquared = dx * dx + dz * dz;
      if (lengthSquared < 0.01) continue;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / lengthSquared, 0, 1);
      const pointX = ax + dx * t;
      const pointZ = az + dz * t;
      const distance = Math.hypot(x - pointX, z - pointZ);
      if (distance < best.distance) {
        best = { x: pointX, z: pointZ, distance };
      }
    }
  }

  return best;
}

export function findSpawn(map: ViceMap): VehicleState {
  const roadPenalty = { main: 0, side: 70, alley: 240 } as const;
  let best: { state: VehicleState; score: number } | null = null;

  for (const street of map.streets) {
    for (let index = 0; index < street.pts.length - 1; index += 1) {
      const [ax, az] = street.pts[index];
      const [bx, bz] = street.pts[index + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const length = Math.hypot(dx, dz);
      if (length < 5) continue;
      const x = (ax + bx) / 2;
      const z = (az + bz) / 2;
      if (!isPositionClear(x, z, map.buildings, 3.2)) continue;
      const score = Math.hypot(x, z) + roadPenalty[street.t];
      if (best && score >= best.score) continue;
      best = {
        state: { x, z, heading: Math.atan2(dx, dz), speed: 0 },
        score,
      };
    }
  }

  return best?.state ?? { x: 0, z: 0, heading: 0, speed: 0 };
}

export function createMissions(map: ViceMap): MissionDefinition[] {
  const places = [
    ...map.buildings
      .filter((building) => building.n)
      .map((building) => ({ n: building.n!, x: building.x, z: building.z })),
    ...(map.pois ?? []),
  ];

  return MISSION_BLUEPRINTS.flatMap((blueprint) => {
    const normalizedTarget = blueprint.target.toLocaleLowerCase("de");
    const place = places.find(
      (candidate) => candidate.n.toLocaleLowerCase("de") === normalizedTarget,
    );
    if (!place) return [];
    const roadPoint = nearestStreetPoint(map, place.x, place.z);
    return [
      {
        ...blueprint,
        target: place.n,
        x: roadPoint.x,
        z: roadPoint.z,
      },
    ];
  });
}
