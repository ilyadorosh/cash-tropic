import assert from "node:assert/strict";
import test from "node:test";
import {
  createWords,
  ENGLISH,
  GERMAN,
  ICONS,
  pop,
  put,
} from "../app/lib/words";

const german = () => {
  const w = createWords(ICONS);
  GERMAN.split("\n").forEach((s) => w.learn(s));
  return w;
};
const list = (w: ReturnType<typeof german>, text: string) =>
  w.next(text).map((g) => g.word);

test("whole sentences can be tapped, word by word", () => {
  for (const [lang, corpus] of [
    ["de", GERMAN],
    ["en", ENGLISH],
  ]) {
    const w = createWords();
    corpus.split("\n").forEach((s) => w.learn(s));
    let taps = 0;
    let found = 0;
    for (const s of corpus.split("\n")) {
      let text = "";
      for (const word of s.match(/[\p{L}\p{N}'’\-]+|[.?!,]/gu)!) {
        taps++;
        if (
          w
            .next(text, 10)
            .some((g) => g.word.toLowerCase() === word.toLowerCase())
        )
          found++;
        text = put(text, word);
      }
      assert.equal(text.trim(), s);
    }
    assert.ok(found / taps > 0.85, `${lang}: ${found} of ${taps}`);
  }
});

test("it finishes the word you began, and starts big at the beginning", () => {
  const w = german();
  assert.ok(list(w, "Wo ist der Ba").includes("Bahnhof"));
  assert.ok(list(w, "").every((g) => g[0] === g[0].toUpperCase()));
  assert.ok(list(w, "Hallo! ").every((g) => g[0] === g[0].toUpperCase()));
  assert.equal(put("Wo ist der Ba", "Bahnhof"), "Wo ist der Bahnhof ");
  assert.equal(w.next("Ich möchte einen ")[0].icon, "☕");
});

test("your own words count more", () => {
  const w = german();
  assert.ok(!list(w, "Ich baue ").includes("Roboter"));
  w.learn("Ich baue Roboter.", 3);
  assert.equal(list(w, "Ich baue ")[0], "Roboter");
  assert.ok(list(w, "Ich ").slice(0, 6).includes("baue"));
});

test("marks sit where they belong, and a word can be taken back", () => {
  assert.equal(put("Wo ist das ", "?"), "Wo ist das? ");
  assert.equal(put("", "Hallo"), "Hallo ");
  assert.equal(pop("Wo ist das "), "Wo ist ");
  assert.equal(pop("Wo ist das? "), "Wo ist das ");
  assert.equal(pop("Hallo "), "");
  assert.equal(pop(""), "");
});
