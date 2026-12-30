import assert from "node:assert/strict";
import test from "node:test";
import { GameManager } from "../app/game/GameManager";
import { playerId, saveKey, stepAlong, turnTo } from "../app/game/player";
import { createAirport, ARRIVALS } from "../app/game/airport";
import * as THREE from "three";

const store = new Map<string, string>();
const sent: Array<{ userId: string; cityData: { money: number } }> = [];
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
  fetch: async (_: string, init?: { body?: string }) => {
    if (init?.body) sent.push(JSON.parse(init.body));
    return { ok: true, json: async () => ({ city: null, result: null }) };
  },
});
console.log = () => {};

const near = (a: number, b: number) =>
  assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test("you walk where the camera looks", () => {
  const north = stepAlong(0, 0, 1)!;
  near(north.x, 0);
  near(north.z, 1);
  const turned = stepAlong(Math.PI / 2, 0, 1)!;
  near(turned.x, 1);
  near(turned.z, 0);
  // Looking along +z, the right hand points to -x.
  near(stepAlong(0, 1, 0)!.x, -1);
  // Diagonals aren't faster, and a resting thumb doesn't move you.
  const both = stepAlong(0.7, 1, 1)!;
  near(Math.hypot(both.x, both.z), 1);
  assert.equal(stepAlong(0, 0.02, 0.03), null);
  near(turnTo(3, -3), 2 * Math.PI - 6);
});

test("every device has its own save, and keeps its old one", () => {
  store.clear();
  store.set(
    saveKey("player_1"),
    JSON.stringify({ userId: "player_1", money: 77 }),
  );
  const id = playerId();
  assert.notEqual(id, "player_1");
  assert.equal(playerId(), id);
  assert.equal(GameManager.peek(id)?.money, 77);
  assert.equal(GameManager.peek(id)?.userId, id);
});

test("money, our own numbers and the place survive a visit", async () => {
  store.clear();
  sent.length = 0;
  const id = playerId();
  assert.equal(GameManager.peek(id), null);
  const m = new GameManager();
  await m.loadGame(id);
  const place = { osm: false, car: { x: 5, z: 6, turn: 1 }, me: null };
  const own = { tokens: 12, stamps: 2, trust: -4 };
  m.note({ money: 640, health: 80, wantedLevel: 1, own, place });
  m.finishLesson("physics", "one", 25);
  m.finishLesson("physics", "one", 25);
  m.cleanup();
  const back = GameManager.peek(id)!;
  assert.equal(back.money, 640);
  assert.deepEqual(back.own, own);
  assert.deepEqual(back.place, place);
  assert.deepEqual(back.learning.physics.lessonsCompleted, ["one"]);
  assert.equal(back.learning.physics.xp, 25);
  assert.equal(sent.at(-1)?.userId, id);
  assert.equal(sent.at(-1)?.cityData.money, 640);
  // Nothing new, nothing to send.
  const n = sent.length;
  m.note({ money: 640, health: 80, wantedLevel: 1, own, place });
  m.flush();
  assert.equal(sent.length, n);
});

test("the car has room where you arrive", () => {
  const airport = createAirport(() => new THREE.Group());
  for (const c of airport.colliders) {
    const free =
      Math.abs(ARRIVALS.x - c.position.x) > c.userData.width / 2 + 4 ||
      Math.abs(ARRIVALS.z - c.position.z) > c.userData.depth / 2 + 4;
    assert.ok(free);
  }
});
