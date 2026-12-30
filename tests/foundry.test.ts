import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  type Layout,
  INTAKE,
  Run,
  STORE_AT,
  at,
  draw,
  pack,
  parse,
  starter,
} from "../app/foundry/belts";
import { BIT, joules, masked, read, unfit } from "../app/foundry/concepts";
import { cost } from "../app/foundry/stores";
import { SETUP, START, fingerprint, firstBreak } from "../app/lib/stone";

test("words become matter, life or ideas", () => {
  const kind = (t: string) => read(t).kind;
  assert.equal(kind("Buy coffee and bread"), "matter");
  assert.equal(kind("Fahrrad reparieren"), "matter");
  assert.equal(kind("Write to grandma about the house"), "life");
  assert.equal(kind("Record a podcast with Ada Lovelace"), "life");
  assert.equal(kind("this is like a routing system"), "idea");
  assert.equal(kind("https://example.com/a-car-and-a-house"), "idea");
  assert.equal(read("Fix the car").symbol, "Fe");
  assert.equal(joules(read("car").energy), "10¹¹ J");
  assert.ok(Math.abs(read("hi").energy / (16 * BIT) - 1) < 1e-9);
});

test("secrets and contact details are not fit for stone", () => {
  // Made up, in the shape of real ones.
  const key = "abc-" + "xY7".repeat(12);
  assert.ok(unfit(key));
  assert.ok(masked(key).length < 16 && unfit(masked(key)));
  assert.equal(masked("Fix the car"), "Fix the car");
  assert.ok(unfit("sk-" + "a1B2".repeat(6)));
  assert.ok(unfit("write to someone@example.com"));
  assert.ok(unfit("call +49 170 0000000"));
  for (const ok of [
    "Thank you for believing in me.",
    "Donaudampfschifffahrtsgesellschaft",
    "https://www.example.com/figure/Low-temperature-jet-cooling_fig1_366706944",
  ])
    assert.equal(unfit(ok), null, ok);
});

const crates = [
  { id: "a", kind: "idea" as const },
  { id: "b", kind: "matter" as const },
  { id: "c", kind: "life" as const },
  { id: "d", kind: "matter" as const },
];
function finish(layout: Layout) {
  const run = new Run(layout, crates);
  for (let i = 0; i < 2000 && !run.done && run.stuck === null; i++) run.tick();
  return run;
}

test("the first layout keeps ideas, fades things and carves people", () => {
  const run = finish(starter());
  assert.equal(run.stuck, null);
  const where = Object.fromEntries(run.delivered.map((d) => [d.id, d.store]));
  assert.deepEqual(where, { a: "keep", b: "fade", c: "carve", d: "fade" });
  assert.deepEqual(parse(pack(starter())), starter());
});

test("a broken belt, a loop and an empty floor stop instead of losing crates", () => {
  const cut = starter();
  cut.delete(at(9, 5));
  const run = finish(cut);
  assert.equal(run.stuck !== null, true);
  assert.equal(run.delivered.length + run.riding.length + run.left, 4);
  assert.equal(finish(new Map()).stuck, INTAKE);
  const loop: Layout = new Map();
  draw(loop, "belt", INTAKE, at(3, 1));
  draw(loop, "belt", at(3, 1), at(3, 3));
  draw(loop, "belt", at(3, 3), at(1, 3));
  draw(loop, "belt", at(1, 3), at(1, 1));
  assert.notEqual(finish(loop).stuck, null);
});

test("drawing joins belts and erasing takes the sorter first", () => {
  const l: Layout = new Map();
  draw(l, "belt", INTAKE, STORE_AT.keep);
  assert.equal(l.size, 14);
  assert.equal(finish(l).delivered.length, 4);
  draw(l, "life", at(4, 1), at(4, 1));
  draw(l, "erase", at(4, 1), at(4, 1));
  assert.deepEqual(l.get(at(4, 1)), { dir: 0 });
  draw(l, "erase", at(4, 1), at(4, 1));
  assert.equal(l.has(at(4, 1)), false);
});

test("changing one carved word breaks the chain", () => {
  let prev = START;
  const stones = ["one", "two", "three"].map((title, i) => {
    const s = { n: i + 1, id: `${i}`, title, author: null, at: "now", prev };
    prev = fingerprint(s);
    return { ...s, hash: prev };
  });
  assert.equal(firstBreak(stones), null);
  stones[1] = { ...stones[1], title: "too" };
  assert.equal(firstBreak(stones), 2);
  const file = readFileSync("drizzle/migrations/003_stone.sql", "utf8");
  const flat = (s: string) => s.replace(/\s+/g, " ");
  SETUP.forEach((s) => assert.ok(flat(file).includes(flat(s))));
});

test("longer lives cost more", () => {
  const t = "Thank you";
  assert.ok(cost("carve", t) > cost("keep", t));
  assert.ok(cost("carve", t) < 0.001);
});
