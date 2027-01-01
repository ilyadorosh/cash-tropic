import assert from "node:assert/strict";
import test from "node:test";
import { isNight, nextTurn } from "../app/components/night";

const at = (h: number, m = 0) => new Date(2026, 5, 10, h, m);

test("it gets dark in the evening and light in the morning", () => {
  assert.equal(isNight(at(12), false), false);
  assert.equal(isNight(at(19, 59), false), false);
  assert.equal(isNight(at(20), false), true);
  assert.equal(isNight(at(2), false), true);
  assert.equal(isNight(at(6, 59), false), true);
  assert.equal(isNight(at(7), false), false);
});

test("a dark device is dark all day", () => {
  assert.equal(isNight(at(12), true), true);
});

test("what you chose holds until the next turn, and no longer", () => {
  const evening = at(22);
  const light = { on: false, until: nextTurn(evening) };
  assert.equal(isNight(evening, false, light), false);
  assert.equal(isNight(new Date(2026, 5, 11, 6), false, light), false);
  assert.equal(isNight(new Date(2026, 5, 11, 21), false, light), true);
  const noon = at(12);
  const dark = { on: true, until: nextTurn(noon) };
  assert.equal(isNight(noon, false, dark), true);
  assert.equal(isNight(new Date(2026, 5, 11, 12), false, dark), false);
});

test("the next turn is always ahead", () => {
  for (let h = 0; h < 24; h++) {
    const now = at(h, 1);
    const next = new Date(nextTurn(now));
    assert.ok(next > now);
    assert.ok(+next - +now <= 13 * 3600e3);
    assert.ok([7, 20].includes(next.getHours()));
  }
});
