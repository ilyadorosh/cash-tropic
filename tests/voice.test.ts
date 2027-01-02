import assert from "node:assert/strict";
import test from "node:test";
import { walks } from "../app/engine/fingers";
import { start } from "../app/engine/machines";
import { at, Earth, ROAD } from "../app/engine/matter";
import { beats } from "../app/engine/voice";
import { bump, settle, stroll } from "../app/earth/people";

test("only low on the left does a thumb walk", () => {
  // Like on the phone that it was reported from, with the thumb a third down.
  assert.equal(walks(55, 250, 392, 715), false);
  assert.equal(walks(55, 500, 392, 715), true);
  assert.equal(walks(300, 500, 392, 715), false);
  // On its side a phone has little height, and the thumbs reach all of it.
  assert.equal(walks(120, 40, 800, 340), false);
  assert.equal(walks(120, 120, 800, 340), true);
});

test("one beat for every syllable", () => {
  const say = (t: string) => beats(t).map((b) => b.from + b.to);
  assert.deepEqual(say("Hoppla!"), ["oo", "aa"]);
  assert.deepEqual(say("Entschuldigung"), ["ee", "uu", "ii", "uu"]);
  assert.deepEqual(say("Nein, mein Haus."), ["ai", "ai", "au"]);
  assert.deepEqual(say("Привіт"), ["ii", "ii"]);
  assert.deepEqual(beats(""), []);
  const [, , last] = beats("Was kostet das?").slice(-3);
  assert.equal(last.then, "?");
  // A comma is a short breath.
  const [a, b] = beats("Ja, ja");
  assert.ok(b.at - a.at > 1.5);
});

/** A square with a paved floor. */
function square() {
  const e = new Earth();
  for (let x = 90; x < 130; x++)
    for (let z = 90; z < 130; z++) {
      for (let y = 0; y < 60; y++) e.paint(at(x, y, z), y < 40 ? ROAD : 0);
    }
  return e;
}

test("whoever you run into steps aside and says something", () => {
  const e = square();
  const people = settle(e, [{ x: 110, z: 110, many: 1, wide: 3, y: 0 }]);
  const [p] = people;
  assert.ok(p);
  const you = start("foot", p.m.x, p.m.z - 1, e);
  you.y = p.m.y;
  you.turn = 0;
  // Standing next to somebody is not running into them.
  you.speed = 0;
  assert.equal(bump(people, you, 1, 0), null);
  you.speed = 4;
  assert.equal(bump(people, you, 1, 0), p);
  assert.ok(p.shout?.[0] && p.until > 1);
  const z = p.m.z;
  for (let i = 0; i < 24; i++) stroll(people, e, you, 1 + i / 60, 1 / 60);
  assert.ok(p.m.z > z + 0.5, "they stepped back");
  assert.ok(Math.cos(p.m.yaw) < -0.9, "and look at you");

  // Right after it they say nothing more. Later it gets personal.
  Object.assign(you, { x: p.m.x, z: p.m.z - 1 });
  const first = p.shout;
  assert.equal(bump(people, you, 1.5, 0), null);
  assert.equal(p.shout, first);
  assert.equal(bump(people, you, 5, 0), p);
  assert.equal(p.bumps, 2);
  // Away from them, or past them.
  you.turn = Math.PI;
  assert.equal(bump(people, you, 9, 0), null);
  you.kind = "car";
  assert.equal(bump(people, you, 12, 0), null);
});
