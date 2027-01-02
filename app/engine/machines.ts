import {
  AIR,
  ASPHALT,
  CONCRETE,
  DIRT,
  type Earth,
  EDGE,
  isBuilt,
  isGrown,
  LEAF,
  NY,
  type Piece,
  ROCK,
  STEEL,
  WATER,
  RUBBLE,
} from "./matter";

export type Kind =
  | "foot"
  | "car"
  | "drone"
  | "wheel"
  | "dozer"
  | "borer"
  | "lifter"
  | "rover";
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
  /** On the road: the direction your thumb points to. */
  to?: number;
  jump?: boolean;
  /** Jumps by itself where one step isn't enough. */
  hop?: boolean;
  /** Something that moves is under your feet, this high. */
  deck?: number;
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
  /** Where a thumb pointed, the way that was found, and when to look again. */
  to?: number;
  way?: number;
  look?: number;
  /** What you had built in: so many times as quick, and as good in a corner. */
  tune?: { pace: number; grip: number };
  /** You are in a hurry. Nobody brakes for you now, and the river is open. */
  wild?: boolean;
  /** How hard it hit something just now. Whoever reads it puts it back to 0. */
  hit?: number;
  /** You are climbing, and not higher than this. */
  climb?: number;
  /** How hard each of the two motors pulls, left and right, from -1 to 1. */
  motors?: [left: number, right: number];
}

/** Cells per second, at full speed. */
const PACE: Record<Kind | "fast", number> = {
  foot: 8.5,
  car: 40,
  /** The car again, on asphalt. */
  fast: 62,
  drone: 34,
  wheel: 26,
  dozer: 34,
  borer: 24,
  lifter: 58,
  rover: 46,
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
  rover: 7,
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
  rover: 14,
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
  if (kind === "car") return drive(m, e, hands, dt);
  if (kind === "rover") return roll(m, e, hands, dt);
  m.speed += (hands.gas * PACE[kind] - m.speed) * ease(dt, 0.14);
  if (Math.abs(m.speed) < 0.05) m.speed = 0;
  const quick = {
    wheel: 1.1,
    dozer: 1.9,
    borer: 1.1,
    lifter: 2.2,
  }[kind];
  m.turn += (-hands.steer * quick - m.turn) * ease(dt, 0.08);
  m.yaw += m.turn * dt;
  m.spin += dt * (hands.dig ? 5 : kind === "lifter" ? 26 : 0);
  m.busy += ((hands.dig || hands.dump ? 1 : 0) - m.busy) * ease(dt, 0.15);
  if (kind === "borer") {
    m.pitch += (hands.lift * 0.55 - m.pitch) * ease(dt, 0.18);
    follow(m, e.guide, hands, dt);
  } else if (kind === "wheel")
    m.pitch = clamp(m.pitch + hands.lift * dt * 0.9, -0.95, 0.75);

  if (kind === "lifter") return fly(m, e, hands, dt);
  if (kind === "borer") return bore(m, e, hands, dt);

  const way = m.speed * dt;
  const x = e.reachX(m.x + Math.sin(m.yaw) * way, 6);
  const z = e.reachZ(m.z + Math.cos(m.yaw) * way, 6);
  if (kind === "dozer" && way > 0) push(m, e, hands.dig);
  const climb = { wheel: 4, dozer: 3 }[kind];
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

/**
 * The ground a wheel would find there, or nothing if it is a wall. Leaves only
 * brush against the windows, and arches only matter when they hang low.
 */
function kerb(e: Earth, x: number, z: number, from: number) {
  const [xx, zz] = [Math.floor(x), Math.floor(z)];
  if (!e.holds(xx, 0, zz)) return null;
  const hard = (y: number) => {
    const m = e.get(xx, y, zz);
    return m !== AIR && m !== LEAF && m !== WATER;
  };
  const ground = (y: number) => {
    while (y > 0 && !hard(y - 1)) y--;
    return y;
  };
  const y = Math.round(from);
  const top = ground(y + 3);
  if (top <= y + 2) return top;
  return hard(y + 1) ? null : ground(y + 1);
}
const wet = (e: Earth, x: number, z: number, y: number) =>
  e.get(Math.floor(x), y, Math.floor(z)) === WATER;
/** It stands in the river, and not only with one wheel. */
export const soaked = (e: Earth, m: Machine) =>
  wet(e, m.x, m.z, Math.round(m.y));
/** How far it could go like this from here, and how high that is. */
function road(e: Earth, from: number[], yaw: number, most: number) {
  let y = from[1];
  const [sx, cz] = [Math.sin(yaw), Math.cos(yaw)];
  const at = (far: number) => ({
    far,
    end: [from[0] + sx * far, y, from[2] + cz * far],
  });
  for (let far = 1.5; far < most; far += 1) {
    let next = y;
    // As wide as the car: in the middle, and left and right of it.
    for (const side of [0, 1.3, -1.3]) {
      const x = from[0] + sx * far + cz * side;
      const z = from[2] + cz * far - sx * side;
      const top = kerb(e, x, z, y);
      if (top === null || wet(e, x, z, top)) return at(Math.max(0, far - 1));
      if (!side) next = top;
    }
    y = next;
  }
  return at(most);
}
const FIRST = [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.15, -1.15, 1.5, -1.5];
const THEN = [0, 0.4, -0.4, 0.9, -0.9];
/**
 * Somebody points somewhere, roughly. Which way gets furthest there, with one
 * bend on the way? That finds a gate that is a little off to the side.
 */
function scout(e: Earth, m: Machine, to: number) {
  const here = [m.x, m.y, m.z];
  const most = 14 + Math.abs(m.speed) * 0.5;
  let best = -Infinity;
  let pick = to;
  for (const a of FIRST) {
    const open = road(e, here, to + a, most).far;
    // The way is free, so this is the way.
    if (!a && open === most) return to;
    // Changing one's mind looks nervous.
    const cost = Math.abs(wrap(to + a - (m.way ?? to))) * 0.8;
    for (const part of [0.45, 0.9]) {
      const leg = open * part;
      const bend = road(e, here, to + a, leg).end;
      for (const b of THEN) {
        const rest = road(e, bend, to + b, most - leg).far;
        const gain =
          Math.cos(a) * leg + Math.cos(b) * rest - cost - Math.abs(a - b);
        if (gain > best) {
          best = gain;
          pick = to + a;
        }
      }
    }
  }
  return pick;
}
const AROUND = [-1, 0, 1].flatMap((a) =>
  [-1, 0, 1].filter((b) => a || b).map((b) => [a, b]),
);
/** The ground under the wheels, or nothing if something is in the way. */
function wheels(e: Earth, m: Machine, x: number, z: number, dry = false) {
  const mid = kerb(e, x, z, m.y);
  if (mid === null || (dry && wet(e, x, z, mid))) return null;
  let sum = mid;
  for (const [a, b] of AROUND) {
    const h = kerb(e, x + a, z + b, mid);
    if (h === null) return null;
    sum += Math.max(h, mid - 2);
  }
  return sum / 9;
}

/**
 * It rolls, it doesn't jump: a second to get going, wide turns when it is
 * fast, tight ones when it is slow. Nothing ever stops it dead. Along a wall it
 * glides, and it leans towards wherever there is road.
 */
function drive(m: Machine, e: Earth, hands: Hands, dt: number) {
  let { gas, steer } = hands;
  const most = 6 + Math.abs(m.speed) * 0.42;
  let bend = 0;
  if (hands.to !== undefined) {
    // The thumb points somewhere, and the car finds the way around the corner.
    const back = Math.abs(wrap(hands.to - m.yaw)) > 2.2;
    // It looks around fifteen times a second, and at once if you turn.
    m.look = (m.look ?? 0) - dt;
    if (m.look <= 0 || Math.abs(wrap(hands.to - (m.to ?? 9))) > 0.15) {
      m.look = 1 / 15;
      m.to = hands.to;
      m.way = back ? hands.to : scout(e, m, hands.to);
    }
    const off = wrap((m.way ?? hands.to) - m.yaw);
    steer = back ? 0 : clamp(-off * 2, -1, 1);
    bend = back ? 0 : Math.max(0, Math.abs(off) - 0.3);
    gas = back ? -Math.abs(gas) : Math.abs(gas) * (1 - Math.abs(steer) * 0.35);
  }
  // Stuck for a moment: a little back, the other way round, and again.
  if (m.busy < 0) {
    m.busy = Math.min(0, m.busy + dt);
    gas = -1;
    steer = -steer || 0.6;
  }
  const from = [m.x, m.z];
  const fast = Math.abs(m.speed);
  // Nobody takes a sharp corner at full speed.
  const under = e.get(Math.floor(m.x), Math.round(m.y) - 1, Math.floor(m.z));
  const pace =
    (under >= ASPHALT && under <= EDGE ? PACE.fast : PACE.car) *
    (m.tune?.pace ?? 1);
  const want = Math.min(
    gas * pace * (gas < 0 ? 0.4 : 1 - Math.abs(steer) * 0.35),
    pace / (1 + bend * 4),
  );
  // Brakes are quicker than the engine, and rolling out takes the longest.
  const braking =
    (Math.sign(want) !== Math.sign(m.speed) && want !== 0) ||
    (bend > 0 && m.speed > want);
  m.speed += (want - m.speed) * ease(dt, braking ? 0.22 : want ? 0.7 : 0.9);
  if (!want && fast < 0.6) m.speed = 0;

  if (m.speed > 4) {
    const here = [m.x, m.y, m.z];
    const ahead = road(e, here, m.yaw, most).far;
    const near = 1 - ahead / most;
    if (near > 0 && hands.to === undefined) {
      const [left, right] = [0.45, -0.45].map(
        (a) => road(e, here, m.yaw + a, most).far,
      );
      const help = clamp((left - right) / most, -1, 1);
      steer = clamp(steer - help * near * 1.4, -1, 1);
    }
    // Slower before the wall is there, but never standing still.
    // In a hurry that is up to you.
    if (near > 0.4 && fast > 9) m.speed *= 1 - near * dt * (m.wild ? 0.6 : 3);
  }
  const quick =
    (3 * clamp((want > 0 ? Math.max(2.5, m.speed) : m.speed) / 7, -1, 1)) /
    (1 + Math.max(0, fast - 12) / (18 * (m.tune?.grip ?? 1)));
  m.turn += (-steer * quick - m.turn) * ease(dt, 0.09);
  m.yaw += m.turn * dt;

  const way = m.speed * dt;
  const [dx, dz] = [Math.sin(m.yaw) * way, Math.cos(m.yaw) * way];
  // The bank of a river is as good as a wall, as long as you are not in it.
  // Unless you are in a hurry, and much too fast.
  const dry =
    !(m.wild && fast > 22) && !wet(e, m.x, m.z, e.top(m.x, m.z, m.y + 1));
  const at = (x: number, z: number) => {
    const [a, b] = [e.reachX(x, 3), e.reachZ(z, 3)];
    if (wheels(e, m, a, b, dry) === null) return false;
    m.x = a;
    m.z = b;
    return true;
  };
  // Past a corner it squeezes by a hand's breadth.
  const by = [0, 0.12, -0.12, 0.3, -0.3].some((a) =>
    at(m.x + dx + Math.cos(m.yaw) * a, m.z + dz - Math.sin(m.yaw) * a),
  );
  if (!by) {
    // Along the wall, and the nose follows.
    const slide = Math.abs(dx) > Math.abs(dz) ? [dx, 0] : [0, dz];
    const other = slide[0] ? [0, dz] : [dx, 0];
    const free = [slide, other].find(([a, b]) => at(m.x + a, m.z + b));
    // What is left of the speed, seen from the wall, went into the wall.
    const into = free ? Math.abs((free[0] ? dz : dx) / dt) : Math.abs(m.speed);
    if (into > (m.hit ?? 0)) m.hit = into;
    // Head on, it bounces off.
    if (m.wild && !free && fast > 16) {
      m.speed *= -0.35;
      m.busy = -0.45;
      m.way = undefined;
    }
    if (free) {
      const along = Math.atan2(free[0] * way, free[1] * way);
      m.yaw += wrap(along - m.yaw) * ease(dt, 0.12);
      m.speed *= 1 - 0.9 * dt;
    } else {
      m.speed *= 1 - Math.min(1, 9 * dt);
      // Whatever got too close pushes it back onto the road.
      if (wheels(e, m, m.x, m.z) === null)
        for (const [a, b] of AROUND)
          if (kerb(e, m.x + a, m.z + b, m.y) === null) {
            m.x -= a * dt * 3;
            m.z -= b * dt * 3;
          }
    }
  }
  const moved = Math.hypot(m.x - from[0], m.z - from[1]);
  if (m.busy >= 0) m.busy = want > 2 && moved < 1.5 * dt ? m.busy + dt : 0;
  if (m.busy > 0.5) {
    m.busy = -0.8;
    m.way = undefined;
  }
  const ground = wheels(e, m, m.x, m.z) ?? kerb(e, m.x, m.z, m.y) ?? m.y;
  settle(m, ground, dt, 0.1);
  // The nose goes up with the road.
  const lean = (far: number) =>
    e.top(m.x + Math.sin(m.yaw) * far, m.z + Math.cos(m.yaw) * far, m.y + 2.6);
  const slope = clamp((lean(1.3) - lean(-1.3)) / 2.6, -0.6, 0.6);
  m.pitch += (Math.atan(slope) - m.pitch) * ease(dt, 0.14);
}

/** Where the wheels of the rover are, how large, and how high they can climb. */
const TYRE = { wide: 7.2, long: 6.5, r: 4, climb: 3 };
/** What must not touch a wall: its corners, its sides and its nose. */
const EDGES = [-10.4, 0, 10.4].flatMap((z) =>
  [-9, -4.5, 0, 4.5, 9].filter((x) => z || x).map((x) => [x, z]),
);
/**
 * Two motors, one on each side, and no steering wheel: the side that turns
 * faster pushes it round. A real one listens to the same two numbers.
 */
export const motors = (
  gas: number,
  steer: number,
): [left: number, right: number] => [
  clamp(gas + steer, -1, 1),
  clamp(gas - steer, -1, 1),
];
function roll(m: Machine, e: Earth, hands: Hands, dt: number) {
  const now = (m.motors ??= [0, 0]);
  const flies = m.y > ground(m.x, m.z, m.yaw).y + 0.8;
  motors(hands.gas, hands.steer).forEach((want, i) => {
    now[i] += (want - now[i]) * ease(dt, want ? 0.16 : 0.09);
    if (!want && Math.abs(now[i]) < 0.02) now[i] = 0;
  });
  // In the air its wheels only turn.
  if (!flies) {
    m.speed = ((now[0] + now[1]) / 2) * PACE.rover;
    m.turn = ((now[1] - now[0]) / 2) * 3.4;
  }
  m.spin -= (now[0] * PACE.rover * dt) / TYRE.r;
  m.busy -= (now[1] * PACE.rover * dt) / TYRE.r;

  /** The ground under its axles, and how much further down the front is. */
  function ground(x: number, z: number, yaw: number) {
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    const [front, rear] = [TYRE.long, -TYRE.long].map((far) => {
      let y = 0;
      for (const side of [TYRE.wide, -TYRE.wide])
        for (const k of [-2.4, 0, 2.4]) {
          const [a, b] = [side, far + k];
          const from = m.y + TYRE.climb;
          y = Math.max(y, e.top(x + c * a + s * b, z - s * a + c * b, from));
        }
      return y;
    });
    return { y: (front + rear) / 2, lean: front - rear };
  }
  const free = (x: number, z: number, yaw: number) => {
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    const y = m.y + TYRE.climb + 0.4;
    // On a slope its nose is higher than its tail.
    const up = Math.tan(m.pitch);
    return EDGES.every(
      ([a, b]) => !e.solid(x + c * a + s * b, y + b * up, z - s * a + c * b),
    );
  };
  // Whoever put it into a wall wants to get it out again.
  const stuck = !free(m.x, m.z, m.yaw);
  const yaw = m.yaw + m.turn * dt;
  if (stuck || free(m.x, m.z, yaw)) m.yaw = yaw;
  const way = m.speed * dt;
  const [dx, dz] = [Math.sin(m.yaw) * way, Math.cos(m.yaw) * way];
  const gone = [
    [dx, dz],
    [dx, 0],
    [0, dz],
  ].some(([a, b], i) => {
    const x = e.reachX(m.x + a, 12);
    const z = e.reachZ(m.z + b, 12);
    if (!stuck && !free(x, z, m.yaw)) return false;
    if (i) m.hit = Math.max(m.hit ?? 0, Math.abs(m.speed) * 0.3);
    m.x = x;
    m.z = z;
    return true;
  });
  if (!gone) {
    m.hit = Math.max(m.hit ?? 0, Math.abs(m.speed));
    m.speed = 0;
    now[0] *= 0.3;
    now[1] *= 0.3;
  }

  const { y, lean } = ground(m.x, m.z, m.yaw);
  if (m.y > y + 0.8) {
    // Over the end of a ramp it goes on the way it went.
    m.fall -= 52 * dt;
    m.y = Math.max(y, m.y + m.fall * dt);
    m.pitch += (-0.12 - m.pitch) * ease(dt, 0.6);
    if (m.y > y) return;
    m.hit = Math.max(m.hit ?? 0, -m.fall * 0.5);
    m.fall = 0;
  }
  const to = m.y + (y - m.y) * ease(dt, 0.05);
  m.fall += ((to - m.y) / dt - m.fall) * ease(dt, 0.05);
  m.y = to;
  m.pitch += (Math.atan2(lean, TYRE.long * 2) - m.pitch) * ease(dt, 0.07);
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

/** How high a bank can be, for somebody who climbs out of the river. */
const BANK = 13;
/** How high an edge can be that you pull yourself up on. */
const REACH = 5;
function walk(m: Machine, e: Earth, hands: Hands, dt: number) {
  const [gx, gz] = hands.go ?? [
    Math.sin(m.yaw) * hands.gas,
    Math.cos(m.yaw) * hands.gas,
  ];
  const wet = e.get(Math.floor(m.x), Math.floor(m.y + 0.5), Math.floor(m.z));
  const swim = wet === WATER;
  const far = Math.min(1, Math.hypot(gx, gz));
  m.speed +=
    (far * PACE.foot * (m.tune?.pace ?? 1) * (swim ? 0.6 : 1) - m.speed) *
    ease(dt, 0.05);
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
  const { deck = -9 } = hands;
  const stands = !room(e, m.x, m.y - 0.08, m.z, r, 0.1) || m.y <= deck + 0.03;
  let hop = !!hands.jump;
  // Up a bank or a ledge, as long as you push against it: always out of the
  // water, and elsewhere if you jump and can reach the edge.
  let top = swim ? m.y + BANK : m.climb;
  let climbs = false;
  for (const [dx, dz] of [
    [Math.sin(m.turn) * m.speed * dt, 0],
    [0, Math.cos(m.turn) * m.speed * dt],
  ]) {
    const x = e.reachX(m.x + dx, 1);
    const z = e.reachZ(m.z + dz, 1);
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
    } else if (hands.hop && far > 0.5 && room(e, x, up + 1, z, r, TALL))
      hop = true;
    if (far <= 0.5) continue;
    if (hands.jump && stands)
      for (let k = 2; k <= REACH; k++)
        if (room(e, x, up - 1 + k, z, r, TALL)) {
          top = up + k;
          break;
        }
    if (top !== undefined && m.y < top) climbs = true;
  }
  m.climb = climbs ? top : undefined;
  if (climbs) m.fall = 6;
  else if (swim) m.fall += ((hop ? 5 : 2.4) - m.fall) * ease(dt, 0.15);
  else if (stands && m.fall <= 0) m.fall = hop ? 13.5 : 0;
  else m.fall -= 38 * dt;
  let way = clamp(m.fall * dt, -0.9, 0.9);
  if (way < 0) {
    if (m.y >= deck - 0.5 && m.y + way <= deck) {
      m.y = deck;
      m.fall = way = 0;
    } else if (!room(e, m.x, m.y + way, m.z, r, 0.1)) {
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
  const x = e.reachX(m.x + to[0], 2);
  if (room(e, x, m.y, m.z, r, 0.4)) m.x = x;
  const z = e.reachZ(m.z + to[2], 2);
  if (room(e, m.x, m.y, z, r, 0.4)) m.z = z;
  const y = clamp(m.y + to[1], 1, NY + 40);
  if (room(e, m.x, y, m.z, r, 0.4)) m.y = y;
  for (let i = 0; i < NY && !room(e, m.x, m.y, m.z, 0.2, 0.3); i++) m.y += 1;
}

function settle(m: Machine, ground: number, dt: number, soft = 0.06) {
  if (m.y > ground + 0.6) {
    m.fall += 60 * dt;
    m.y = Math.max(ground, m.y - m.fall * dt);
  } else {
    m.fall = 0;
    m.y += (ground - m.y) * ease(dt, soft);
  }
}

/**
 * The blade takes everything in front of it with it, walls too. What was built
 * lies there as rubble afterwards. With the lever it also flattens the ground;
 * without it, it drives over whatever is low enough.
 */
function push(m: Machine, e: Earth, flat: boolean) {
  const sx = Math.sin(m.yaw);
  const cz = Math.cos(m.yaw);
  const floor = Math.round(m.y);
  const firm = (was: number) => isBuilt(was) || isGrown(was) || was === RUBBLE;
  const loose = (was: number) => was === RUBBLE || was === DIRT;
  let n = 0;
  let walls = 0;
  const had = e.load;
  for (let far = -4; far <= 7; far += 0.5)
    for (let side = -6; side <= 6; side += 0.5) {
      const x = Math.round(m.x + sx * far + cz * side);
      const z = Math.round(m.z + cz * far - sx * side);
      const all =
        flat ||
        loose(e.get(x, floor + 1, z)) ||
        [3, 4, 5].some((up) => firm(e.get(x, floor + up, z)));
      if (!all) continue;
      for (let y = floor + 12; y >= floor; y--) {
        const was = e.get(x, y, z);
        if (was === AIR || was === WATER || was === ROCK) continue;
        // Behind you, only branches make way.
        if (far < -2 && was !== LEAF) continue;
        if (!e.take(x, y, z)) continue;
        n++;
        if (isBuilt(was)) walls++;
      }
    }
  e.razed += walls;
  // It all goes to the front, straight away. The load stays as it was.
  for (let i = 0; i < n * 8 && e.load > had; i++) {
    const far = 8 + ((i * 7) % 50) / 10;
    const side = (((i * 13) % 101) / 100 - 0.5) * 13;
    const x = Math.round(m.x + sx * far + cz * side);
    const z = Math.round(m.z + cz * far - sx * side);
    const what = walls > 0 ? RUBBLE : DIRT;
    if (e.give(x, e.top(x, z, floor + 16), z, what)) walls--;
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
  const nx = e.reachX(m.x + dir[0] * way, 8);
  const ny = clamp(m.y + dir[1] * way, 3, NY - 12);
  const nz = e.reachZ(m.z + dir[2] * way, 8);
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
function follow(m: Machine, line: Earth["guide"], hands: Hands, dt: number) {
  if (!line || hands.steer || Math.abs(m.y + BORE - line.y) > 9) return;
  const dx = m.x - line.x;
  const dz = m.z - line.z;
  const r = Math.hypot(dx, dz);
  if (Math.abs(r - line.r) > 9) return;
  // Along the circle, in whichever direction it is already going.
  const a = Math.atan2(dx, dz);
  const side = Math.sign(Math.sin(wrap(m.yaw - a))) || 1;
  const want = a + side * (Math.PI / 2 + clamp((r - line.r) * 0.1, -0.5, 0.5));
  const off = wrap(want - m.yaw);
  if (Math.abs(off) < 0.9) m.yaw += off * ease(dt, 0.25);
  if (!hands.lift && m.speed > 1)
    m.pitch = clamp((line.y - BORE - m.y) * 0.12, -0.3, 0.3);
}

function fly(m: Machine, e: Earth, hands: Hands, dt: number) {
  m.x = e.reachX(m.x + Math.sin(m.yaw) * m.speed * dt, 4);
  m.z = e.reachZ(m.z + Math.cos(m.yaw) * m.speed * dt, 4);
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

/**
 * x y z, half sizes, turn, tilt, red green blue, glow. Without a third size it
 * is a ball, and the second one says what it is made of: 1 has dimples like a
 * golf ball, -1 shines like glass, and 0 is just smooth. If the third one is
 * less than 0, it is a wheel: half as wide as the first, as high as the second,
 * and with so many grooves.
 */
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
const RUBBER = [0.7, 0.05, 0.04] as const;

export function boxes(m: Machine, coat: Colour = RED, small = false): Box[] {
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

  if (m.kind === "foot" && small) {
    // So far away nobody sees your fingers.
    const swing = Math.sin(m.spin) * Math.min(1, m.speed / 5) * 0.12;
    add(-0.09, 0.22, swing, 0.08, 0.22, 0.09, DARK);
    add(0.09, 0.22, -swing, 0.08, 0.22, 0.09, DARK);
    add(0, 0.6, 0, 0.27, 0.17, 0.1, coat);
    add(0, 0.89, 0, 0.1, 0.12, 0.1, SKIN);
  } else if (m.kind === "foot") {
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
    const body = out.length;
    [-0.42, 0.42].forEach((x) =>
      [-0.72, 0.72].forEach((z) =>
        add(x, 0.2, z, 0.1, 0.2, -10, DARK, (m.x * s + m.z * c) * -5),
      ),
    );
    add(0, 0.36, 0, 0.47, 0.16, 1.15, coat);
    add(0, 0.64, -0.12, 0.4, 0.17, 0.58, [0.12, 0.2, 0.26], 0, 0.1);
    add(0, 0.82, -0.12, 0.41, 0.03, 0.5, coat);
    add(0, 0.38, 1.14, 0.4, 0.06, 0.03, [1, 0.9, 0.7], 0, 1.6);
    add(0, 0.42, -1.14, 0.4, 0.05, 0.03, [0.9, 0.05, 0.03], 0, 0.8);
    // All of it leans with the road.
    for (const b of out.slice(body)) {
      b[1] += ((b[0] - m.x) * s + (b[2] - m.z) * c) * Math.tan(m.pitch);
      b[7] += m.pitch;
    }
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
  } else if (m.kind === "rover") {
    const body = out.length;
    for (const side of [1, -1]) {
      const turn = side > 0 ? m.spin : m.busy;
      for (const z of [TYRE.long, -TYRE.long]) {
        add(side * TYRE.wide, TYRE.r, z, 1.9, TYRE.r, -18, RUBBER, turn);
      }
      add(side * 4.7, 4.3, 0, 0.6, 1.1, 8.2, DARK);
    }
    add(0, 4.1, 0, 4, 1.2, 6, RED);
    add(0, 5.4, 0, 4.3, 0.9, 1.5, [0.13, 0.14, 0.16]);
    add(0, 5.9, -3.9, 3, 0.9, 1.8, RED);
    // The green board, its two chips, and what is soldered to them.
    add(0, 5.7, 3.8, 2.9, 0.2, 2, [0.04, 0.3, 0.14]);
    add(1.2, 6, 3.6, 0.6, 0.2, 0.8, DARK);
    add(-1.2, 6, 3.6, 0.6, 0.2, 0.8, DARK);
    add(2, 6.7, 1.6, 0.13, 0.13, 2.4, [0.8, 0.07, 0.05], 0.3);
    add(0.6, 6.8, 1.4, 0.13, 0.13, 2.2, [0.85, 0.62, 0.05], 0.24);
    add(-1.6, 6.7, 1.6, 0.13, 0.13, 2.3, [0.07, 0.25, 0.7], 0.28);
    add(2.2, 6.1, 5.2, 0.24, 0.24, 0.24, [0.25, 0.5, 1], 0, 3);
    // Which of its four wires is on right now: forwards or backwards, each side.
    const [l, r] = m.motors ?? [0, 0];
    [l, -l, r, -r].forEach((v, i) => {
      const on = Math.max(0, v);
      const lamp = [0.12 + 0.75 * on, 0.16 + 0.5 * on, 0.1] as const;
      add(2.1 - i * 1.4, 7, -3.9, 0.42, 0.2, 0.42, lamp, 0, on * 2.4);
    });
    for (const b of out.slice(body)) {
      b[1] += ((b[0] - m.x) * s + (b[2] - m.z) * c) * Math.tan(m.pitch);
      b[7] += m.pitch;
    }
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
