import assert from "node:assert/strict";
import test from "node:test";
import {
  beside,
  createTurn,
  heavy,
  lefts,
  meant,
  settle,
  type Spot,
  swell,
  under,
} from "../app/components/shade/pull";

const STOPS = [0, 58, 126, 342, 444, 588];

test("it stays at the stop that is closest to your thumb", () => {
  assert.equal(settle(0, 0, STOPS), 0);
  assert.equal(settle(70, 0, STOPS), 1);
  assert.equal(settle(300, 0, STOPS), 3);
  assert.equal(settle(900, 0, STOPS), 5);
});

test("a flick goes further, in both directions", () => {
  assert.equal(settle(126, 1.2, STOPS), 3);
  assert.equal(settle(342, -2, STOPS), 2);
  // However hard you throw it, it doesn't go through all of them.
  assert.equal(settle(58, 99, STOPS), 3);
});

test("two steps that are equally high are out together", () => {
  assert.equal(settle(250, 0, [0, 58, 126, 262, 262, 262]), 5);
});

test("it follows you, and gets heavy at the top", () => {
  assert.equal(heavy(200, 500), 200);
  assert.ok(heavy(700, 500) > 500 && heavy(700, 500) < 560);
  assert.equal(heavy(-30, 500), 0);
});

test("wherever the button is, nothing gets lost around it", () => {
  assert.equal(lefts(8, 0.5), 4);
  assert.equal(lefts(8, 0), 0);
  assert.equal(lefts(8, 1), 8);
});

test("up is pulling, and aside is choosing", () => {
  const go = (steps: Array<[number, number]>) => {
    const turn = createTurn();
    return steps.some(([dx, dy]) => turn(dx, dy));
  };
  const many = (dx: number, dy: number, n = 20) =>
    Array.from({ length: n }, () => [dx, dy] as [number, number]);
  assert.equal(go(many(0, -12)), false);
  // The arc that a thumb makes.
  assert.equal(go(many(4, -12)), false);
  assert.equal(go(many(-3, 9)), false);
  assert.equal(go([...many(1, -12), ...many(7, 1, 6)]), true);
  assert.equal(go([...many(1, -12), ...many(-7, -2, 6)]), true);
  // A tremble is not a turn.
  assert.equal(go([...many(0, -12), [5, 0], [-5, 0], [4, 1], [-4, 0]]), false);
});

const row = (n: number, y: number): Spot[] =>
  Array.from({ length: n }, (_, i) => ({ x: 40 + i * 25, y, w: 25, h: 34 }));

test("your finger finds what it points at, and nothing far away", () => {
  const spots = [...row(14, 300), ...row(14, 334)];
  assert.equal(under(spots, 40, 300), 0);
  assert.equal(under(spots, 51, 300), 0);
  assert.equal(under(spots, 54, 300), 1);
  assert.equal(under(spots, 40, 334), 14);
  // Just beside it still counts.
  assert.equal(under(spots, 20, 300), 0);
  assert.equal(under(spots, 40, 250), -1);
  assert.equal(under([], 0, 0), -1);
  // Pins on a map lie on top of each other. The closer one is meant.
  const pins = [
    { x: 100, y: 100, w: 20, h: 20 },
    { x: 108, y: 100, w: 20, h: 20 },
  ];
  assert.equal(under(pins, 101, 100), 0);
  assert.equal(under(pins, 107, 100), 1);
});

test("held, and then: sideways you carry the button, up you pull", () => {
  assert.equal(meant(3, 4), "");
  assert.equal(meant(4, 30), "pull");
  assert.equal(meant(-20, 24), "pull");
  assert.equal(meant(-30, 5), "carry");
  assert.equal(meant(30, -8), "carry");
  // Down is no way to open it.
  assert.equal(meant(2, -30), "carry");
});

test("what is under your finger is the largest", () => {
  assert.equal(swell(0), 1.5);
  assert.ok(swell(25) > swell(50));
  assert.ok(swell(120) < 1.01);
});

test("arrow keys go to the neighbour", () => {
  const spots = [...row(5, 300), ...row(5, 334)];
  assert.equal(beside(spots, 0, 1, 0), 1);
  assert.equal(beside(spots, 0, 0, 1), 5);
  assert.equal(beside(spots, 7, 0, -1), 2);
  assert.equal(beside(spots, 4, 1, 0), 4);
  assert.equal(beside(spots, -1, 1, 0), 0);
  assert.equal(beside([], 0, 1, 0), -1);
});
