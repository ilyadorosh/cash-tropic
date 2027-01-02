import assert from "node:assert/strict";
import test from "node:test";
import {
  bend,
  bentArea,
  coin,
  drawn,
  inCoin,
  passes,
  pen,
  spot,
  swept,
} from "../app/t/heart";
import { type Figure, FIGURES, type Pen } from "../app/t/figures";
import { createSchool, LESSONS, thinks } from "../app/t/learn";
import { createPlay } from "../app/t/play";
import { places, plant, type Tree } from "../app/t/redblack";
import { GOLDEN, least, room } from "../app/t/seeds";
import { hashTree, hex, sha256 } from "../app/t/sha";
import type { Stage } from "../app/t/stage";
import {
  dice,
  GRID,
  type Inks,
  MANY,
  Stones,
  TAU,
  under,
} from "../app/t/stones";
import { createWheel, type Knob, turnAt, way } from "../app/t/wheel";

const near = (a: number, b: number, by: number, what = "") =>
  assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);

test("every stone knows its place", () => {
  for (let i = 0; i < MANY; i++)
    assert.equal(under(GRID[i * 2], GRID[i * 2 + 1]), i);
  assert.equal(under(9, 0), -1);
});

test("the heart is six coins big, and sixteen long", () => {
  for (const [k, area] of [
    [1, 6],
    [2, 12],
    [3, 20],
  ]) {
    near(swept(TAU, k), area, 1e-9);
    // The same, step by step: thin triangles from the middle, and short lines.
    let [sum, long] = [0, 0];
    for (let i = 0; i < 4000; i++) {
      const [a, b] = [pen((i / 4000) * TAU, k), pen(((i + 1) / 4000) * TAU, k)];
      sum += (a[0] * b[1] - a[1] * b[0]) / 2;
      long += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    near(sum / (Math.PI * coin(k) ** 2), area, 0.001, "area");
    near(long / coin(k), 8 * (k + 1), 0.001, "length");
    near(drawn(TAU, k), 8 * (k + 1), 1e-6, "length by formula");
    // And counted, stone by stone.
    const stones = passes(k).filter((t) => t < Infinity).length;
    near(stones / inCoin(k), area, area * 0.03, "counted");
  }
  near(drawn(1, 1), 8 * (1 - Math.cos(0.5)), 1e-9);
});

test("the arm passes the stones one after the other", () => {
  const when = passes(1);
  const half = when.filter((t) => t < Math.PI).length;
  near(half / when.filter((t) => t < Infinity).length, 0.5, 0.02);
  for (let i = 0; i < inCoin(1); i++) assert.ok(when[i] < Infinity);
});

/** How far this point is from the heart's line. */
function off(x: number, z: number) {
  let least = Infinity;
  for (let i = 0; i < 3000; i++) {
    const [a, b] = pen((i / 3000) * TAU, 1);
    least = Math.min(least, Math.hypot(a - x, b - z));
  }
  return least;
}
test("two times, and squared: the same heart in the same place", () => {
  for (let i = 0; i < 40; i++) {
    const u = (i / 40) * TAU;
    // A thread from a to 2a touches it after a third of the way.
    const [a, b] = [spot(i, 40), spot(2 * i, 40)];
    assert.ok(off((2 * a[0] + b[0]) / 3, (2 * a[1] + b[1]) / 3) < 0.005);
    // The edge of one coin, squared.
    const w = bend(Math.sin(u), Math.cos(u), 2);
    assert.ok(off(w.x, w.z) < 0.005, `${i}`);
  }
  near(bentArea(1), 1, 1e-9);
  near(bentArea(2), 6, 1e-9);
  // To the power of 1 nothing happens.
  const same = bend(0.3, -0.4, 1);
  near(same.x, 0.3, 1e-9);
  near(same.z, -0.4, 1e-9);
  assert.equal(same.wide, 1);
  assert.ok(Math.abs(same.turn) === 0);
});

test("hashes, like in Bitcoin", () => {
  const text = (s: string) => new TextEncoder().encode(s);
  assert.equal(
    hex(sha256(text("abc"))),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  );
  assert.equal(
    hex(sha256(text(""))),
    "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  );
  // So long that it needs a second block.
  assert.equal(
    hex(
      sha256(text("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")),
    ),
    "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
  );
  // Block 170, with the first payment from one person to another. It writes its
  // numbers backwards.
  const id = (s: string) =>
    Uint8Array.from(s.match(/../g)!.map((b) => parseInt(b, 16))).reverse();
  const rows = hashTree([
    id("b1fea52486ce0c62bb442b530a3f0132b826c74e473d1f2c220bfa78111c5082"),
    id("f4184fc596403b9d638783cf57adfe4c75c605f6356fbc91338530e9831e9e16"),
  ]);
  assert.equal(
    hex(rows[0][0].slice().reverse()),
    "7dac2c5666815c17a3b36427de37bb9d2e2c5ccec3f8633eb91a4205cb4c10ff",
  );
  // One leaf is new: everything up to the root, and nothing else.
  const leaves = Array.from({ length: 64 }, (_, i) => text(String(i)));
  const before = hashTree(leaves);
  const after = hashTree(
    leaves.map((l, i) => (i === 23 ? text("something else") : l)),
  );
  const fresh = before.map((row, r) =>
    row.flatMap((h, i) => (hex(h) === hex(after[r][i]) ? [] : [i])),
  );
  assert.deepEqual(fresh, [[0], [0], [1], [2], [5], [11], [23]]);
});

test("red and black keep the tree flat", () => {
  const fair = ({ knots, root }: Tree) => {
    const walk = (i: number, low: number, high: number): number => {
      if (i < 0) return 1;
      const k = knots[i];
      assert.ok(k.key > low && k.key < high, "sorted");
      if (k.red)
        for (const c of [k.left, k.right])
          assert.ok(c < 0 || !knots[c].red, "no two red ones in a row");
      for (const c of [k.left, k.right]) assert.ok(c < 0 || knots[c].up === i);
      const [a, b] = [walk(k.left, low, k.key), walk(k.right, k.key, high)];
      assert.equal(a, b, "as many black ones on every way");
      return a + (k.red ? 0 : 1);
    };
    assert.ok(!knots[root].red);
    walk(root, -Infinity, Infinity);
  };
  const roll = dice(5);
  const mixed = Array.from({ length: 99 }, (_, i) => i + 1)
    .map((n) => [roll(), n])
    .sort((a, b) => a[0] - b[0])
    .map((p) => p[1]);
  const row = mixed.slice().sort((a, b) => a - b);
  for (const keys of [mixed, row])
    for (let n = 1; n <= 99; n++) {
      const t = plant(keys.slice(0, n));
      fair(t);
      const { deep, rank } = places(t);
      assert.ok(Math.max(...deep) < 2 * Math.log2(n + 1));
      const sorted = t.knots.map((k) => k.key).sort((a, b) => a - b);
      t.knots.forEach((k, i) => assert.equal(sorted[rank[i]], k.key));
    }
  // Without the rule, sorted numbers make one long line.
  assert.equal(Math.max(...places(plant(row, false)).deep), 98);
  assert.equal(plant(row, false).turns, 0);
});

test("with the golden angle there is room, however many come", () => {
  near(GOLDEN, 137.5078, 0.0001);
  // For one size of flower, others can be as good. But then it grows.
  assert.ok(room(600, 122.82) > room(600, GOLDEN));
  const best = least(GOLDEN, 6000);
  assert.ok(best > 0.85 && best < 1, `${best}`);
  for (let a = 1; a < 180; a += 0.25) assert.ok(least(a, 6000) < best, `${a}`);
  assert.ok(least(120, 1300) < 0.1);
});

test("the network learns the heart, and can go back", () => {
  const school = createSchool(7);
  const inside = passes(1);
  const right = (w: Float32Array) => {
    let n = 0;
    for (let i = 0; i < MANY; i++)
      if (
        thinks(w, GRID[i * 2], GRID[i * 2 + 1]) > 0.5 ===
        inside[i] < Infinity
      )
        n++;
    return n / MANY;
  };
  const first = school(0);
  const last = right(school(LESSONS));
  assert.ok(right(first) < 0.8 && last > 0.96, `${right(first)} ${last}`);
  assert.equal(school(0), first);
  assert.deepEqual(createSchool(7)(12), school(12));
});

test("a wheel for one number", () => {
  near(turnAt(1, 0), 0.25, 1e-9);
  near(way(0.45, -0.45), 0.1, 1e-9);
  const knob: Knob = {
    ...{ name: "k", from: 0, to: 10, start: 2, round: 1, step: 0.1 },
    ...{ nice: [3], runs: 1, show: String },
  };
  const w = createWheel(knob);
  w.hold(true);
  for (let i = 0; i < 20; i++) w.move(0.0496, 0.016);
  // Close to a nice number it holds on.
  assert.equal(w.value, 3);
  w.hold(false);
  assert.ok(!w.still);
  for (let i = 0; i < 200; i++) w.roll(0.016);
  assert.ok(w.still && w.value > 3.2 && w.value < 5, `${w.value}`);
  for (let i = 0; i < 99; i++) w.click(1);
  assert.equal(w.value, 10);
  w.click(-1);
  near(w.value, 9.9, 1e-9);
  const whole = createWheel({ ...knob, step: 1, whole: true, nice: [] });
  whole.move(0.4, 0.1);
  assert.equal(whole.value, 2);
  whole.move(0.2, 0.1);
  assert.equal(whole.value, 3);
});

test("a small hexagon stays one, also with a twist", () => {
  const h = 1e-5;
  for (const [x, z, p, q] of [
    [0.3, 0.2, 2, 0],
    [-0.5, -0.3, 1.4, 0.6],
    [0.1, -0.7, 3, -0.4],
  ]) {
    const a = bend(x, z, p, q);
    for (let i = 0; i < 6; i++) {
      const u = (i / 6) * TAU;
      const b = bend(x + h * Math.sin(u), z + h * Math.cos(u), p, q);
      // Every corner is as far away, and all of them have turned the same way.
      near(Math.hypot(b.x - a.x, b.z - a.z) / h, a.wide, 1e-3 * a.wide);
      const turned = Math.atan2(b.x - a.x, b.z - a.z) - u - a.turn;
      near(Math.cos(turned), 1, 1e-6);
    }
  }
});

test("it runs by itself, from one figure to the next, until you take over", () => {
  let clicks = 0;
  const play = createPlay({ change() {}, click: () => clicks++, stop() {} });
  const tilts: number[] = [];
  const shown: Array<[string, number]> = [];
  const stage = {
    ...{ wake() {}, tilted: 52 },
    tilt(deg: number) {
      tilts.push(deg);
      stage.tilted = deg;
    },
    show: (f: Figure, v: number[]) => void shown.push([f.id, v[0]]),
  };
  play.on(stage as unknown as Stage);
  for (let i = 0; i < 60 * 110; i++) play.step(1 / 60);
  const order = shown.map((s) => s[0]).filter((id, i, a) => id !== a[i - 1]);
  assert.deepEqual(
    order.slice(0, FIGURES.length + 1),
    [...FIGURES, FIGURES[0]].map((f) => f.id),
  );
  // Every figure came to its end, and then you saw it from its other side.
  for (const f of FIGURES) {
    const end = f.stops[f.stops.length - 1];
    assert.ok(
      shown.some(([id, v]) => id === f.id && v === end),
      f.id,
    );
    assert.ok(tilts.includes(f.then));
  }
  assert.equal(clicks, 0);

  play.open(0);
  play.hold(true);
  assert.ok(!play.runs);
  const [was] = play.values;
  for (let i = 0; i < 10; i++) {
    play.turn(-0.01, 1 / 60);
    play.step(1 / 60);
  }
  const wanted = Math.max(0, was - 36);
  near(play.values[0], wanted, 1.5);
  play.take(1);
  play.click(1);
  play.step(1 / 60);
  assert.equal(play.values[1], 2);
  assert.match(play.figure.name(play.values), /disc/);
});

test("every leaf keeps what lies in it", () => {
  const play = createPlay({ change() {}, click() {}, stop() {} });
  play.open(5);
  const turn = (k: number, clicks: number) => {
    play.take(k);
    play.click(clicks);
    play.step(0.01);
    return [play.figure.comes(play.values), play.values[1]] as const;
  };
  const [before, nine] = turn(0, 0);
  const [after, other] = turn(1, 3);
  assert.notEqual(after, before);
  assert.equal(other, nine + 3);
  // The next leaf has its own, and the root does not care where you look.
  assert.deepEqual(turn(0, 1), [after, nine + 1]);
  assert.deepEqual(turn(0, -1), [after, other]);
  assert.equal(turn(1, -3)[0], before);
});

test("every figure can show every number", () => {
  const ink = [0.5, 0.5, 0.5] as const;
  const inks = new Proxy({}, { get: () => ink }) as Inks;
  const now = new Stones();
  let [threads, words] = [0, 0];
  const fine = (a: readonly number[]) => assert.ok(a.every(Number.isFinite));
  const pen: Pen = {
    line: (a, b) => (threads++, fine([...a, ...b])),
    dot: (a) => (threads++, fine(a)),
    word: (a) => (words++, fine(a)),
  };
  for (const f of FIGURES)
    for (const [k, knob] of f.knobs.entries())
      for (let n = 0; n <= 40; n++) {
        const at = knob.from + ((knob.to - knob.from) * n) / 40;
        const v = f.knobs.map((q) => q.start);
        v[k] = knob.whole ? Math.round(at) : at;
        f.lay(v, now, inks);
        fine(Array.from(now.at));
        fine(Array.from(now.body));
        threads = words = 0;
        f.draw(v, now, pen, inks);
        // As many as the stage has room for.
        assert.ok(threads <= 1400 && words <= 128, `${f.id} ${threads}`);
        for (const text of [f.name(v), f.comes(v), f.says(v), f.high])
          assert.ok(
            !/NaN|undefined|Infinity/.test(text) && text.length < 82,
            text,
          );
        // Nobody lies far outside of the picture.
        for (let i = 0; i < MANY; i++)
          if (now.at[i * 4 + 3] > 0)
            assert.ok(Math.hypot(now.at[i * 4], now.at[i * 4 + 1]) < 4.3, f.id);
      }
});
