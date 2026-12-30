import { RING } from "./land";
import {
  AIR,
  CONCRETE,
  DIRT,
  type Earth,
  isBuilt,
  NX,
  NY,
  NZ,
  type Piece,
  ROCK,
  STEEL,
  WATER,
} from "./matter";

export type Kind =
  | "foot"
  | "car"
  | "drone"
  | "wheel"
  | "dozer"
  | "borer"
  | "lifter";
export interface Hands {
  /** -1 to 1, along the nose. */
  gas: number;
  /** -1 left to 1 right. */
  steer: number;
  lift: number;
  dig: boolean;
  dump: boolean;
  /** On foot: where to, whichever way you face, and off the ground. */
  go?: [number, number];
  jump?: boolean;
}
export interface Machine {
  kind: Kind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Nose up or down. For the wheel, its arm. */
  pitch: number;
  speed: number;
  turn: number;
  fall: number;
  /** Counts the turns of whatever turns. */
  spin: number;
  busy: number;
}

/** Cells per second, at full speed. */
const PACE: Record<Kind, number> = {
  foot: 8.5,
  car: 54,
  drone: 34,
  wheel: 26,
  dozer: 34,
  borer: 24,
  lifter: 58,
};
/** Half the footprint, in cells. */
const FOOT: Record<Kind, number> = {
  foot: 0.3,
  car: 1,
  drone: 0.5,
  wheel: 5,
  dozer: 3,
  borer: 3,
  lifter: 0,
};
/** How near you have to be to climb in. */
export const DOOR: Record<Kind, number> = {
  foot: 0,
  car: 5,
  drone: 4,
  wheel: 11,
  dozer: 8,
  borer: 10,
  lifter: 9,
};
export const WHEEL = 6.5;
export const BORE = 4.3;

export const start = (kind: Kind, x: number, z: number, e: Earth): Machine => ({
  kind,
  x,
  z,
  y: e.top(x, z),
  yaw: Math.PI * 0.5,
  pitch: 0,
  speed: 0,
  turn: 0,
  fall: 0,
  spin: 0,
  busy: 0,
});

const ease = (dt: number, s: number) => 1 - Math.exp(-dt / s);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Where the wheel, the blade, the head or the hook is. */
export function tip(m: Machine) {
  const c = Math.cos(m.pitch);
  const reach = m.kind === "wheel" ? 21 : m.kind === "lifter" ? 0 : 5;
  const up = m.kind === "wheel" ? 7 : m.kind === "dozer" ? 1 : 0;
  const flat = m.kind === "dozer" ? 1 : c;
  return {
    x: m.x + Math.sin(m.yaw) * reach * flat,
    y: m.y + up + (m.kind === "dozer" ? 0 : Math.sin(m.pitch) * reach),
    z: m.z + Math.cos(m.yaw) * reach * flat,
  };
}

/** The height the tracks would stand at, or null where it is too steep. */
function stand(e: Earth, m: Machine, x: number, z: number, climb: number) {
  const r = FOOT[m.kind];
  let y = 0;
  let sum = 0;
  let n = 0;
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++) {
      const h = e.top(x + a * r, z + b * r, m.y + climb + 1);
      // Something reaches higher than the tracks can climb.
      if (e.solid(x + a * r, m.y + climb + 1, z + b * r) && h > m.y + climb)
        return null;
      y = Math.max(y, h);
      sum += h;
      n++;
    }
  if (y > m.y + climb) return null;
  // Tracks bridge small holes, and lean into large ones.
  return Math.max(sum / n, y - 2);
}

export function run(m: Machine, e: Earth, hands: Hands, dt: number) {
  const { kind } = m;
  if (kind === "foot") return walk(m, e, hands, dt);
  if (kind === "drone") return hover(m, e, hands, dt);
  m.speed += (hands.gas * PACE[kind] - m.speed) * ease(dt, 0.14);
  if (Math.abs(m.speed) < 0.05) m.speed = 0;
  const quick = {
    wheel: 1.1,
    dozer: 1.9,
    borer: 1.1,
    lifter: 2.2,
    // A car only turns while it rolls, and the wrong way round backwards.
    car: 2.6 * clamp(m.speed / 14, -1, 1) * (1 - Math.abs(m.speed) / 130),
  }[kind];
  m.turn += (-hands.steer * quick - m.turn) * ease(dt, 0.08);
  m.yaw += m.turn * dt;
  m.spin += dt * (hands.dig ? 5 : kind === "lifter" ? 26 : 0);
  m.busy += ((hands.dig || hands.dump ? 1 : 0) - m.busy) * ease(dt, 0.15);
  if (kind === "borer") {
    m.pitch += (hands.lift * 0.55 - m.pitch) * ease(dt, 0.18);
    follow(m, hands, dt);
  } else if (kind === "wheel")
    m.pitch = clamp(m.pitch + hands.lift * dt * 0.9, -0.95, 0.75);

  if (kind === "lifter") return fly(m, e, hands, dt);
  if (kind === "borer") return bore(m, e, hands, dt);

  const way = m.speed * dt;
  const x = clamp(m.x + Math.sin(m.yaw) * way, 6, NX - 6);
  const z = clamp(m.z + Math.cos(m.yaw) * way, 6, NZ - 6);
  if (kind === "dozer" && hands.dig && way > 0) push(m, e);
  const climb = { wheel: 4, dozer: 3, car: 1.6 }[kind];
  const y = stand(e, m, x, z, climb);
  if (y === null) m.speed *= 0.4;
  else {
    m.x = x;
    m.z = z;
  }
  // Under an arch the ground is below you, not on top of the arch.
  const ground =
    stand(e, m, m.x, m.z, climb) ?? stand(e, m, m.x, m.z, NY) ?? m.y;
  settle(m, ground, dt);

  const t = tip(m);
  if (kind === "wheel") {
    if (hands.dig) e.eat(t.x, t.y, t.z, WHEEL, Math.ceil(5200 * dt));
    if (hands.dump) e.pour(t.x, t.y, t.z, 3, Math.ceil(3400 * dt));
  } else if (kind === "dozer" && hands.dump)
    e.pour(
      m.x + Math.sin(m.yaw) * 8,
      m.y + 6,
      m.z + Math.cos(m.yaw) * 8,
      3,
      Math.ceil(3000 * dt),
    );
}

/** Is there room for a body this wide and high? */
function room(e: Earth, x: number, y: number, z: number, r: number, h: number) {
  for (let i = 0; i < 4; i++)
    for (const q of [0.05, h])
      if (e.solid(x + (i & 1 ? r : -r), y + q, z + (i & 2 ? r : -r)))
        return false;
  return true;
}
const TALL = 0.9;

function walk(m: Machine, e: Earth, hands: Hands, dt: number) {
  const [gx, gz] = hands.go ?? [
    Math.sin(m.yaw) * hands.gas,
    Math.cos(m.yaw) * hands.gas,
  ];
  const wet = e.get(Math.floor(m.x), Math.floor(m.y + 0.5), Math.floor(m.z));
  const swim = wet === WATER;
  const far = Math.min(1, Math.hypot(gx, gz));
  m.speed += (far * PACE.foot * (swim ? 0.6 : 1) - m.speed) * ease(dt, 0.05);
  if (far > 0.05) {
    m.yaw += wrap(Math.atan2(gx, gz) - m.yaw) * ease(dt, 0.05);
    m.turn = Math.atan2(gx, gz);
  }
  m.spin += m.speed * dt * 1.5;
  m.busy += ((hands.dig || hands.dump ? 1 : 0) - m.busy) * ease(dt, 0.06);
  // Buried? Then up, until there is air.
  for (let i = 0; i < NY && !room(e, m.x, m.y, m.z, 0.2, 0.6); i++)
    m.y = Math.floor(m.y) + 1;

  const r = FOOT.foot;
  const stands = !room(e, m.x, m.y - 0.08, m.z, r, 0.1);
  for (const [dx, dz] of [
    [Math.sin(m.turn) * m.speed * dt, 0],
    [0, Math.cos(m.turn) * m.speed * dt],
  ]) {
    const x = clamp(m.x + dx, 1, NX - 1);
    const z = clamp(m.z + dz, 1, NZ - 1);
    if (room(e, x, m.y, z, r, TALL)) {
      m.x = x;
      m.z = z;
      continue;
    }
    // One step up goes by itself.
    const up = Math.floor(m.y + 0.001) + 1;
    if ((stands || swim) && room(e, x, up, z, r, TALL)) {
      m.x = x;
      m.z = z;
      m.y = up;
      m.fall = 0;
    }
  }
  if (swim) m.fall += ((hands.jump ? 5 : 2.4) - m.fall) * ease(dt, 0.15);
  else if (stands && m.fall <= 0) m.fall = hands.jump ? 13.5 : 0;
  else m.fall -= 38 * dt;
  let way = clamp(m.fall * dt, -0.9, 0.9);
  if (way < 0) {
    if (!room(e, m.x, m.y + way, m.z, r, 0.1)) {
      m.y = Math.max(Math.floor(m.y + way) + 1, m.y + way);
      m.fall = way = 0;
    }
  } else if (way > 0 && !room(e, m.x, m.y + way, m.z, r, TALL))
    m.fall = way = 0;
  m.y = Math.max(0, m.y + way);
}

function hover(m: Machine, e: Earth, hands: Hands, dt: number) {
  m.speed += (hands.gas * PACE.drone - m.speed) * ease(dt, 0.18);
  m.turn += (-hands.steer * 2.6 - m.turn) * ease(dt, 0.07);
  m.yaw += m.turn * dt;
  m.fall += (hands.lift * 22 - m.fall) * ease(dt, 0.12);
  m.spin += dt * 40;
  m.pitch += (m.speed * 0.011 - m.pitch) * ease(dt, 0.1);
  const r = 0.5;
  const to = [
    Math.sin(m.yaw) * m.speed * dt,
    m.fall * dt,
    Math.cos(m.yaw) * m.speed * dt,
  ];
  // Along a wall it slides, it never sticks.
  const x = clamp(m.x + to[0], 2, NX - 2);
  if (room(e, x, m.y, m.z, r, 0.4)) m.x = x;
  const z = clamp(m.z + to[2], 2, NZ - 2);
  if (room(e, m.x, m.y, z, r, 0.4)) m.z = z;
  const y = clamp(m.y + to[1], 1, NY + 40);
  if (room(e, m.x, y, m.z, r, 0.4)) m.y = y;
  for (let i = 0; i < NY && !room(e, m.x, m.y, m.z, 0.2, 0.3); i++) m.y += 1;
}

function settle(m: Machine, ground: number, dt: number) {
  if (m.y > ground + 0.6) {
    m.fall += 60 * dt;
    m.y = Math.max(ground, m.y - m.fall * dt);
  } else {
    m.fall = 0;
    m.y += (ground - m.y) * ease(dt, 0.06);
  }
}

/** The blade shoves everything soft in front of it, and flattens the way. */
function push(m: Machine, e: Earth) {
  const sx = Math.sin(m.yaw);
  const cz = Math.cos(m.yaw);
  const floor = Math.round(m.y);
  let n = 0;
  const had = e.load;
  for (let far = 3; far <= 7; far += 0.5)
    for (let side = -6; side <= 6; side += 0.5)
      for (let y = floor + 12; y >= floor; y--) {
        const x = Math.round(m.x + sx * far + cz * side);
        const z = Math.round(m.z + cz * far - sx * side);
        const was = e.get(x, y, z);
        if (was === AIR || was === WATER || was === ROCK || isBuilt(was))
          continue;
        if (e.take(x, y, z)) n++;
      }
  // It all goes to the front, straight away. The load stays as it was.
  for (let i = 0; i < n * 8 && e.load > had; i++) {
    const far = 8 + ((i * 7) % 50) / 10;
    const side = (((i * 13) % 101) / 100 - 0.5) * 13;
    const x = Math.round(m.x + sx * far + cz * side);
    const z = Math.round(m.z + cz * far - sx * side);
    e.give(x, e.top(x, z, floor + 16), z, DIRT);
  }
}

/** Cuts a round tunnel and leaves it lined with concrete. */
function bore(m: Machine, e: Earth, hands: Hands, dt: number) {
  const way = m.speed * dt * (hands.dig ? 0.75 : 1);
  const c = Math.cos(m.pitch);
  const dir = [Math.sin(m.yaw) * c, Math.sin(m.pitch), Math.cos(m.yaw) * c];
  const mid = m.y + BORE;
  if (hands.dig && e.load < 44_990) {
    const reach = Math.ceil(BORE + 2);
    for (let far = 0; far <= 6; far++) {
      const x0 = m.x + dir[0] * far;
      const y0 = mid + dir[1] * far;
      const z0 = m.z + dir[2] * far;
      for (let b = -reach; b <= reach; b++)
        for (let a = -reach; a <= reach; a++)
          for (let q = -1; q <= 1; q++) {
            const x = Math.round(x0 + Math.cos(m.yaw) * a + dir[0] * q * 0.6);
            const y = Math.round(y0 + b * c);
            const z = Math.round(z0 - Math.sin(m.yaw) * a + dir[2] * q * 0.6);
            const r = Math.hypot(a, b);
            if (r <= BORE) e.take(x, y, z);
            else if (r <= BORE + 1.2 && far < 5) {
              const was = e.get(x, y, z);
              if (was !== STEEL && was !== CONCRETE) e.turn(x, y, z, CONCRETE);
            }
          }
    }
  }
  // Its own body has to fit through.
  const nx = clamp(m.x + dir[0] * way, 8, NX - 8);
  const ny = clamp(m.y + dir[1] * way, 3, NY - 12);
  const nz = clamp(m.z + dir[2] * way, 8, NZ - 8);
  const nose = Math.sign(way) * 3;
  const free = [-1, 0, 1].every(
    (a) =>
      !e.solid(
        nx + dir[0] * nose + Math.cos(m.yaw) * a * 2,
        ny + BORE + dir[1] * nose,
        nz + dir[2] * nose - Math.sin(m.yaw) * a * 2,
      ),
  );
  if (!free) m.speed *= 0.5;
  else {
    m.x = nx;
    m.z = nz;
    if (hands.dig && way > 0) m.y = ny;
  }
  const floor = e.top(m.x, m.z, m.y + BORE);
  if (!(hands.dig && hands.lift && way > 0)) settle(m, floor, dt);
  if (hands.dump) {
    // It is thrown out on top, wherever the sky is.
    const y = e.top(m.x, m.z) + 3;
    e.pour(m.x, Math.min(NY - 4, y), m.z, 4, Math.ceil(3000 * dt));
  }
}

/** Near the marked circle, and with your hands off, it keeps to the line. */
function follow(m: Machine, hands: Hands, dt: number) {
  if (hands.steer || Math.abs(m.y + BORE - RING.y) > 9) return;
  const dx = m.x - RING.x;
  const dz = m.z - RING.z;
  const r = Math.hypot(dx, dz);
  if (Math.abs(r - RING.r) > 9) return;
  // Along the circle, in whichever direction it is already going.
  const a = Math.atan2(dx, dz);
  const side = Math.sign(Math.sin(wrap(m.yaw - a))) || 1;
  const want = a + side * (Math.PI / 2 + clamp((r - RING.r) * 0.1, -0.5, 0.5));
  const off = wrap(want - m.yaw);
  if (Math.abs(off) < 0.9) m.yaw += off * ease(dt, 0.25);
  if (!hands.lift && m.speed > 1)
    m.pitch = clamp((RING.y - BORE - m.y) * 0.12, -0.3, 0.3);
}

function fly(m: Machine, e: Earth, hands: Hands, dt: number) {
  m.x = clamp(m.x + Math.sin(m.yaw) * m.speed * dt, 4, NX - 4);
  m.z = clamp(m.z + Math.cos(m.yaw) * m.speed * dt, 4, NZ - 4);
  const ground = e.top(m.x, m.z);
  m.fall += (hands.lift * 34 - m.fall) * ease(dt, 0.12);
  m.y = clamp(m.y + m.fall * dt, ground + 14, NY + 40);
  m.pitch += (-m.speed * 0.005 - m.pitch) * ease(dt, 0.2);
}

/** Where a piece would stand if the lifter let it go now. */
export function spot(m: Machine, e: Earth, p: Piece) {
  const x = Math.round((m.x - p.w / 2) / 2) * 2;
  const z = Math.round((m.z - p.d / 2) / 2) * 2;
  return { x, y: e.rest(p, x, z, Math.min(NY, m.y)), z };
}

// ── What they look like: a few boxes each ──────────────────────────────────

/** x y z, half sizes, turn, tilt, red green blue, glow */
export type Box = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];
const YELLOW = [0.95, 0.6, 0.07] as const;
const DARK = [0.07, 0.08, 0.1] as const;
const LIGHT = [0.85, 0.88, 0.9] as const;
const SKIN = [0.72, 0.46, 0.33] as const;
type Colour = readonly [number, number, number];
const RED = [0.78, 0.12, 0.07] as const;

export function boxes(m: Machine, coat: Colour = RED): Box[] {
  const out: Box[] = [];
  const s = Math.sin(m.yaw);
  const c = Math.cos(m.yaw);
  const add = (
    x: number,
    y: number,
    z: number,
    hx: number,
    hy: number,
    hz: number,
    [r, g, b]: readonly [number, number, number],
    tilt = 0,
    glow = 0,
  ) =>
    out.push([
      m.x + c * x + s * z,
      m.y + y,
      m.z - s * x + c * z,
      hx,
      hy,
      hz,
      m.yaw,
      tilt,
      r,
      g,
      b,
      glow,
    ]);

  if (m.kind === "foot") {
    // Legs and arms swing against each other, the faster the wider.
    const swing = Math.sin(m.spin) * Math.min(1, m.speed / 5) * 0.75;
    const hand = -1.3 * m.busy;
    const limb = (x: number, top: number, len: number, a: number, k: Colour) =>
      add(
        x,
        top - Math.cos(a) * len,
        -Math.sin(a) * len,
        len > 0.18 ? 0.075 : 0.05,
        len,
        0.08,
        k,
        a,
      );
    limb(-0.09, 0.44, 0.22, swing, DARK);
    limb(0.09, 0.44, 0.22, -swing, DARK);
    add(0, 0.6, 0, 0.17, 0.17, 0.1, coat);
    limb(-0.23, 0.74, 0.17, -swing, coat);
    limb(0.23, 0.74, 0.17, m.busy > 0.1 ? hand : swing, coat);
    add(0, 0.87, 0.01, 0.09, 0.1, 0.1, SKIN);
    add(0, 0.96, -0.02, 0.1, 0.04, 0.11, [0.13, 0.08, 0.05]);
  } else if (m.kind === "car") {
    [-0.42, 0.42].forEach((x) =>
      [-0.72, 0.72].forEach((z) =>
        add(x, 0.18, z, 0.1, 0.18, 0.18, DARK, m.speed ? m.x + m.z : 0),
      ),
    );
    add(0, 0.36, 0, 0.47, 0.16, 1.15, coat);
    add(0, 0.64, -0.12, 0.4, 0.17, 0.58, [0.12, 0.2, 0.26], 0, 0.1);
    add(0, 0.82, -0.12, 0.41, 0.03, 0.5, coat);
    add(0, 0.38, 1.14, 0.4, 0.06, 0.03, [1, 0.9, 0.7], 0, 1.6);
    add(0, 0.42, -1.14, 0.4, 0.05, 0.03, [0.9, 0.05, 0.03], 0, 0.8);
  } else if (m.kind === "drone") {
    add(0, 0.2, 0, 0.2, 0.09, 0.3, LIGHT, m.pitch);
    add(0, 0.12, 0.24, 0.07, 0.07, 0.07, DARK, m.pitch);
    add(0, 0.24, 0, 0.62, 0.03, 0.05, DARK, m.pitch);
    add(0, 0.3, -0.24, 0.05, 0.03, 0.03, RED, 0, 2.5);
    [-0.6, 0.6].forEach((x) =>
      out.push([
        m.x + c * x,
        m.y + 0.34,
        m.z - s * x,
        0.4,
        0.012,
        0.05,
        m.spin * Math.sign(x),
        0,
        0.1,
        0.1,
        0.12,
        0,
      ]),
    );
  } else if (m.kind === "wheel") {
    add(-4, 1.2, 0, 1.3, 1.2, 6, DARK);
    add(4, 1.2, 0, 1.3, 1.2, 6, DARK);
    add(0, 3.6, -1, 5, 1.3, 6, YELLOW);
    add(0, 7.4, -3, 3, 2.6, 3.4, LIGHT);
    add(0, 8, 0.6, 2.4, 1, 0.3, [0.2, 0.5, 0.65], 0, 0.3);
    add(0, 13, -2, 0.5, 5, 0.5, RED);
    // The counterweight.
    add(0, 8, -10, 3, 1.8, 2, DARK);
    add(0, 9.4, -6, 0.6, 0.6, 5, YELLOW);
    const cp = Math.cos(m.pitch);
    const sp = Math.sin(m.pitch);
    const arm = (far: number, up: number) =>
      [7 + sp * far + cp * up, cp * far - sp * up] as const;
    const [ay, az] = arm(10.5, 0);
    add(-1.6, ay, az, 0.4, 0.8, 10.5, YELLOW, m.pitch);
    add(1.6, ay, az, 0.4, 0.8, 10.5, YELLOW, m.pitch);
    const [wy, wz] = arm(21, 0);
    for (let i = 0; i < 4; i++) {
      const a = m.spin + (i * Math.PI) / 4;
      add(0, wy, wz, 1.2, WHEEL, 1, i % 2 ? RED : YELLOW, a);
    }
    add(0, wy, wz, 1.6, 1.6, 1.6, DARK, m.spin);
    // The ropes from the mast to the arm.
    const [ry, rz] = arm(16, 1);
    const len = Math.hypot(18 - ry, rz + 2);
    add(
      0,
      (18 + ry) / 2,
      (rz - 2) / 2,
      0.16,
      0.16,
      len / 2,
      DARK,
      Math.atan2(ry - 18, rz + 2),
    );
  } else if (m.kind === "dozer") {
    add(-2.6, 0.9, 0, 0.8, 0.9, 3.4, DARK);
    add(2.6, 0.9, 0, 0.8, 0.9, 3.4, DARK);
    add(0, 2, 0.4, 1.9, 1, 3, YELLOW);
    add(0, 3.9, -1, 1.5, 1.2, 1.3, LIGHT);
    add(0, 3.9, 0.4, 1.2, 0.8, 0.12, [0.2, 0.5, 0.65], 0, 0.3);
    add(0, 5.3, -1, 1.8, 0.2, 1.6, YELLOW);
    add(0, 1.6, 4.8, 6, 1.7, 0.4, RED, -0.12);
    add(-2.2, 1.2, 3.4, 0.25, 0.25, 1.5, DARK);
    add(2.2, 1.2, 3.4, 0.25, 0.25, 1.5, DARK);
  } else if (m.kind === "borer") {
    const cp = Math.cos(m.pitch);
    const sp = Math.sin(m.pitch);
    const body = (
      far: number,
      hx: number,
      hy: number,
      hz: number,
      k: readonly [number, number, number],
      tilt = 0,
      glow = 0,
    ) => add(0, BORE + sp * far, cp * far, hx, hy, hz, k, m.pitch + tilt, glow);
    body(-8.2, 1.6, 1.6, 0.3, RED, 0, 0.8);
    body(-1, 3.7, 1.7, 0.6, YELLOW);
    body(-5, 3.7, 1.7, 0.6, YELLOW);
    body(-3, 2.6, 2.6, 5, LIGHT);
    body(-3, 3.4, 1.4, 4.6, LIGHT);
    body(-3, 1.4, 3.4, 4.6, LIGHT);
    body(3, 3, 3, 1, RED);
    body(3.2, 3.9, 1.5, 0.8, YELLOW);
    body(3.2, 1.5, 3.9, 0.8, YELLOW);
    body(4.3, 1.2, 1.2, 0.5, [1, 0.8, 0.5], 0, 2);
  } else {
    add(0, 0, 0, 2.2, 1.4, 4.6, YELLOW, m.pitch);
    add(0, 0.5, 3.6, 1.7, 1, 1.6, [0.2, 0.5, 0.65], m.pitch, 0.3);
    add(0, 0.6, -8, 0.5, 0.5, 5, YELLOW, m.pitch);
    add(0, 2, -12.4, 0.2, 1.8, 0.9, RED, m.pitch);
    add(0, 2.2, 0, 0.3, 1, 0.3, DARK);
    // The blades turn on their own.
    [0, Math.PI / 2].forEach((a) =>
      out.push([
        m.x,
        m.y + 3.2,
        m.z,
        0.35,
        0.08,
        10,
        m.spin + a,
        0,
        0.1,
        0.1,
        0.12,
        0,
      ]),
    );
  }
  return out;
}
