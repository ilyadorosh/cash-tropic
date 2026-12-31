import type { Box, Kind, Machine } from "./machines";
import { type Earth, GRASS, NX, NY, NZ } from "./matter";

/** Something round. It rolls until the ground has had enough of it. */
export interface Ball {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  /** A golf ball is 1, and a table tennis ball is next to nothing. */
  mass: number;
  /** How much of its speed it keeps when it hits something. */
  spring: number;
  colour: readonly [number, number, number];
  /** 1 with dimples, 0 smooth, -1 like glass. */
  skin: number;
  /** Where it rolls to, and how far it has turned. */
  yaw: number;
  roll: number;
}
export const ball = (
  x: number,
  z: number,
  r: number,
  e: Earth,
  more: Partial<Ball> = {},
): Ball => ({
  ...{ x, y: e.top(x, z) + r, z, vx: 0, vy: 0, vz: 0, r },
  ...{ mass: 1, spring: 0.55, colour: [0.9, 0.89, 0.86], skin: 1 },
  ...{ yaw: 0, roll: 0 },
  ...more,
});

/** Half as wide, half as long, and as high as whatever pushes them. */
const BODY: Partial<Record<Kind, [number, number, number]>> = {
  foot: [0.35, 0.35, 0.95],
  car: [0.55, 1.2, 0.9],
  drone: [0.6, 0.6, 0.4],
  wheel: [5.2, 6, 5],
  dozer: [6, 5.2, 4],
  borer: [3.7, 8, 8],
  rover: [9.1, 10.5, 7.5],
};
const DOWN = 160;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** One moment for all of them. Whoever drives into one pushes it along. */
export function rollOn(all: Ball[], e: Earth, dt: number, by?: Machine | null) {
  for (const b of all) {
    const low = b.y - b.r;
    const ground = e.top(b.x, b.z, b.y + 0.5);
    if (low > ground + 0.03) b.vy -= DOWN * dt;
    else {
      if (low < ground) b.y = ground + b.r;
      if (b.vy < -14) b.vy *= -b.spring;
      else if (b.vy < 0) b.vy = 0;
      const speed = Math.hypot(b.vx, b.vz);
      // It feels where it goes down, and rolls there by itself.
      const up = (x: number, z: number) =>
        Math.min(ground + 2, e.top(b.x + x, b.z + z, b.y + 0.5));
      const fall = [up(1.6, 0) - up(-1.6, 0), up(0, 1.6) - up(0, -1.6)];
      if (speed > 1 || Math.abs(fall[0]) + Math.abs(fall[1]) > 1) {
        b.vx -= fall[0] * 26 * dt;
        b.vz -= fall[1] * 26 * dt;
      }
      const under = e.get(Math.floor(b.x), ground - 1, Math.floor(b.z));
      const drag = (under === GRASS ? 24 : 14) * dt;
      const now = Math.hypot(b.vx, b.vz);
      const keep = now > drag ? 1 - drag / now : 0;
      b.vx *= keep;
      b.vz *= keep;
    }
    if (!b.vx && !b.vy && !b.vz) continue;
    b.y = clamp(b.y + b.vy * dt, b.r, NY + 60);
    for (const axis of ["x", "z"] as const) {
      const v = axis === "x" ? b.vx : b.vz;
      if (!v) continue;
      const to = b[axis] + v * dt;
      const nose = to + Math.sign(v) * b.r;
      const [x, z] = axis === "x" ? [nose, b.z] : [b.x, nose];
      const wall = e.solid(x, b.y + b.r * 0.3, z);
      const step = !wall && e.solid(x, b.y - b.r + 0.1, z);
      if (wall || (step && Math.abs(v) < 5)) {
        if (axis === "x") b.vx *= -b.spring;
        else b.vz *= -b.spring;
        continue;
      }
      // Over a small edge it hops, and that costs it whatever it fell.
      if (step) {
        b.y += Math.min(0.6, b.r * 0.3);
        b.vy = Math.max(b.vy, 0);
      }
      b[axis] = clamp(to, b.r, (axis === "x" ? NX : NZ) - b.r);
    }
    const speed = Math.hypot(b.vx, b.vz);
    if (speed > 0.3) b.yaw = Math.atan2(b.vx, b.vz);
    b.roll -= (speed * dt) / b.r;
  }

  const body = by && BODY[by.kind];
  if (by && body) {
    const [hx, hz, high] = body;
    const [s, c] = [Math.sin(by.yaw), Math.cos(by.yaw)];
    // On foot you go where you are heading, and not where you look.
    const way = by.kind === "foot" ? by.turn : by.yaw;
    for (const b of all) {
      const [dx, dz] = [b.x - by.x, b.z - by.z];
      if (b.y - b.r > by.y + high || b.y + b.r < by.y) continue;
      const [x, z] = [c * dx - s * dz, s * dx + c * dz];
      const [nx, nz] = [clamp(x, -hx, hx), clamp(z, -hz, hz)];
      let [ax, az] = [x - nx, z - nz];
      let far = Math.hypot(ax, az);
      if (far >= b.r) continue;
      if (far < 0.001) {
        // It got under it. Then out, to the nearest side.
        if (hx - Math.abs(x) < hz - Math.abs(z))
          [ax, az, far] = [Math.sign(x) || 1, 0, Math.abs(x) - hx];
        else [ax, az, far] = [0, Math.sign(z) || 1, Math.abs(z) - hz];
      } else [ax, az] = [ax / far, az / far];
      const n = [c * ax + s * az, -s * ax + c * az];
      const out = Math.min(b.r - far, 1.5);
      if (!e.solid(b.x + n[0] * (out + b.r), b.y, b.z + n[1] * (out + b.r))) {
        b.x += n[0] * out;
        b.z += n[1] * out;
      }
      // How fast that part of it comes along.
      const turn = by.kind === "foot" ? 0 : by.turn;
      const v = [
        Math.sin(way) * by.speed + turn * (c * nz - s * nx),
        Math.cos(way) * by.speed - turn * (s * nz + c * nx),
      ];
      const into = (b.vx - v[0]) * n[0] + (b.vz - v[1]) * n[1];
      if (into >= 0) continue;
      b.vx -= n[0] * into * 1.3;
      b.vz -= n[1] * into * 1.3;
    }
  }

  for (let i = 0; i < all.length; i++)
    for (let k = i + 1; k < all.length; k++) {
      const [a, b] = [all[i], all[k]];
      const d = [b.x - a.x, b.y - a.y, b.z - a.z];
      const far = Math.hypot(d[0], d[1], d[2]);
      const gap = far - a.r - b.r;
      if (gap >= 0 || !far) continue;
      const n = d.map((v) => v / far);
      const [ma, mb] = [b.mass, a.mass].map((m) => m / (a.mass + b.mass));
      a.x += n[0] * gap * ma;
      a.z += n[2] * gap * ma;
      b.x -= n[0] * gap * mb;
      b.z -= n[2] * gap * mb;
      const into = (b.vx - a.vx) * n[0] + (b.vz - a.vz) * n[2];
      if (into >= 0) continue;
      const push = into * (1 + Math.min(a.spring, b.spring));
      a.vx += n[0] * push * ma;
      a.vz += n[2] * push * ma;
      b.vx -= n[0] * push * mb;
      b.vz -= n[2] * push * mb;
    }
}

/** What they look like. Without a third size a box is round. */
export const round = (all: Ball[]): Box[] =>
  all.map(
    ({ x, y, z, r, skin, yaw, roll, colour: [red, green, blue] }) =>
      [x, y, z, r, skin, 0, yaw, roll, red, green, blue, 0] as Box,
  );
