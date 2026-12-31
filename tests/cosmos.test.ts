import assert from "node:assert/strict";
import test from "node:test";
import { Cosmos } from "../app/cosmos/sim";

const C = 1000;
const GM = 128000 * 60;
/** Where nothing comes back from: 2GM/c². */
const RS = (2 * GM) / C ** 2;

interface Body {
  x: number;
  y: number;
  ux: number;
  uy: number;
  m: number;
  r: number;
  w: number;
  gone?: boolean;
}
/** The part of the game that the tests look at. */
interface Sky {
  step(dt: number, fingers?: object): { type: string }[];
  w: {
    mode: string;
    you: Body;
    big: Body[];
    P: Record<"x" | "y" | "u" | "v" | "m", Float32Array> & { n: number };
  };
  _: {
    add(b: object): Body;
    impact(a: Body, b: Body): boolean;
    spray(...grain: number[]): boolean;
  };
}
const create = (options: object) => Cosmos.create(options) as unknown as Sky;

/** Empty space with one star that stays where it is, and you. */
function alone(m = 0.3) {
  const sim = create({ seed: 1, config: { EMPTY: 1 }, m });
  const star = sim._.add({
    k: "star",
    x: 0,
    y: 0,
    ux: 0,
    uy: 0,
    m: 60,
    pin: { x: 0, y: 0 },
  });
  return { sim, star, you: sim.w.you };
}

/** The same place, measured the way Schwarzschild measured it. */
const round = (r: number) => r * (1 + RS / (4 * r)) ** 2;

/** How far the nearest point moves on in one lap, by the book. */
function advance(near: number, far: number) {
  const a = 1 / round(far);
  const b = 1 / round(near);
  const c = 1 / RS - a - b;
  const n = 2000;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const t = -Math.PI / 2 + (Math.PI * (i + 0.5)) / n;
    const u = (a + b) / 2 + ((b - a) / 2) * Math.sin(t);
    sum += Math.PI / n / Math.sqrt(RS * (c - u));
  }
  return 2 * sum - 2 * Math.PI;
}

test("an orbit turns by what general relativity says, not by nothing", () => {
  const { sim, you } = alone();
  Object.assign(you, { x: 210, y: 0, ux: 0, uy: 158 });
  const turns: { r: number; a: number }[] = [];
  let [r1, r2, a1, all] = [210, 210, 0, 0];
  for (let i = 0; i < 60 * 60 && turns.length < 6; i++) {
    sim.step(1 / 240);
    const r = Math.hypot(you.x, you.y);
    const a = Math.atan2(you.y, you.x);
    all += Math.atan2(Math.sin(a - a1), Math.cos(a - a1));
    if ((r1 < r2 && r1 < r) || (r1 > r2 && r1 > r && i > 9))
      turns.push({ r: r1, a: all });
    [r2, r1, a1] = [r1, r, a];
  }
  assert.ok(turns.length >= 5, "it goes round and round");
  const near = turns.filter((_, i) => i % 2 === 0);
  const far = turns.filter((_, i) => i % 2 === 1);
  const seen = near[1].a - near[0].a - 2 * Math.PI;
  const book = advance(near[0].r, far[0].r);
  assert.ok(book > 0.3, "and close enough to the star to notice");
  assert.ok(
    Math.abs(seen / book - 1) < 0.02,
    `${seen.toFixed(4)} rad, the book says ${book.toFixed(4)}`,
  );
});

/** By how much a ray turns that would pass at distance b, by the book. */
function turned(b: number) {
  const h = 1e-3;
  const bend = (u: number) => 1.5 * RS * u * u - u;
  let [u, v, a] = [0, 1 / b, 0];
  do {
    const mid = u + (h / 2) * v;
    v += h * bend(mid);
    u = mid + (h / 2) * v;
    a += h;
  } while (u > 0);
  return a - Math.PI;
}

test("light bends by what general relativity says", () => {
  // Close to the star, because its pull ends at the edge of its bubble.
  for (const b of [120, 160, 200]) {
    const { sim, you } = alone();
    Object.assign(you, { x: 0, y: 1500, ux: 0, uy: 0 });
    sim._.spray(-1100, b, 1, 0, 0, 3, 7000, 60);
    const p = sim.w.P;
    for (let i = 0; i < 60 * 12 && p.n && p.x[0] < 1100; i++) sim.step(1 / 60);
    assert.equal(p.n, 1);
    const seen = Math.atan2(-p.v[0], p.u[0]);
    const book = turned(b);
    assert.ok(
      Math.abs(seen / book - 1) < 0.06,
      `${seen.toFixed(4)} rad, the book says ${book.toFixed(4)}`,
    );
  }
});

test("an impact loses no mass, no momentum and no spin", () => {
  const { sim, you, star } = alone(2);
  sim.w.big = sim.w.big.filter((q) => q !== star);
  Object.assign(you, { x: 0, y: 0, ux: 30, uy: -10, w: 0.4 });
  const other = sim._.add({
    k: "planet",
    x: 24,
    y: 40,
    ux: -110,
    uy: -160,
    m: 1.2,
    w: -0.7,
  });
  const p = sim.w.P;
  const sum = () => {
    const all = [0, 0, 0, 0];
    const add = (m: number, x: number, y: number, u: number, v: number) => {
      all[0] += m;
      all[1] += m * u;
      all[2] += m * v;
      all[3] += m * (x * v - y * u);
    };
    for (const q of sim.w.big) {
      if (q.gone) continue;
      add(q.m, q.x, q.y, q.ux, q.uy);
      all[3] += 0.4 * q.m * q.r ** 2 * q.w;
    }
    for (let i = 0; i < p.n; i++) add(p.m[i], p.x[i], p.y[i], p.u[i], p.v[i]);
    return all;
  };
  const before = sum();
  const stuck = sim._.impact(you, other);
  if (stuck) other.gone = true;
  const after = sum();
  assert.ok(stuck && p.n > 0, "they merge, and some of it flies away");
  const size = [before[0], 400, 400, 40000];
  before.forEach((v, i) =>
    assert.ok(
      Math.abs(after[i] - v) / size[i] < 2e-3,
      `${["mass", "momentum", "momentum", "spin"][i]}: ${v} became ${after[i]}`,
    ),
  );
});

test("falling into a star costs only a moment", () => {
  const sim = create({ seed: 5 });
  const { you } = sim.w;
  Object.assign(you, { ux: 0, uy: -40 });
  const seen = new Set<string>();
  for (let i = 0; i < 60 * 9; i++)
    for (const e of sim.step(1 / 60)) seen.add(e.type);
  assert.ok(seen.has("rewind") && seen.has("resume"), [...seen].join());
  assert.equal(sim.w.mode, "play");
  assert.ok(you.m > 0.5 && Math.hypot(you.x, you.y) > 60);
});

test("a finger bends space, and you fall toward it", () => {
  const go = (press: boolean) => {
    const sim = create({ seed: 3 });
    const { you } = sim.w;
    const at = { id: 1, x: you.x - 160, y: you.y + 90, vx: 0, vy: 0 };
    for (let i = 0; i < 40; i++)
      sim.step(1 / 60, press ? { scale: 1, dents: [at] } : {});
    return Math.hypot(you.x - at.x, you.y - at.y);
  };
  assert.ok(go(true) < go(false) - 5);
});

test("the same seed gives the same sky", () => {
  const go = () => {
    const sim = create({ seed: 3 });
    for (let i = 0; i < 200; i++) sim.step(1 / 60);
    const { you, P, big } = sim.w;
    return [you.x, you.y, you.m, P.n, big.length];
  };
  assert.deepEqual(go(), go());
});
