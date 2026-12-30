import assert from "node:assert/strict";
import test from "node:test";
import {
  apply,
  badges,
  CHANGE_SCHEMA,
  NATURAL,
  QUIET,
  type Sight,
  tidy,
  Watcher,
} from "../app/game/mind/levers";

test("only valid levers leave tidy", () => {
  assert.deepEqual(tidy(null), { say: "" });
  assert.deepEqual(
    tidy({
      say: " Snow. ",
      hour: 24,
      weather: "snow",
      tint: "javascript:alert(1)",
      gravity: -9,
      pace: 99,
      size: "big",
      crowd: "explode",
      plant: "tree",
      count: 5000,
      forgive: false,
      reset: null,
      code: "while(true){}",
    }),
    {
      say: "Snow.",
      hour: 0,
      weather: "snow",
      gravity: 0,
      pace: 3,
      plant: "tree",
      count: 60,
    },
  );
  assert.equal(tidy({ gravity: NaN }).gravity, undefined);
  assert.equal(tidy({ tint: "none" }).tint, null);
});

test("a change keeps what it doesn't mention, a reset doesn't", () => {
  const snowy = apply(NATURAL, { say: "", weather: "snow", pace: 0.5 });
  assert.deepEqual(snowy, { ...NATURAL, weather: "snow", pace: 0.5 });
  assert.equal(apply(snowy, { say: "", gravity: 0 }).weather, "snow");
  assert.deepEqual(apply(snowy, { say: "", reset: true, crowd: "dance" }), {
    ...NATURAL,
    crowd: "dance",
  });
  assert.equal(NATURAL.weather, null);
});

test("the form asks for every field, as strict mode needs", () => {
  assert.deepEqual(
    CHANGE_SCHEMA.required,
    Object.keys(CHANGE_SCHEMA.properties),
  );
});

test("every lever has a badge", () => {
  assert.deepEqual(
    badges(
      tidy({
        hour: 23.5,
        weather: "snow",
        tint: "#ff00aa",
        gravity: 0.25,
        pace: 0.5,
        size: 2,
        crowd: "dance",
        plant: "heart",
        count: 9,
        forgive: true,
      }),
    ).length,
    9,
  );
});

const calm: Sight = {
  onFoot: false,
  speed: 20,
  stars: 0,
  health: 100,
  money: 500,
  bumps: 0,
  stillFor: 0,
  fastFor: 0,
  hour: 9,
  place: "",
};

test("the city speaks up for a reason, and not too often", () => {
  const w = new Watcher();
  assert.equal(w.look({ ...calm, bumps: 9 }, QUIET - 1), null);
  assert.equal(w.look(calm, 100), null);
  assert.equal(w.look({ ...calm, bumps: 4 }, 101), "bumps");
  assert.equal(w.look({ ...calm, bumps: 12 }, 102), null);
  assert.equal(w.look({ ...calm, bumps: 4, stars: 1 }, 200), "stars");
  // The same star is not news twice.
  assert.equal(w.look({ ...calm, bumps: 4, stars: 1 }, 300), null);
});

test("it invites you once while you stand still", () => {
  const w = new Watcher();
  const still = { ...calm, stillFor: 40 };
  assert.equal(w.look(still, 100), "still");
  assert.equal(w.look(still, 400), null);
  w.look(calm, 401);
  assert.equal(w.look(still, 500), "still");
});
