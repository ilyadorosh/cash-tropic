import assert from "node:assert/strict";
import test from "node:test";
import { gatesOf, HOME, IN, OUT } from "../app/earth/gates";
import { apart, lay, type Spot } from "../app/earth/labels";
import { LANDS, STATIONS, TRIPS } from "../app/earth/lands";
import { waysTo } from "../app/earth/plan";
import { Earth } from "../app/engine/matter";

const far = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);

test("the S-Bahn stops in every land, and nowhere twice", () => {
  const lands = STATIONS.map((t) => t.land);
  assert.equal(new Set(lands).size, lands.length);
  assert.deepEqual(new Set(lands), new Set(TRIPS.map((t) => t.land)));
});

test("you can walk under every yellow arrow in the town, and out again", () => {
  const e = new Earth();
  LANDS.town.shape(e);
  const { arrive } = LANDS.town;
  const gates = gatesOf(LANDS.town);
  assert.deepEqual(gates.map((g) => g.id).sort(), [
    "heart",
    "home",
    "soup",
    "train",
  ]);
  const high = (x: number, z: number) => e.top(x, z, 60);
  const ways = waysTo(
    e,
    Math.floor(arrive.x),
    high(arrive.x, arrive.z),
    Math.floor(arrive.z),
    170,
  );
  for (const g of gates) {
    for (const at of [g, g.out]) {
      const y = high(at.x, at.z);
      assert.ok(!e.solid(at.x, y, at.z), `${g.id}: room for the feet`);
      assert.ok(e.solid(at.x, y - 1, at.z), `${g.id}: ground below them`);
    }
    // So close that nobody has to look for it.
    const way = ways.far(Math.floor(g.x), Math.floor(g.z));
    assert.ok(way >= 0 && way < 200, `${g.id} is ${way} steps away`);
    // Whoever comes out isn't pulled back in, nor into another one.
    assert.ok(far(g, g.out) < OUT + 2.5 && far(g, g.out) > IN, g.id);
    for (const o of gates)
      if (o !== g) assert.ok(far(g.out, o) > OUT, `${g.id} and ${o.id}`);
  }
  // The door stands in a wall, and right in front of it there is room.
  const y = high(HOME.x, HOME.z - 1);
  assert.ok(e.solid(HOME.x, y + 1, HOME.z + 0.5));
  assert.ok(!e.solid(HOME.x, y + 1, HOME.z - 0.5));
});

test("no name on the map lies on another one", () => {
  const box = ({ x, y, wide = 0 }: Spot, side: string) => {
    const left = { right: x + 6, left: x - 6 - wide }[side] ?? x - wide / 2;
    const top = { below: y + 5, above: y - 17 }[side] ?? y - 6;
    return [left, top, left + wide, top + 12];
  };
  let s = 7;
  const roll = (to: number) => (s = (s * 16807) % 2147483647) % to;
  for (let n = 0; n < 60; n++) {
    const spots: Spot[] = Array.from({ length: 14 }, () => ({
      x: roll(360),
      y: roll(290),
      wide: roll(4) ? 24 + roll(50) : 0,
    }));
    const sides = lay(spots, 360, 290);
    const boxes = spots.flatMap((q, i) =>
      sides[i] ? [box(q, sides[i]!)] : [],
    );
    boxes.forEach((a, i) => {
      assert.ok(a[0] >= 0 && a[1] >= 0 && a[2] <= 360 && a[3] <= 290);
      for (const b of boxes.slice(i + 1))
        assert.ok(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1]);
    });
  }
});

test("signs that would hide each other step aside, but not far", () => {
  const spots = [
    [100, 100],
    [103, 98],
    [100, 104],
    [200, 50],
    [96, 101],
  ] as const;
  const places = [
    [118, 110],
    [200, 52],
  ] as const;
  const out = apart([...spots], 23, [...places], 4);
  assert.deepEqual(out[0], [100, 100], "the first one stays");
  assert.deepEqual(out[3], [200, 50], "and whoever has room");
  // What isn't firm keeps off the places, so you can still tap on those.
  for (const [a, b] of places)
    assert.ok(Math.hypot(out[4][0] - a, out[4][1] - b) > 17);
  out.forEach(([x, y], i) => {
    assert.ok(Math.hypot(x - spots[i][0], y - spots[i][1]) < 60);
    for (const [a, b] of out.slice(i + 1))
      assert.ok(Math.hypot(a - x, b - y) >= 22.9);
  });
});
