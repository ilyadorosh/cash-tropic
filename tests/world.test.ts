import assert from "node:assert/strict";
import test from "node:test";
import { MAKERS, makeBuilding } from "../app/world/buildings";
import { PLACES } from "../app/world/places";

test("every place has its own building and address", () => {
  const slugs = PLACES.map((p) => p.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  assert.deepEqual(Object.keys(MAKERS).sort(), [...slugs].sort());
  for (const slug of slugs) {
    const b = makeBuilding(slug);
    assert.ok(b.group.children.length > 0, slug);
    b.animate?.(1.5);
  }
});

test("buildings stand on the island without touching", () => {
  PLACES.forEach((a, i) => {
    assert.ok(Math.hypot(a.x, a.z) < 50, a.slug);
    PLACES.slice(i + 1).forEach((b) => {
      const gap = Math.hypot(a.x - b.x, a.z - b.z);
      assert.ok(
        gap > 9.4,
        `${a.slug} and ${b.slug} are ${gap.toFixed(1)}m apart`,
      );
    });
  });
});
