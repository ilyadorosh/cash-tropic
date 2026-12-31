import assert from "node:assert/strict";
import test from "node:test";
import {
  DAYS,
  type Mishap,
  paid,
  PLACE,
  shift,
  THERE,
  WHY,
} from "../app/earth/jobs";
import { shape } from "../app/earth/land";
import {
  type Hands,
  type Machine,
  run,
  soaked,
  start,
  wrap,
} from "../app/engine/machines";
import { Earth } from "../app/engine/matter";
import * as purse from "../app/earth/purse";
import { STOPS } from "../app/earth/signs";
import { createRoute } from "../app/engine/trail";

const e = new Earth();
shape(e);
const NONE: Hands = { gas: 0, steer: 0, lift: 0, dig: false, dump: false };
const route = createRoute(e);
const calm = (m: Machine, to: number) =>
  Math.abs(wrap(to - m.yaw)) > 0.45 && m.speed > 20 ? 0.35 : 1;
let aimed = "";
/** Somebody who follows the way on the ground, and brakes before a corner. */
function go(m: Machine, [x, z]: readonly [number, number]) {
  if (aimed !== `${x} ${z}`) {
    route.aim(x, e.top(x, z), z);
    for (let i = 0; i < 300; i++) route.work(20, m.x, m.z);
    aimed = `${x} ${z}`;
  }
  let t = 0;
  let bumps = 0;
  let old = [-9, -9];
  const near = m.kind === "foot" ? 3 : THERE;
  for (; Math.hypot(x - m.x, z - m.z) > near && t < 90; t += 1 / 60) {
    route.work(1, m.x, m.z);
    const [now, was] = [[m.x, m.z], old];
    old = now;
    const to = route.way(m.x, m.y, m.z) ?? m.yaw;
    run(
      m,
      e,
      m.kind === "foot"
        ? {
            ...NONE,
            go: [Math.sin(to), Math.cos(to)],
            hop: true,
            // Whoever doesn't get on tries to jump.
            jump: m.speed > 4 && Math.hypot(m.x - was[0], m.z - was[1]) < 0.02,
          }
        : { ...NONE, gas: calm(m, to), to },
      1 / 60,
    );
    if ((m.hit ?? 0) > 13) bumps++;
    m.hit = 0;
  }
  return { t, bumps };
}
const begin = (l: (typeof DAYS)[number]) => {
  const stop = STOPS.find((s) => s.id === l.start)!;
  assert.ok(stop, l.start);
  const m = start(l.ride!, stop.x + 0.5, stop.z + 0.5, e);
  m.yaw = stop.yaw;
  m.wild = l.ride === "car";
  return m;
};

test("every job of the first days can be done, with time to look around", () => {
  assert.equal(new Set(DAYS.map((l) => l.id)).size, DAYS.length);
  for (const l of DAYS) {
    const m = begin(l);
    const legs = l.points!.map((p) => go(m, p));
    const t = legs.reduce((n, g) => n + g.t, 0);
    assert.ok(
      t < l.job!.limit * 0.72,
      `${l.id}: ${t.toFixed(1)} s of ${l.job!.limit}`,
    );
    assert.ok(
      t > l.job!.limit * 0.25,
      `${l.id} is a job, not a gift: ${t.toFixed(1)}`,
    );
    assert.ok(l.job!.says[0].length < 60 && l.job!.thanks[0].length < 60);
    assert.deepEqual(l.at, l.points!.at(-1));
  }
});

test("there is always another shift, tighter, better paid, and never impossible", () => {
  const ends = Object.keys(PLACE).length - 1;
  for (let to = 0; to < ends; to++) {
    let k = 0;
    const roll = () => (k++ % 2 ? 0 : (to + 0.5) / ends);
    const [first, late] = [shift(0, roll), shift(60, roll)];
    assert.ok(late.job!.limit < first.job!.limit);
    assert.ok(late.job!.pay > first.job!.pay);
    const m = begin(late);
    // With everything from the garage, as somebody after sixty shifts has it.
    m.tune = purse.tuned(
      { ...purse.EMPTY, parts: { engine: 2, tyres: 1 } },
      "car",
    );
    const t = late.points!.reduce((n, p) => n + go(m, p).t, 0);
    assert.ok(
      t < late.job!.limit,
      `${late.title}: ${t.toFixed(1)} s of ${late.job!.limit}`,
    );
  }
});

test("in a hurry the car can hit a wall, and end up in the river", () => {
  // Straight at the first wall that is there.
  const m = start("car", 474, 176, e);
  m.yaw = Math.PI / 2;
  m.wild = true;
  let worst = 0;
  for (let i = 0; i < 240; i++) {
    run(m, e, { ...NONE, gas: 1 }, 1 / 60);
    worst = Math.max(worst, m.hit ?? 0);
  }
  assert.ok(worst > 13, `it hit something with ${worst.toFixed(0)}`);
  // From all along the street straight down to the Pegnitz.
  const swim = (wild: boolean) => {
    let n = 0;
    for (let x = 434; x < 500; x += 6) {
      const c = start("car", x, 186, e);
      c.yaw = 0;
      c.wild = wild;
      let splash = false;
      for (let i = 0; i < 240 && !splash; i++) {
        run(c, e, { ...NONE, gas: 1 }, 1 / 60);
        splash = soaked(e, c);
      }
      n += Number(splash);
    }
    return n;
  };
  assert.ok(swim(true) > 1, "at work the river is open");
  assert.equal(swim(false), 0, "and otherwise the bank holds you");
});

test("money buys what it should, and a broken purse is still a purse", () => {
  let p = purse.clean({ money: 40, jobs: "3", parts: { engine: 99, nose: 4 } });
  assert.deepEqual(p, {
    money: 40,
    jobs: 3,
    row: 0,
    best: 0,
    parts: { engine: 3 },
  });
  assert.equal(purse.buy(p, "engine"), null, "there is nothing better");
  assert.equal(purse.buy(p, "dozer"), null, "too expensive");
  p = purse.buy(p, "tyres")!;
  assert.equal(p.money, 15);
  p = purse.buy(p, "shoes")!;
  assert.equal(p.money, 0);
  assert.equal(purse.tuned(p, "car").pace, 1.4);
  assert.equal(purse.tuned(p, "foot").pace, 1.2);
  assert.equal(purse.tuned(p, "drone").pace, 1);
  for (const bad of [null, 7, "x", { money: -5, parts: 3 }, { money: NaN }])
    assert.equal(purse.clean(bad).money, 0);
});

test("being early and careful pays, and every mishap has words", () => {
  const { job } = DAYS.find((l) => l.id === "guest")!;
  const good = paid(job!, job!.limit / 2, 0);
  const bumpy = paid(job!, job!.limit / 2, 2);
  assert.equal(good.pay, job!.pay);
  assert.ok(good.tip > bumpy.tip && bumpy.tip > paid(job!, 0, 2).tip);
  assert.equal(paid(DAYS.find((l) => !l.job!.pay)!.job!, 20, 0).tip, 0);
  (["late", "gone", "wet"] as Mishap[]).forEach((w) => assert.ok(WHY[w].title));
});

test("somebody on foot gets up a ledge, and out of the river, but not up a house", () => {
  const up = (x: number, z: number, y: number, yaw: number, jump: boolean) => {
    const m = start("foot", x, z, e);
    m.y = y;
    let high = 0;
    for (let i = 0; i < 240; i++) {
      const go: [number, number] = [Math.sin(yaw), Math.cos(yaw)];
      run(m, e, { ...NONE, go, jump: jump && i % 30 === 0 }, 1 / 60);
      high = Math.max(high, m.y);
    }
    return high;
  };
  // Next to the bridge over the Pegnitz, four cells below the street.
  assert.ok(up(473.6, 224.5, 39, Math.PI / 2, false) < 41);
  assert.ok(up(473.6, 224.5, 39, Math.PI / 2, true) >= 43);
  // A house at the Hauptmarkt is far too high.
  assert.ok(up(440.5, 175.5, 51, Math.PI, true) < 57);
});
