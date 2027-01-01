import assert from "node:assert/strict";
import test from "node:test";
import { AT, NEEDS, WALL } from "../app/soup/body";
import { creatureSrc, vegSrc } from "../app/soup/draw";
import { Life, ROUND, SHOP } from "../app/soup/life";
import { HELPERS, PARTS, PLANTS, TONGUES } from "../app/soup/plants";
import { recipe } from "../app/soup/recipe";
import { FEWEST, GOOD, type Pot, read, sum, write } from "../app/soup/sum";
import { TABLE } from "../app/soup/table";

const all = { salt: true, nori: true, sun: true, b12: true };
const most = (ids: string[]): Pot =>
  Object.fromEntries(
    PLANTS.filter((p) => ids.includes(p.id)).map((p) => [p.id, p.max]),
  );

test("thirty-six needs, and a full row of numbers for every plant", () => {
  assert.equal(WALL.length, 36);
  assert.equal(WALL.filter((n) => n.kind === "amino").length, 9);
  assert.equal(WALL.filter((n) => n.kind === "vitamin").length, 13);
  assert.equal(new Set(NEEDS.map((n) => n.id)).size, NEEDS.length);
  assert.deepEqual(Object.keys(TABLE).sort(), PLANTS.map((p) => p.id).sort());
  for (const p of PLANTS) {
    const row = TABLE[p.id];
    assert.equal(row.length, NEEDS.length + 1, p.id);
    assert.ok(
      row.every((n) => Number.isFinite(n) && n >= 0),
      p.id,
    );
    assert.equal(p.said.length, TONGUES.length, p.id);
    assert.ok(PARTS[p.part] && p.latin && p.fact, p.id);
    assert.ok(vegSrc(p.id).startsWith("data:image/svg+xml"), p.id);
  }
  for (const n of WALL)
    for (const how of ["grey", "asleep", "awake"] as const)
      assert.ok(creatureSrc(n.id, how).length > 200, n.id);
});

test("nobody is awake for free, and no plant has all of it", () => {
  assert.equal(sum({}, {}, "soup").awake, 0);
  const plants = sum(most(PLANTS.map((p) => p.id)), {}, "soup");
  const asleep = WALL.filter((n) => plants.share[NEEDS.indexOf(n)] < 1);
  // For these you need bacteria, sun, and the sea.
  assert.deepEqual(asleep.map((n) => n.id).sort(), ["B12", "D", "I", "Na"]);
});

test("the one that is shown wakes all of them", () => {
  const s = sum(GOOD.pot, GOOD.help, "soup");
  assert.equal(s.awake, 36);
  assert.ok(s.kcal < 2000 && s.grams < 2000, `${s.kcal} kcal, ${s.grams} g`);
  for (const [id, n] of Object.entries(GOOD.pot))
    assert.ok(n <= PLANTS.find((p) => p.id === id)!.max, id);
});

test("with five plants there is exactly one way, and none with four", () => {
  const ids = PLANTS.map((p) => p.id);
  // What every plant brings at the most, so that adding up is all that's left.
  const rows = ids.map((id) => sum(most([id]), {}, "soup").share);
  const help = sum({}, all, "soup").share;
  const sun = sum(most(["mushroom"]), { sun: true }, "soup").share;
  rows[ids.indexOf("mushroom")] = sun;
  const must = WALL.map((n) => NEEDS.indexOf(n));
  let found: string[][] = [];
  const pick = (from: number, left: number, got: number[], who: string[]) => {
    if (!left) {
      if (must.every((i) => got[i] >= 1)) found.push(who);
      return;
    }
    for (let k = from; k <= ids.length - left; k++)
      pick(
        k + 1,
        left - 1,
        got.map((g, i) => g + rows[k][i]),
        [...who, ids[k]],
      );
  };
  pick(0, FEWEST - 1, help, []);
  assert.equal(found.length, 0, "four");
  pick(0, FEWEST, help, []);
  assert.equal(found.length, 1, "five");
  assert.equal(sum(most(found[0]), all, "soup").awake, 36);
  found = [];
});

test("a press leaves the fibre behind, and gets nothing out of a bean", () => {
  const pot = { bean: 2, carrot: 2 };
  const juice = sum(pot, {}, "juice");
  const soup = sum(pot, {}, "soup");
  const fib = NEEDS.findIndex((n) => n.id === "fib");
  assert.deepEqual(juice.out, ["bean"]);
  assert.ok(juice.share[fib] < soup.share[fib] / 3);
  const everything = sum(most(PLANTS.map((p) => p.id)), all, "juice");
  assert.ok(everything.awake < 36 && everything.grams > 4000);
});

test("a cell keeps itself in balance, without a brain", () => {
  /** Seconds in balance, in the middle of sixty cells. */
  const middle = (w: number, tall: number, auto: boolean, iron = 1) => {
    const all = Array.from({ length: 60 }, () => {
      const share = NEEDS.map(() => 1);
      share[AT.Fe] = iron;
      const cell = new Life(share);
      cell.size(w, tall);
      cell.start(auto);
      for (let i = 0; !cell.over && i < ROUND * 120; i++) {
        // Somebody who taps without looking.
        if (!auto && i % 54 === 0)
          if (Math.random() < 0.7)
            cell.build(Math.floor(Math.random() * SHOP.length));
          else cell.remove(Math.floor(Math.random() * 8));
        cell.step(1 / 60);
      }
      assert.ok(cell.over);
      return cell.good;
    });
    return all.sort((a, b) => a - b)[30];
  };
  for (const [w, tall] of [
    [361, 282],
    [650, 300],
  ]) {
    assert.ok(middle(w, tall, true) > 36, `${w}: alone`);
    assert.ok(middle(w, tall, false) < 12, `${w}: blind`);
    assert.ok(middle(w, tall, true, 0.05) < 20, `${w}: no iron in the soup`);
  }
});

test("a soup fits into a link, and comes out the same", () => {
  const link = write(GOOD.pot, GOOD.help, "juice");
  const back = read(`#${link}`)!;
  assert.deepEqual(back.pot, GOOD.pot);
  assert.deepEqual(back.help, GOOD.help);
  assert.equal(back.way, "juice");
  // Whatever else somebody writes into a link stays outside.
  assert.equal(read("#<b>-carrot-9carrot-__proto__3"), undefined);
  assert.deepEqual(read("#carrot9-nobody4")!.pot, { carrot: 4 });
});

test("the recipe is one you can really cook, without getting ill", () => {
  const beans = recipe({ bean: 2, carrot: 1 }, {}, "soup", 2);
  const said = beans.steps.join(" ");
  assert.match(beans.steps[0], /evening before.*beans/);
  assert.match(said, /Pour the soaking water away/);
  assert.match(said, /10 minutes hard/);
  // Two spoons of linseed a day, the BfR says, and not more.
  const flax = PLANTS.find((p) => p.id === "flax")!;
  assert.ok(flax.g * flax.max <= 20);
  const r = recipe(GOOD.pot, GOOD.help, "soup", 4);
  for (const id of Object.keys(GOOD.pot)) {
    const { name, g } = PLANTS.find((p) => p.id === id)!;
    const low = name[0].toLowerCase() + name.slice(1);
    assert.ok(r.things.includes(`${GOOD.pot[id] * g * 4} g ${low}`), name);
    assert.ok(r.steps.join(" ").toLowerCase().includes(low), `${name}: when?`);
  }
  assert.ok(r.things.some((t) => t.includes("iodised salt")));
  assert.ok(HELPERS.every((h) => h.does));
});
