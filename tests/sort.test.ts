import assert from "node:assert/strict";
import test from "node:test";
import {
  cost,
  fewest,
  Lane,
  piles,
  record,
  SHAPES,
  tidy,
  WAYS,
} from "../app/sort/trace";

test("every way sorts every kind of data, down to the last grain", () => {
  for (const way of WAYS)
    for (const shape of SHAPES)
      for (const n of [1, 2, 3, 17, 64]) {
        const v = piles(shape.id, n, 24);
        const want = v.slice().sort((a, b) => a - b);
        assert.deepEqual(record(way, v).sorted, want, `${way.id} ${n}`);
      }
});

test("time runs both ways", () => {
  const v = piles("random", 40, 20);
  for (const way of WAYS) {
    const lane = new Lane(way, v);
    const now = () => lane.cells?.values() ?? lane.values;
    lane.seek(Infinity);
    assert.ok(tidy(now()), way.id);
    const half = Math.floor(lane.count / 2);
    lane.seek(half);
    const then = [...now()];
    lane.seek(3);
    lane.seek(half);
    assert.deepEqual([...now()], then, `${way.id} in the middle`);
    lane.seek(0);
    assert.deepEqual([...now()], v, `${way.id} at the start`);
  }
});

test("twice as much sand costs what the books say", () => {
  const twice = (id: string, shape: "random" | "nearly" | "backwards") => {
    const way = WAYS.find((w) => w.id === id)!;
    // Luck evens out over a few tries.
    const sum = (n: number) =>
      [1, 2, 3, 4, 5].reduce(
        (all, seed) => all + cost(way, piles(shape, n, 64, seed)),
        0,
      );
    return sum(256) / sum(128);
  };
  for (const id of ["bubble", "insertion"])
    assert.ok(twice(id, "backwards") > 3.8, id);
  for (const id of ["merge", "quick", "heap"]) {
    const t = twice(id, "random");
    assert.ok(t > 2 && t < 2.6, `${id} ${t}`);
  }
  assert.ok(twice("gravity", "random") < 2.4);
  assert.ok(twice("insertion", "nearly") < 2.4, "tidy data is easy");
});

test("the fewest swaps are really the fewest", () => {
  assert.equal(fewest([1, 2, 3]), 0);
  assert.equal(fewest([2, 1, 3]), 1);
  assert.equal(fewest([2, 3, 1]), 2);
  assert.equal(fewest([4, 3, 2, 1]), 2);
  // Equal piles that already stand right cost nothing.
  assert.equal(fewest([1, 1, 2, 2]), 0);
});
