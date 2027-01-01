import assert from "node:assert/strict";
import test from "node:test";
import { copy, read, TRICKS, turn } from "../app/css/tricks";

test("every knob turns exactly one value, and only that", () => {
  assert.equal(new Set(TRICKS.map((t) => t.id)).size, TRICKS.length);
  for (const t of TRICKS)
    for (const k of t.knobs) {
      const at = `${t.id} --${k.name}`;
      const now = read(t.css, k.name);
      const set = t.css.match(new RegExp(`--${k.name}:`, "g"));
      assert.equal(set?.length, 1, at);
      if ("unit" in k) {
        const n = parseFloat(now);
        assert.equal(now, `${n}${k.unit}`, at);
        assert.ok(n >= k.min && n <= k.max, at);
      } else assert.match(now, /^#[\da-f]{6}$/, at);
      assert.equal(turn(t.css, k.name, now), t.css, at);
      assert.equal(read(turn(t.css, k.name, "7px"), k.name), "7px", at);
    }
});

test("tricks are whole, load nothing from outside, and carry their credit", () => {
  for (const t of TRICKS) {
    assert.equal(t.css.split("{").length, t.css.split("}").length, t.id);
    assert.doesNotMatch(t.css + t.html, /url\(|@import|<script/, t.id);
    const taken = copy(t, t.css);
    assert.ok(taken.includes(t.css));
    if (t.by) assert.ok(taken.includes(t.by.name) && taken.includes(t.by.url));
  }
});
