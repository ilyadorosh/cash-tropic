import assert from "node:assert/strict";
import test from "node:test";
import {
  createInitialPlayLoopProgress,
  markPlayLoopStage,
  parsePlayLoopProgress,
  recordBlackHoleRun,
  recordKindNote,
  recordMusicChord,
} from "../app/game/playLoopModel";

test("play loop progress is safe to parse and records a black-hole best", () => {
  const initial = createInitialPlayLoopProgress();
  assert.equal(initial.bestScore, 0);
  assert.equal(initial.visited.blackhole, false);
  assert.deepEqual(parsePlayLoopProgress("not json"), initial);

  const progressed = recordBlackHoleRun(initial, 120, 3);
  assert.equal(progressed.bestScore, 120);
  assert.equal(progressed.wave, 3);
  assert.equal(progressed.visited.blackhole, true);
  const lower = recordBlackHoleRun(progressed, 20, 1);
  assert.equal(lower.bestScore, 120);
  assert.equal(lower.wave, 3);

  const restored = parsePlayLoopProgress(JSON.stringify(progressed));
  assert.deepEqual(restored, progressed);
});

test("all loop stages remain navigable and music and notes record real actions", () => {
  let progress = createInitialPlayLoopProgress();
  progress = markPlayLoopStage(progress, "automata");
  assert.equal(progress.visited.automata, true);
  assert.equal(progress.musicPlayed, false);

  progress = recordMusicChord(progress);
  assert.equal(progress.musicPlayed, true);
  assert.equal(progress.visited.music, true);
  progress = recordKindNote(progress);
  progress = recordKindNote(progress);
  assert.equal(progress.notesHeard, 2);
  assert.equal(progress.visited.notes, true);
  assert.equal(progress.visited.blackhole, false);
});
