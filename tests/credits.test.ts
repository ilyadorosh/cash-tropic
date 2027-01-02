import assert from "node:assert/strict";
import test from "node:test";
import { createFlight } from "../app/earth/flight";
import { shape } from "../app/earth/land";
import { Earth, inside } from "../app/engine/matter";
import { CREDITS } from "../app/world/thanks";

test("the flight of the credits is smooth, and never goes through anything", () => {
  const e = new Earth();
  shape(e);
  const f = createFlight(e);
  let last = f.pose(0).eye;
  for (let t = 0.1; t <= f.lap + 1; t += 0.1) {
    const { eye, to } = f.pose(t);
    const at = `${t.toFixed(1)}s at ${eye.map(Math.round)}`;
    const step = Math.hypot(...eye.map((v, i) => v - last[i]));
    assert.ok(step < 1.6, `${at} jumps ${step}`);
    assert.ok(inside(Math.round(eye[0]), 1, Math.round(eye[2])), at);
    assert.ok(eye[1] > e.top(eye[0], eye[2]) + 4, `${at} is too low`);
    assert.ok(Math.hypot(...to.map((v, i) => v - eye[i])) > 15, at);
    last = eye;
  }
});

test("everybody is credited once, and for something", () => {
  const all = CREDITS.flatMap((p) => p.who);
  assert.equal(new Set(all.map((c) => c.name)).size, all.length);
  for (const c of all) {
    assert.ok(c.gave, c.name);
    if (c.url) assert.match(c.url, /^https:\/\//, c.name);
  }
});

test("Mistral's coding help is distinct from Copilot and specific about the work", () => {
  const all = CREDITS.flatMap((p) => p.who);
  const mistral = all.filter((c) => c.name.includes("Mistral Vibe"));
  assert.equal(mistral.length, 1);
  assert.equal(mistral[0].name, "Mistral Vibe — mistral-5-0-flash");
  assert.match(
    mistral[0].gave,
    /play loop, city, map, dashboard, and scrolling/,
  );
  assert.ok(all.some((c) => c.name === "GitHub Copilot"));
});
