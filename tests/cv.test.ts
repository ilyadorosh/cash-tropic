import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseCV } from "../app/cv/parse";

const cv = parseCV(readFileSync("docs/CV.md", "utf8"));
const all = cv.sections.map((s) => `${s.title}\n${s.text}`).join("\n");

test("the CV has a name and every section", () => {
  assert.equal(cv.name, "Illia Dorosh");
  assert.equal(cv.tagline.length, 3);
  assert.equal(cv.sections.length, 10);
  assert.ok(cv.sections.every((s) => s.text.length > 40));
});

test("no LaTeX is left outside the formulas", () => {
  const words = all.replace(/\$\$[\s\S]*?\$\$|\$[^$\n]+\$/g, "");
  assert.equal(words.match(/[\\{}$]/)?.[0], undefined);
  assert.match(words, /Taras Shevchenko National University · Sept 2021 – Feb/);
});

test("commented-out drafts never reach the page or the download", () => {
  assert.doesNotMatch(cv.latex, /^\s*%/m);
  const { latex, sections } = parseCV(
    "\\cvsection{A}\nshown\n% a private draft\n  % another\nalso shown",
  );
  assert.doesNotMatch(latex + sections[0].text, /private|another/);
  assert.match(sections[0].text, /shown\nalso shown/);
});
