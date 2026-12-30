import assert from "node:assert/strict";
import test from "node:test";
import { drive, glance, type Hands, type Motion, TOP } from "../app/game/drive";

const still = (): Motion => ({ speed: 0, slip: 0, turn: 0 });
/** Drives for some seconds at a screen rate, and says where that ends. */
function go(seconds: number, rate: number, hands: Partial<Hands>, m = still()) {
  let x = 0;
  let z = 0;
  let heading = 0;
  const dt = 1 / rate;
  for (let n = 0; n < Math.round(seconds * rate); n++) {
    heading += drive(m, { gas: 0, steer: 0, drift: false, ...hands }, dt);
    x += (Math.sin(heading) * m.speed + Math.cos(heading) * m.slip) * dt;
    z += (Math.cos(heading) * m.speed - Math.sin(heading) * m.slip) * dt;
  }
  return { ...m, x, z, heading };
}

test("the car is the same on a slow phone and a fast screen", () => {
  for (const hands of [{ gas: 1 }, { gas: 1, steer: 0.6 }]) {
    const a = go(3, 30, hands);
    const b = go(3, 144, hands);
    assert.ok(Math.abs(a.speed - b.speed) < 2, `${a.speed} ${b.speed}`);
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 12, "same place");
  }
});

test("it answers at once", () => {
  assert.ok(go(0.5, 60, { gas: 1 }).speed > TOP * 0.5, "throttle");
  const fast = { speed: 60, slip: 0, turn: 0 };
  assert.ok(
    go(0.12, 60, { gas: 1, steer: 1 }, { ...fast }).turn > 1.4,
    "steering",
  );
  assert.ok(
    Math.abs(go(0.15, 60, { gas: 1 }, { ...fast, turn: 2 }).turn) < 0.15,
  );
  assert.ok(go(0.5, 60, { gas: -1 }, { ...fast }).speed <= 0, "brakes");
});

test("reversing steers the other way round, and a parked car can't spin", () => {
  assert.ok(go(1, 60, { gas: -1, steer: 1 }).heading < -0.4);
  assert.equal(go(1, 60, { steer: 1 }).heading, 0);
});

test("a drift slides much further out than a normal turn", () => {
  const fast = { speed: 60, slip: 0, turn: 0 };
  const grip = go(0.5, 60, { gas: 1, steer: 1 }, { ...fast });
  const slide = go(0.5, 60, { gas: 1, steer: 1, drift: true }, { ...fast });
  assert.ok(Math.abs(slide.slip) > Math.abs(grip.slip) * 2.5);
});

test("along a wall you glide, into a wall you stop", () => {
  // The wall is on the left, and the car touches it at a small angle.
  const along = { speed: 60, slip: 0, turn: 0 };
  const soft = glance(along, 0.3, -1, 0);
  assert.ok(soft < 20 && along.speed > 50, `${soft} ${along.speed}`);
  const into = { speed: 60, slip: 0, turn: 0 };
  assert.ok(glance(into, 0, 0, -1) > 55);
  assert.ok(into.speed <= 0 && into.speed > -12);
  const away = { speed: 60, slip: 0, turn: 0 };
  assert.equal(glance(away, 0, 0, 1), 0);
  assert.equal(away.speed, 60);
});

test("out of a reversing turn, it drives off at once", () => {
  const m = still();
  go(1, 60, { gas: -1, steer: 1 }, m);
  go(0.3, 60, { gas: 1, steer: 1 }, m);
  assert.ok(go(0.6, 60, { gas: 1 }, m).speed > 40);
});
