import assert from "node:assert/strict";
import test from "node:test";
import { gaze, pose, sink } from "../app/engine/tilt";

const near = (a: number, b: number, what = "") =>
  assert.ok(Math.abs(a - b) < 0.02, `${what} ${a} is not ${b}`);
/** Which way you go in the game with this view: east, and south. */
const way = (yaw: number) => [Math.sin(yaw), Math.cos(yaw)];

test("the phone is a window, and its north is the north of the game", () => {
  for (const [alpha, east, south, name] of [
    [0, 0, -1, "north"],
    [270, 1, 0, "east"],
    [180, 0, 1, "south"],
    [90, -1, 0, "west"],
  ] as const) {
    const upright = gaze(pose(alpha, 90, 0), 0);
    near(way(upright.yaw)[0], east, name);
    near(way(upright.yaw)[1], south, name);
    near(upright.tilt, 0);
    // Flat on your hand it points where its upper edge points.
    const flat = gaze(pose(alpha, 10, 0), 0);
    near(way(flat.yaw)[0], east, `flat ${name}`);
    near(way(flat.yaw)[1], south, `flat ${name}`);
  }
  // Its back towards the sky: you look up.
  assert.ok(gaze(pose(0, 120, 0), 0).tilt < -0.4);
  assert.ok(gaze(pose(0, 60, 0), 0).tilt > 0.4);
});

test("leaning it to the right steers to the right, however you hold it", () => {
  // Flat in portrait, and in landscape with the phone turned either way.
  assert.ok(sink(pose(0, 0, 25), 0) > 0.35);
  assert.ok(sink(pose(0, 0, -25), 0) < -0.35);
  assert.ok(sink(pose(0, 25, 0), 90) > 0.35);
  assert.ok(sink(pose(0, -25, 0), 90) < -0.35);
  assert.ok(sink(pose(0, 25, 0), 270) < -0.35);
  // In landscape it is still a window to the north.
  near(way(gaze(pose(90, 0, -90), 90).yaw)[1], -1, "landscape");
  // Upright like a steering wheel.
  near(sink(pose(0, 80, 0), 0), 0);
  // Turning around on the spot doesn't steer.
  near(sink(pose(130, 60, 0), 0), 0);
});
