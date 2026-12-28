import assert from "node:assert/strict";
import test from "node:test";
import {
  filterRuns,
  formatViews,
  getRunById,
  NCA_CATEGORIES,
  NCA_RUNS,
} from "../app/nca/runs";

test("NCA TV presents six distinct, valid live runs", () => {
  assert.equal(NCA_RUNS.length, 6);
  assert.equal(new Set(NCA_RUNS.map((run) => run.id)).size, NCA_RUNS.length);
  assert.equal(
    new Set(
      NCA_RUNS.map((run) =>
        JSON.stringify({
          A: run.A,
          B: run.B,
          morph: run.morph,
          fire: run.fire,
          speed: run.speed,
          seeds: run.seeds,
          gridSize: run.gridSize,
          stepEvery: run.stepEvery,
        }),
      ),
    ).size,
    NCA_RUNS.length,
  );
  for (const run of NCA_RUNS) {
    assert.ok(run.title.length > 10);
    assert.ok(run.views > 0);
    assert.ok(run.A >= 0 && run.A <= 2);
    assert.ok(run.B >= 0 && run.B <= 2);
    assert.ok(run.morph >= 0 && run.morph <= 1);
    assert.ok(run.fire > 0 && run.fire <= 1);
    assert.ok(run.seeds > 0);
    assert.ok(run.gridSize >= 56 && run.gridSize <= 96);
    assert.ok(run.stepEvery >= 1);
    assert.match(run.accent, /^#[0-9a-f]{6}$/i);
    assert.match(run.background, /^#[0-9a-f]{6}$/i);
  }
});

test("run lookup supports shareable URLs and rejects unknown ids", () => {
  for (const run of NCA_RUNS) {
    assert.equal(getRunById(run.id), run);
  }
  assert.equal(getRunById("missing-run"), undefined);
  assert.equal(getRunById(null), undefined);
});

test("category filters include every advertised category", () => {
  for (const category of NCA_CATEGORIES.slice(1)) {
    const filtered = filterRuns(NCA_RUNS, "", category);
    assert.ok(filtered.length > 0, `${category} should have a run`);
    assert.ok(filtered.every((run) => run.category === category));
  }
  assert.equal(filterRuns(NCA_RUNS, "", "All").length, NCA_RUNS.length);
});

test("search matches titles, channels, descriptions, and categories", () => {
  assert.deepEqual(
    filterRuns(NCA_RUNS, "nine", "All").map((run) => run.id),
    ["nine-organisms-one-world"],
  );
  assert.deepEqual(
    filterRuns(NCA_RUNS, "morph lab", "All").map((run) => run.id),
    ["identity-is-negotiable"],
  );
  assert.ok(filterRuns(NCA_RUNS, "regeneration", "All").length > 0);
  assert.equal(filterRuns(NCA_RUNS, "no-such-neural-run", "All").length, 0);
  assert.deepEqual(filterRuns(NCA_RUNS, "chaos", "Scale"), []);
});

test("view counts use compact YouTube-style formatting", () => {
  assert.equal(formatViews(-5), "0");
  assert.equal(formatViews(0), "0");
  assert.equal(formatViews(999), "999");
  assert.equal(formatViews(1000), "1K");
  assert.equal(formatViews(18422), "18.4K");
  assert.equal(formatViews(100000), "100K");
  assert.equal(formatViews(1250000), "1.3M");
});

test("regeneration is the only automatically disturbed run", () => {
  assert.deepEqual(
    NCA_RUNS.filter((run) => run.autoDamage).map((run) => run.id),
    ["wound-it-watch-it-heal"],
  );
});
