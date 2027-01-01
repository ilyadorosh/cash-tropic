import assert from "node:assert/strict";
import test from "node:test";
import { LANDS } from "../app/earth/lands";
import { createLife } from "../app/earth/life";
import {
  BAG,
  bagged,
  baubles,
  BATS,
  CHIP,
  DESK,
  DINO,
  F,
  GEM,
  GOLF,
  LINE,
  MOTORS,
  OUTS,
  PINS,
  pinZ,
  PLAN,
  ROOM,
  ROOM_LEVELS,
  ROVER,
  signals,
  SLEEVE,
  WIRES,
} from "../app/earth/room";
import { ball, rollOn } from "../app/engine/balls";
import {
  boxes,
  type Hands,
  type Machine,
  motors,
  run,
  start,
} from "../app/engine/machines";
import {
  BLACK,
  BLUE,
  COPPER,
  Earth,
  inside,
  NX,
  NZ,
  OCHRE,
  RAIL,
  RED,
} from "../app/engine/matter";
import {
  carry,
  decks,
  onward,
  put,
  ride,
  type Stand,
  under,
} from "../app/engine/rails";

const DT = 1 / 60;
const land = LANDS.room;
const first = new Earth();
land.shape(first);
const copy = () => {
  const e = new Earth();
  e.cells.set(first.cells);
  return e;
};
const hands = (more: Partial<Hands> = {}): Hands => ({
  ...{ gas: 0, steer: 0, lift: 0, dig: false, dump: false },
  ...more,
});
const go = (m: Machine, e: Earth, h: Partial<Hands>, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) run(m, e, hands(h), DT);
};

test("everybody and everything has room where it starts", () => {
  const e = first;
  for (const [kind, x, z] of land.fleet) {
    const m = start(kind, x, z, e);
    assert.equal(m.y, F, `${kind} stands on the floor`);
    assert.ok(!e.solid(x, m.y + 1, z), kind);
  }
  for (const s of [land.begin, land.station, land.arrive, ...land.stops]) {
    const y = e.top(s.x, s.z);
    assert.ok(y < DESK.y + 2 && !e.solid(s.x, y + 1, s.z), `${s.x},${s.z}`);
  }
  for (const s of land.signs) {
    assert.ok(s.de.length < 90, s.title);
    assert.ok(e.solid(s.x, s.y - 1, s.z), `${s.title}: ground`);
    assert.ok(!e.solid(s.x, s.y + 0.5, s.z), `${s.title}: air`);
  }
  for (const w of land.ways)
    for (const [x, y, z] of [w.from, w.to]) {
      assert.ok(e.solid(x, e.top(x, z, y + 1) - 1, z), w.label);
      assert.ok(Math.abs(e.top(x, z, y + 1) - y) < 2.5, `${w.label}: ${y}`);
    }
  assert.equal(new Set(land.stops.map((s) => s.name)).size, land.stops.length);
});

test("the plan on the floor has every wire, and no short circuit", () => {
  const e = first;
  /** Everything of one colour that hangs together, from here on. */
  const net = (x: number, z: number, m: number) => {
    const seen = new Set<string>();
    const todo = [[x, F - 1, z]];
    while (todo.length) {
      const [a, b, c] = todo.pop()!;
      const key = `${a},${b},${c}`;
      const out =
        a < PLAN.x0 || a > PLAN.x1 || c < PLAN.z0 || c > PLAN.z1 || b < F - 1;
      if (out || seen.has(key) || e.get(a, b, c) !== m) continue;
      // The chip, the batteries and the little computer are black as well.
      if (m === BLACK && b >= F) continue;
      seen.add(key);
      for (let i = -1; i < 2; i++)
        for (let j = -1; j < 2; j++)
          for (let k = -1; k < 2; k++) todo.push([a + i, b + j, c + k]);
    }
    return seen;
  };
  const left = CHIP.x0 - 4;
  const right = CHIP.x1 + 4;
  const at = (n: Set<string>, x: number, z: number) =>
    n.has(`${x},${F - 1},${z}`);
  const ends = (n: Set<string>) => [
    ...PINS.left.filter((_, i) => at(n, left, pinZ(i))),
    ...PINS.right.filter((_, i) => at(n, right, pinZ(i))),
  ];
  const plus = net(left, pinZ(3), RED);
  assert.deepEqual(ends(plus), ["VDD1", "VDD2"]);
  assert.deepEqual(ends(net(right, pinZ(1), BLACK)), [
    "GND",
    "GND",
    "GND",
    "GND",
  ]);
  assert.deepEqual(ends(net(left, pinZ(0), OCHRE)), ["VCC1", "VCC2"]);
  for (const [i, w] of WIRES.entries()) {
    const n = net(left, pinZ(w.pin), BLUE);
    assert.deepEqual(ends(n), [["INA1", "INB1", "INA2", "INB2"][i]]);
    assert.ok(at(n, w.from, 62), "comes from the little computer");
  }
  for (const [i, o] of OUTS.entries()) {
    const n = net(right, pinZ(o.pin), COPPER);
    assert.deepEqual(ends(n), [["OUTA1", "OUTB1", "OUTA2", "OUTB2"][i]]);
    assert.ok(at(n, MOTORS[0].x - 12, pinZ(o.pin)), "ends at the motor");
    const [m, other] = i < 2 ? MOTORS : [...MOTORS].reverse();
    const far = (q: { z: number }) => Math.abs(q.z - pinZ(o.pin));
    assert.ok(far(m) < far(other), "and at the right one");
  }
});

test("two motors and no steering wheel", () => {
  assert.deepEqual(motors(1, 0), [1, 1]);
  assert.deepEqual(motors(0, 1), [1, -1]);
  assert.deepEqual(motors(1, 1), [1, 0]);
  // Only one of the two wires of each motor is on.
  assert.deepEqual(
    signals([1, -0.5]).map((v) => v + 0),
    [1, 0, 0, 0.5],
  );
  const e = copy();
  const rover = start("rover", 150, 270, e);
  rover.yaw = 0;
  go(rover, e, { gas: 1 }, 1);
  assert.ok(rover.z > 300 && Math.abs(rover.x - 150) < 0.1);
  go(rover, e, {}, 1);
  assert.equal(rover.speed, 0);
  // Left forwards, right backwards: it turns to the right on the spot.
  const { x, z, yaw } = rover;
  go(rover, e, { steer: 1 }, 1);
  assert.ok(rover.yaw < yaw - 2, `${rover.yaw - yaw}`);
  assert.ok(Math.hypot(rover.x - x, rover.z - z) < 0.5);
  assert.ok(boxes(rover).length < 34);
  assert.ok(boxes(rover).every((b) => b.length === 12 && b.every(isFinite)));
});

test("the rover climbs onto the carpet, stops at a wall and jumps", () => {
  const e = copy();
  const rover = start("rover", ROVER.x, ROVER.z, e);
  rover.yaw = 0;
  go(rover, e, { gas: 1 }, 1.2);
  assert.ok(rover.z > 172, `${rover.z}`);
  assert.ok(Math.abs(rover.y - (F + 2)) < 0.3, `${rover.y}`);

  const wall = start("rover", 200, 30, e);
  wall.yaw = Math.PI;
  go(wall, e, { gas: 1 }, 2);
  assert.ok(wall.z > ROOM.z0 + 9 && wall.z < ROOM.z0 + 14, `${wall.z}`);
  go(wall, e, { gas: -1 }, 1);
  assert.ok(wall.z > 40, "and backwards out again");

  const bold = start("rover", BATS.x, 62, e);
  bold.yaw = 0;
  let air = 0;
  let high = 0;
  for (let i = 0; i < 180; i++) {
    run(bold, e, hands({ gas: 1 }), DT);
    if (bold.y > e.top(bold.x, bold.z, bold.y + 1) + 1.6) air += DT;
    high = Math.max(high, bold.y - F);
  }
  assert.ok(air > 0.3, `${air} seconds in the air`);
  assert.ok(high > BATS.up - 1, `${high}`);
  assert.ok(Math.abs(bold.y - e.top(bold.x, bold.z, bold.y + 3)) < 0.5);
});

test("a golf ball can be pushed into the bag, and stays in the room", () => {
  const e = copy();
  const news: string[] = [];
  const said: string[] = [];
  const life = createLife(
    land,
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
  // Behind the last one, looking at the open side of the bag.
  const last = GOLF[GOLF.length - 1];
  const rover = start("rover", last.x - 20, last.z + 0.5, e);
  let time = 0;
  for (let i = 0; i < 60 * 14 && !news.includes("putt"); i++) {
    // As a player would: get behind the ball, then towards the bag.
    const to = Math.atan2(BAG.x + 14 - rover.x, BAG.z - rover.z);
    const off = Math.atan2(Math.sin(to - rover.yaw), Math.cos(to - rover.yaw));
    run(
      rover,
      e,
      hands({
        gas: Math.abs(off) < 0.5 ? 0.8 : 0,
        steer: Math.max(-1, Math.min(1, -off * 2.4)),
      }),
      DT,
    );
    life.tick(DT, (time += DT), rover, false);
  }
  assert.ok(news.includes("putt"), "one of them is in the bag");
  assert.match(said[0], /1 of 5/);

  // However wildly they are pushed: all of them stop, and the only way out is
  // the hole of the mouse.
  const all = GOLF.map((b) => ball(b.x, b.z, 2.13, e));
  all.push(ball(200, 60, 2, e, { mass: 0.06, spring: 0.82, skin: 0 }));
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 12; k++) {
    for (const b of all) {
      b.vx = (rnd() - 0.5) * 320;
      b.vz = (rnd() - 0.5) * 320;
      b.vy = rnd() * 60;
    }
    for (let i = 0; i < 180; i++) rollOn(all, e, DT);
  }
  for (let i = 0; i < 1500; i++) rollOn(all, e, DT);
  for (const b of all) {
    const at = `${b.x | 0},${b.y | 0},${b.z | 0}`;
    assert.ok(b.x > ROOM.x0 && b.x < NX, at);
    if (b.x > ROOM.x1 + 1) assert.ok(b.y < F + 60, `${at}: over the wall`);
    assert.ok(b.z > ROOM.z0 && b.z < ROOM.z1 + 1, at);
    assert.ok(b.y - b.r > F - 0.2, at);
    assert.ok(Math.hypot(b.vx, b.vz) < 1, `${at} rolls for ever`);
  }
  assert.ok(!bagged({ x: BAG.x - 3, z: BAG.z }));
});

test("the train goes out through the wall, stops there, and comes back", () => {
  const e = first;
  let [was, now] = [
    [LINE.x, F - 1, LINE.end - 1],
    [LINE.x, F - 1, LINE.end],
  ] as Array<[number, number, number]>;
  assert.equal(e.get(...now), RAIL);
  for (let i = 0; now[0] < LINE.out; i++) {
    const next = onward(e, was, now);
    assert.ok(next, `the line ends at ${now}`);
    assert.ok(!e.solid(next[0], next[1] + 1, next[2]), `closed at ${next}`);
    was = now;
    now = next;
    assert.ok(i < 900, "it goes round and round");
  }
  const train = put(e, "local", [LINE.x, F - 1, LINE.end + 33], [0, 1]);
  // Somebody sits in front, and stays in that place all the way.
  const you = { x: 0, y: 0, z: 0 };
  let on: Stand = { i: 0, x: 0.3, z: 2, yaw: decks(train)[0].yaw };
  assert.equal(carry(decks(train), on, you), 0);
  let out = 0;
  let back = 0;
  for (let i = 0; i < 60 * 90 && !back; i++) {
    ride(train, e, [], DT);
    const all = decks(train);
    const { x, z } = you;
    const by = carry(all, on, you);
    assert.ok(by !== null && Math.abs(by) < 0.2, `turned by ${by}`);
    assert.ok(Math.hypot(you.x - x, you.z - z) < 0.6, "thrown off");
    const seat = under(all, you)!;
    on = { ...seat, i: all.indexOf(seat.deck), yaw: seat.deck.yaw };
    if (!train.speed && all.every((d) => d.x > ROOM.x1 + 4)) out ||= i;
    if (out && all.every((d) => d.x < LINE.x + 2)) back = i;
    // Nobody who sits on it falls off the edge of the world.
    assert.ok(all.every((d) => d.x < NX - 4));
  }
  assert.ok(out && back, `out after ${out / 60} s, back after ${back / 60} s`);
  assert.equal(on.i, 2, "the way back starts with the last wagon");
});

test("you can ride through the sleeve, and the plan shows what you do", () => {
  const e = first;
  const news: string[] = [];
  const life = createLife(
    land,
    e,
    {
      happened: (w) => news.push(w),
      say() {},
      leave: () => news.push("away"),
      lamp() {},
      guest: () => false,
      cook() {},
    },
    new Set(),
  );
  const you = start("foot", land.station.x, land.station.z, e);
  let time = 0;
  life.tick(DT, (time += DT), you, false);
  const press = (label: string) =>
    life
      .near(you)
      .find((n) => n.label === label)!
      .go();
  press("Take the S-Bahn");
  assert.deepEqual(news, ["away"]);
  Object.assign(you, { x: 236, z: 94 });
  press("Get on the toy train");
  for (let i = 0; i < 60 * 40 && !news.includes("sleeve"); i++) {
    life.tick(DT, (time += DT), you, false);
    // The game carries you along with the first wagon.
    const [d] = life.decks();
    Object.assign(you, { x: d.x, y: d.y + d.top, z: d.z });
  }
  assert.ok(news.includes("sleeve"));
  assert.ok(you.x > SLEEVE.x0 && you.x < SLEEVE.x1);

  const eye = [380, 60, 130];
  const things = () =>
    life.seen(eye, time, 0).reduce((n, [, make]) => n + make().length, 0);
  const idle = things();
  const rover = start("rover", ROVER.x, ROVER.z, e);
  for (let i = 0; i < 30; i++) {
    run(rover, e, hands({ gas: 1 }), DT);
    life.tick(DT, (time += DT), rover, false);
  }
  assert.ok(things() >= idle + 8, "two wires in, two out, and two wheels");
  assert.ok(life.smoke([440, 80, 400], time).length > 0, "the tea is hot");
});

test("every level can be finished, and says so only once", () => {
  const e = first;
  const news: string[] = [];
  const life = createLife(
    land,
    e,
    {
      happened: (w) => news.push(w),
      say() {},
      leave() {},
      lamp() {},
      guest: () => false,
      cook() {},
    },
    new Set(),
  );
  let time = 0;
  const stay = (m: Machine) => {
    news.length = 0;
    for (let i = 0; i < 60; i++) life.tick(DT, (time += DT), m, false);
    return [...news];
  };
  const drone = start("drone", DINO.x - 6, DINO.z, e);
  drone.y = DINO.y;
  assert.deepEqual(stay(drone), ["dino"]);
  drone.y += 60;
  assert.deepEqual(stay(drone), []);
  assert.deepEqual(stay(start("foot", GEM.x + 1, GEM.z, e)), ["bead"]);
  const rover = start("rover", 150, 270, e);
  assert.deepEqual(stay(rover), []);
  rover.y += 6;
  assert.deepEqual(stay(rover), ["leap"]);
  // Getting in and the bag are told by others, the sleeve by the train.
  const all = ["rover", "putt", "sleeve", "dino", "leap", "bead"];
  for (const l of ROOM_LEVELS)
    assert.ok(l.points || all.includes(l.when!), l.id);
});

test("everything stands, also after somebody touched it", () => {
  const e = copy();
  const touch = (x: number, z: number, y?: number) => {
    const t = e.top(x, z, y) - 1;
    e.take(x, t, z);
  };
  touch(DESK.x0 + 20, DESK.z0 + 2);
  touch(DESK.x1 - 2, DESK.z1 - 6);
  touch(BAG.x + 10, BAG.z);
  touch(530, 60);
  touch(560, 222);
  for (let i = 0; i < 400; i++) e.step();
  assert.equal(e.falls.length, 0, JSON.stringify(e.falls.slice(0, 3)));
  assert.ok(e.solid(DESK.x0 + 60, DESK.y - 1, DESK.z0 + 20), "the desk");
  for (const { x, y, z, m } of baubles()) {
    assert.ok(inside(x, y, z) && z < NZ);
    assert.equal(first.get(x, y, z), m);
  }
});
