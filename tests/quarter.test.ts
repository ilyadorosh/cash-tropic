import assert from "node:assert/strict";
import test from "node:test";
import { shape } from "../app/earth/land";
import {
  createGrowth,
  createMason,
  EVERY,
  LOTS,
  QUARTER,
  rolled,
  Wish,
} from "../app/earth/quarter";
import { placesFor, TURNS } from "../app/earth/turns";
import { AIR, Earth, isBuilt, NX, NY } from "../app/engine/matter";

const first = new Earth();
shape(first);
const { x, z, r, y } = QUARTER;
const { cells } = first;
const mason = createMason((i, m) => (cells[i] = m));
const wish = new Wish();
const place = (i: number) => [
  i % NX,
  Math.floor(i / NX) % NY,
  Math.floor(i / (NX * NY)),
];

test("before anybody turns the wheel, the quarter is the heart", () => {
  const was = cells.slice();
  rolled(360, 1, LOTS, wish);
  mason.build(wish, true);
  assert.ok(was.every((m, i) => m === cells[i]));
  // The heart is as big as six coins, whatever it is built of.
  rolled(360, 1, EVERY, wish);
  const many = wish.high.subarray(0, wish.many).filter((h) => h > 0).length;
  const coin = Math.PI * (r / 3.5) ** 2;
  assert.ok(Math.abs(many / coin - 6) < 0.12, `${many / coin}`);
});

test("whatever the wheel says, only the quarter changes", () => {
  const was = cells.slice();
  for (const t of TURNS)
    for (const houses of [true, false])
      for (const [k, knob] of t.knobs.entries())
        for (const part of [0, 0.37, 1]) {
          const at = knob.from + (knob.to - knob.from) * part;
          const v = t.knobs.map((q) => q.start);
          v[k] = knob.whole ? Math.round(at) : at;
          t.grow(v, placesFor(houses), wish);
          assert.ok(wish.many <= EVERY.many);
          for (const list of [wish.x, wish.z, wish.high, wish.wide])
            assert.ok(list.subarray(0, wish.many).every(Number.isFinite));
          mason.build(wish, houses);
          for (const text of [t.name(v), t.says(v), t.comes(v), t.high])
            assert.ok(typeof text === "string" && !/NaN|undefined/.test(text));
        }
  let other = 0;
  cells.forEach((m, i) => {
    if (m === was[i]) return;
    const [a, b, c] = place(i);
    if (Math.hypot(a + 0.5 - x, c + 0.5 - z) > r || b < y - 2) other++;
  });
  assert.equal(other, 0);
  // Turned back, everything is where it was.
  rolled(360, 1, LOTS, wish);
  mason.build(wish, true);
  assert.ok(was.every((m, i) => m === cells[i]));
});

test("every house in it stands, and every one has a way to it", () => {
  const e = new Earth();
  e.cells.set(cells);
  e.stir(x - r, y, z - r, x + r, y + 20, z + r);
  for (let i = 0; i < 400; i++) e.step();
  assert.equal(e.razed, 0);
  assert.equal(e.falls.length, 0);
  // A lane all around each house: nobody can be walled in.
  rolled(360, 1, LOTS, wish);
  let houses = 0;
  for (let i = 0; i < wish.many; i++) {
    if (wish.high[i] < 1) continue;
    houses++;
    const [a, b] = [Math.round(x + wish.x[i]), Math.round(z + wish.z[i])];
    assert.ok(isBuilt(e.get(a, y, b)), "a wall");
    assert.equal(e.get(a + 2, y, b), AIR, "and a lane");
  }
  assert.ok(houses > 120, `${houses} houses`);
});

test("it grows into place, and then it rests", () => {
  const e = new Earth();
  e.cells.set(cells);
  const growth = createGrowth((i, m) => e.paint(i, m));
  const flower = TURNS.find((t) => t.id === "seed")!;
  growth.ask((to, w) => flower.grow([137.5, 240], to, w), true);
  const highs: number[] = [];
  let steps = 0;
  while (growth.step(1 / 60) || steps === 0) {
    if (++steps > 200) assert.fail("it never rests");
    highs.push(e.top(x, z));
  }
  assert.ok(steps > 8, "it doesn't jump");
  assert.ok(highs.every((h, i) => i === 0 || h >= highs[i - 1]));
  assert.equal(growth.step(1 / 60), 0);
  // The same as if it had been built at once.
  const other = new Earth();
  other.cells.set(cells);
  flower.grow([137.5, 240], LOTS, wish);
  createMason((i, m) => other.paint(i, m)).build(wish, true);
  assert.ok(other.cells.every((m, i) => m === e.cells[i]));
});
