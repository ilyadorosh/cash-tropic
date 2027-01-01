import assert from "node:assert/strict";
import test from "node:test";
import { ALL_LEVELS, LANDS, TRIPS } from "../app/earth/lands";
import { shape as valley } from "../app/earth/land";
import { createLife } from "../app/earth/life";
import { type Hands, run, start } from "../app/engine/machines";
import { at, Earth, HOT, NX, RAIL, RUBBLE } from "../app/engine/matter";
import { waysTo } from "../app/earth/plan";
import {
  decks,
  type Halt,
  length,
  put,
  ride,
  under,
  wagons,
} from "../app/engine/rails";
import { createRoute } from "../app/engine/trail";
import {
  belt,
  CARS,
  channel,
  CHIMNEYS,
  FURNACE,
  G,
  GAP,
  HALTS,
  LOCAL,
  LOOP,
  MILLS,
  off,
  PENCILS,
  round,
  shape,
  TOYS,
  TRACK,
} from "../app/earth/works";

const first = new Earth();
shape(first);
const copy = () => {
  const e = new Earth();
  e.cells.set(first.cells);
  return e;
};
const close = (e: Earth) =>
  GAP.forEach(([x, z]) => e.paint(at(x, G - 1, z), RAIL));
const DT = 1 / 60;

test("the works stand, also when somebody leans on them", () => {
  const e = copy();
  let hit = 0;
  for (const [x, z] of [
    ...CHIMNEYS,
    ...MILLS.map((m) => [m.x, m.z]),
    [FURNACE.x + 6, FURNACE.z],
    [PENCILS.x + 4, PENCILS.z],
    [TOYS.x - 8, TOYS.z - 6],
    [CARS.x, CARS.z + 40],
    [330, LOCAL.z],
  ]) {
    // One brick out of it, a little above the ground.
    for (let y = G + 9; y > G + 2; y--)
      if (e.solid(x, y, z)) {
        e.take(x, y, z);
        hit++;
        break;
      }
  }
  assert.ok(hit > 6, `${hit} buildings touched`);
  for (let i = 0; i < 400; i++) e.step();
  assert.deepEqual(e.falls, []);
  assert.equal(e.cells.indexOf(RUBBLE), -1);
});

test("without the four rails the train waits, with them it goes round", () => {
  const e = copy();
  const missing = GAP.filter(([x, z]) => e.get(x, G - 1, z) !== RAIL);
  assert.equal(missing.length, 4);
  const [x, z] = GAP[0];
  const t = put(e, "freight", [x + 1, G - 1, z], [-1, 0]);
  for (let i = 0; i < 600; i++) ride(t, e, HALTS, DT);
  assert.ok(t.stuck, "it stands at the gap");
  assert.ok(Math.abs(decks(t)[0].z - z - 0.5) < 0.6);

  close(e);
  const seen: string[] = [];
  const goods: string[] = [];
  let time = 0;
  let back = 0;
  for (; time < 260 && !back; time += DT) {
    const halt: Halt | null = ride(t, e, HALTS, DT);
    if (!halt) continue;
    seen.push(halt.name);
    goods.push(t.goods[0]);
    if (seen.filter((s) => s === "Station").length === 2) back = time;
    // It never carries what the last factory didn't make.
    assert.ok(t.goods.every((g) => g === t.goods[0]));
  }
  assert.ok(back, `it came around, last at ${t.last}`);
  assert.ok(back < 240, `one round takes ${back.toFixed(0)} s`);
  for (const h of HALTS) assert.ok(seen.includes(h.name), h.name);
  assert.ok(t.made > 0, `ore became cars: ${goods.join(" ")}`);
});

test("two trains on one line never touch, and stop for you", () => {
  const e = copy();
  close(e);
  const a = put(e, "freight", [GAP[0][0] + 1, G - 1, TRACK.z1], [-1, 0]);
  const b = put(e, "freight", [430, G - 1, TRACK.z0], [1, 0]);
  const clear =
    (other: typeof a) =>
    (x: number, _y: number, z: number): boolean =>
      decks(other).some((d) => Math.hypot(d.x - x, d.z - z) < d.hz + 2);
  let least = Infinity;
  for (let i = 0; i < 60 * 150; i++) {
    ride(a, e, HALTS, DT, clear(b));
    ride(b, e, HALTS, DT, clear(a));
    if (i % 20) continue;
    for (const p of decks(a))
      for (const q of decks(b))
        least = Math.min(least, Math.hypot(p.x - q.x, p.z - q.z));
  }
  assert.ok(least > 6, `they came as close as ${least.toFixed(1)}`);
  // You stand on the rails, twenty cells ahead.
  const c = put(e, "freight", [430, G - 1, TRACK.z0], [1, 0]);
  const you = { x: 460, z: TRACK.z0 };
  for (let i = 0; i < 1200; i++)
    ride(c, e, [], DT, (x, _, z) => Math.hypot(x - you.x, z - you.z) < 1.2);
  const nose = decks(c)[0];
  assert.ok(c.stuck && nose.x < you.x - 3, `it stands at ${nose.x}`);
});

test("the S-Bahn leaves the country, and comes back", () => {
  const e = copy();
  const t = put(e, "local", [LOCAL.x0 + 31, G - 1, LOCAL.z], [1, 0]);
  let east = 0;
  let west = NX;
  let turned = 0;
  for (let i = 0; i < 60 * 150; i++) {
    const was = t.path[0];
    ride(t, e, [], DT);
    if (t.path[0] !== was && t.wait > 8) turned++;
    const [d] = decks(t);
    east = Math.max(east, d.x);
    if (east > NX) west = Math.min(west, d.x);
  }
  assert.ok(east > NX, `it got as far as ${east | 0}`);
  assert.ok(west < 360, `and back to ${west | 0}`);
  assert.ok(length(t) > 20 && wagons(t).length > 1);
});

test("you can stand on a wagon, and it takes you along", () => {
  const e = copy();
  close(e);
  const t = put(e, "freight", [380, G - 1, TRACK.z1], [-1, 0]);
  const d = decks(t)[2];
  const on = under([d], { x: d.x, y: d.y + d.top, z: d.z });
  assert.ok(on && Math.abs(on.x) < 0.01 && Math.abs(on.z) < 0.01);
  assert.equal(under([d], { x: d.x, y: d.y + d.top, z: d.z + 4 }), null);
  // Whoever falls onto it lands on it, and not in the gravel below.
  const me = start("foot", d.x, d.z, e);
  me.y = d.y + d.top + 2;
  const hands: Hands = { gas: 0, steer: 0, lift: 0, dig: false, dump: false };
  for (let i = 0; i < 120; i++) run(me, e, { ...hands, deck: d.y + d.top }, DT);
  assert.ok(Math.abs(me.y - d.y - d.top) < 0.05, `${me.y} on ${d.y + d.top}`);
});

test("the iron has a way to run, and the belt a way to go", () => {
  const iron = channel();
  assert.ok(iron.length > 30);
  assert.equal(
    new Set(iron.map(([x, z]) => at(x, G - 1, z))).size,
    iron.length,
  );
  for (const [x, z] of iron) {
    assert.ok(first.solid(x, G - 1, z), "it lies in the ground");
  }
  // Only the first few lie below the furnace itself.
  const under = iron.findIndex(([x, z]) => !first.solid(x, G, z));
  assert.ok(under >= 0 && under < 5);
  assert.ok(iron.slice(under).every(([x, z]) => !first.solid(x, G, z)));
  for (const [x, z] of belt())
    assert.ok(
      x > CARS.x && x < CARS.x + CARS.w && z > CARS.z && z < CARS.z + CARS.d,
    );
});

test("nothing lies on the rails", () => {
  for (const [x, z] of round(TRACK))
    for (const y of [G, G + 1, G + 2])
      assert.ok(!first.solid(Math.round(x), y, Math.round(z)), `${x},${z}`);
});

test("nothing stands in the way on the Autobahn", () => {
  for (const out of [-4.8, -2.8, 2.8, 4.8])
    for (const [x, z] of round(LOOP, out)) {
      assert.ok(Math.abs(Math.abs(off(LOOP, x, z)) - Math.abs(out)) < 0.1);
      for (const y of [G, G + 1, G + 2])
        assert.ok(!first.solid(x, y, z), `${x | 0},${y},${z | 0}`);
      assert.ok(first.solid(x, G - 1, z));
    }
  // A whole lap, with a thumb that only points at the next corner.
  const lap = SHIFT("lap").points!;
  const car = start("car", ...lap[0], first);
  car.yaw = Math.PI / 2;
  let t = 0;
  for (const [x, z] of round(LOOP, 4.5).filter((_, i) => i % 40 === 0))
    while (Math.hypot(car.x - x, car.z - z) > 12 && t < 90) {
      const to = Math.atan2(x - car.x, z - car.z);
      run(
        car,
        first,
        { gas: 1, steer: 0, lift: 0, dig: false, dump: false, to },
        DT,
      );
      t += DT;
    }
  assert.ok(t > 20 && t < 60, `a lap takes ${t.toFixed(0)} s`);
});
const SHIFT = (id: string) => ALL_LEVELS.find((l) => l.id === id)!;

test("every trip has a start, and every level can be reached on foot", () => {
  const ids = ALL_LEVELS.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(TRIPS.map((t) => t.id)).size, TRIPS.length);
  const town = new Earth();
  valley(town);
  const room = new Earth();
  LANDS.room.shape(room);
  const all: Partial<Record<string, Earth>> = { town, room };
  for (const trip of TRIPS.filter((t) => t.id !== "town")) {
    const land = LANDS[trip.land];
    const e = all[trip.land] ?? first;
    for (const l of trip.levels) {
      assert.ok(l.near || l.when || l.points, `${l.id} can be finished`);
      assert.ok(l.de && l.how && l.after);
      const stop = land.stops.find((s) => s.id === l.start)!;
      assert.ok(stop, `${l.id} starts at ${l.start}`);
      // On the Autobahn you drive.
      if (l.ride) continue;
      for (const [x, z] of l.points ?? [l.at]) {
        const y = e.top(x, z, l.under);
        const ways = waysTo(e, Math.floor(x), y, Math.floor(z), 190);
        const far = ways.far(stop.x, stop.z);
        assert.ok(far >= 0 && far < 330, `${l.id}: ${far} from ${stop.name}`);
      }
    }
  }
});

test("everybody and everything has room where it starts", () => {
  const land = LANDS.works;
  for (const [kind, x, z] of land.fleet) {
    const y = first.top(x, z, G + 5);
    assert.equal(y, G, `${kind} at ${x},${z} stands on the ground`);
    assert.ok(!first.solid(x, y + 1, z));
  }
  for (const s of [land.begin, land.station, land.arrive, ...land.stops]) {
    const y = first.top(s.x, s.z, G + 5);
    assert.ok(y <= G + 2, `${s.x},${s.z}: ${y}`);
    assert.ok(!first.solid(s.x, y + 1, s.z), `room at ${s.x},${s.z}`);
  }
  for (const s of land.signs) {
    assert.ok(s.de.length < 90, s.title);
    assert.ok(first.solid(s.x, s.y - 1, s.z), `${s.title}: ground`);
    assert.ok(!first.solid(s.x, s.y + 1, s.z), `${s.title}: air`);
  }
  for (const w of land.ways)
    for (const [x, y, z] of [w.from, w.to]) {
      const t = first.top(x, z, y + 1);
      assert.ok(Math.abs(t - y) <= 1, `${w.label}: ${t} instead of ${y}`);
      assert.ok(!first.solid(x, t + 1, z), `${w.label}: room for a head`);
    }
});

test("the lights lead a car from the station to every factory", () => {
  const route = createRoute(first);
  const { station } = LANDS.works;
  for (const id of ["iron", "belt", "pencil", "lap"]) {
    const l = SHIFT(id);
    const [x, z] = l.at;
    route.aim(x, first.top(x, z, l.under), z);
    const car = start("car", 318, 384, first);
    assert.ok(Math.abs(car.x - station.x) < 30);
    let to: number | null = null;
    let t = 0;
    const far = () => Math.hypot(x - car.x, z - car.z);
    for (; t < 60 * 70 && far() > 12; t++) {
      route.work(50, car.x, car.z);
      if (t % 15 === 0) to = route.way(car.x, car.y, car.z) ?? to;
      const gas = to === null ? 0 : 1;
      run(
        car,
        first,
        {
          gas,
          steer: 0,
          lift: 0,
          dig: false,
          dump: false,
          to: to ?? undefined,
        },
        DT,
      );
    }
    assert.ok(far() <= 12, `${id}: ended at ${car.x | 0},${car.z | 0}`);
  }
});

test("rail by rail the works wake up, and the furnace can be tapped", () => {
  const e = copy();
  const news: string[] = [];
  const said: string[] = [];
  const life = createLife(
    LANDS.works,
    e,
    {
      happened: (w) => news.push(w),
      say: (s) => said.push(s),
      leave() {},
      lamp() {},
      guest: () => false,
      cook() {},
    },
    new Set(),
  );
  const you = start("foot", FURNACE.x, FURNACE.z + 14, e);
  let time = 0;
  const wait = (s: number) => {
    for (let i = 0; i < s * 60; i++) life.tick(DT, (time += DT), you, false);
  };
  wait(1);
  assert.equal(life.lit(false), 0);
  assert.deepEqual(life.smoke([200, 60, 200], time), []);
  const tap = () => life.near(you).find((n) => n.label === "Tap the furnace")!;
  tap().go();
  assert.equal(said.length, 1, "no ore, no iron");
  GAP.forEach((_, i) => {
    assert.ok(!life.did("rails", i));
    assert.ok(life.act("rails", i));
    assert.ok(life.did("rails", i));
  });
  wait(5);
  assert.deepEqual(news, ["rails"]);
  assert.ok(life.lit(false) > 0.9);
  assert.ok(life.smoke([200, 60, 200], time).length);
  tap().go();
  wait(3);
  assert.deepEqual(news, ["rails", "tap"]);
  const hot = () =>
    channel().filter(([x, z]) => e.get(x, G - 1, z) === HOT).length;
  assert.ok(hot() > 30, "it runs");
  assert.ok(!tap(), "and the hole is open");
  wait(75);
  assert.equal(hot(), 0, "and it is cold again");
  assert.ok(tap());
});

test("the lanterns light the old town, one after the other", () => {
  const e = new Earth();
  valley(e);
  const lamps: number[][] = [];
  const life = createLife(
    LANDS.town,
    e,
    {
      happened() {},
      say() {},
      leave() {},
      lamp: (...l) => lamps.push(l),
      guest: () => false,
      cook() {},
    },
    new Set(),
  );
  const before = life.lit(true);
  assert.equal(life.lit(false), 1);
  for (let i = 0; i < 5; i++) {
    const was = life.lit(true);
    assert.ok(life.act("lanterns", i));
    assert.ok(life.lit(true) > was);
  }
  assert.ok(before < 0.4 && life.lit(true) === 1);
  assert.equal(lamps.length, 2 + 5, "the fire under the pot, and the lanterns");
});

test("the dozer drives through the old town, whatever stands there", () => {
  const e = new Earth();
  valley(e);
  const all = e.matter();
  const m = start("dozer", 0, 0, e);
  const go = { gas: 1, steer: 0, lift: 0, dig: false, dump: false };
  let ways = 0;
  let stuck = 0;
  for (const s of LANDS.town.stops)
    for (let k = 0; k < 4; k++) {
      const { x, z } = s;
      const yaw = (k * Math.PI) / 2;
      Object.assign(m, { x, z, y: e.top(x, z), yaw, speed: 0, fall: 0 });
      for (let i = 0; i < 240; i++) {
        run(m, e, go, 1 / 60);
        e.step();
      }
      ways++;
      if (Math.hypot(m.x - x, m.z - z) < 20) stuck++;
    }
  assert.ok(stuck <= ways / 10, `stuck ${stuck} of ${ways} times`);
  assert.ok(e.razed > 10_000, `${e.razed} cells of houses came down`);
  assert.equal(e.matter(), all, "nothing is lost");
});
