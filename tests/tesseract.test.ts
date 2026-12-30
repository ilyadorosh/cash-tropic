import assert from "node:assert/strict";
import test from "node:test";
import { CORNERS, EDGES, FACES, shadow } from "../app/4d/tesseract";

test("a tesseract has 16 corners, 32 edges and 24 squares", () => {
  assert.deepEqual(
    [CORNERS, EDGES, FACES].map((l) => l.length),
    [16, 32, 24],
  );
  // Every side of every square is an edge.
  const known = new Set(EDGES.map(([a, b]) => `${a},${b}`));
  for (const f of FACES)
    f.forEach((a, i) => {
      const b = f[(i + 1) % 4];
      assert.ok(known.has(`${Math.min(a, b)},${Math.max(a, b)}`));
    });
});

test("half a turn through the fourth direction turns it inside out", () => {
  const near = shadow([1, 1, 1, 1], 0, 0, 0);
  const far = shadow([1, 1, 1, 1], Math.PI, 0, 0);
  assert.ok(near.w > 0 && far.w < 0);
  // What was the outer cube is the inner one now.
  assert.ok(Math.abs(near.y) > Math.abs(far.y) * 1.5);
});
