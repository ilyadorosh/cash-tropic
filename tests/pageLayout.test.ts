import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { compile } from "sass";

function cssFor(relativePath: string) {
  return compile(path.resolve(process.cwd(), relativePath)).css;
}

function declarations(css: string, selector: string) {
  const start = css.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `Missing compiled rule for ${selector}`);
  const end = css.indexOf("}", start);
  assert.notEqual(end, -1, `Unclosed compiled rule for ${selector}`);
  return css.slice(start, end);
}

test("the global document can grow and scroll instead of trapping pages", () => {
  const css = cssFor("app/styles/globals.scss");
  const html = declarations(css, "html");
  const body = declarations(css, "body");

  assert.match(html, /height:\s*auto/);
  assert.match(html, /min-height:\s*100%/);
  assert.match(body, /display:\s*block/);
  assert.match(body, /height:\s*auto/);
  assert.match(body, /min-height:\s*100dvh/);
  assert.match(body, /overflow-y:\s*auto/);
  assert.doesNotMatch(body, /overflow:\s*hidden/);
});

test("the chat window is pinned to the screen, centred, with full-screen variants", () => {
  const css = cssFor("app/components/home.module.scss");
  const container = declarations(css, ".container");
  const tight = declarations(css, ".tight-container");

  // Pinned, so a long answer can't push the input off the screen.
  assert.match(container, /position:\s*fixed/);
  assert.match(container, /inset:\s*0/);
  assert.match(container, /margin:\s*auto/);
  assert.match(container, /height:\s*var\(--window-height\)/);
  assert.match(tight, /margin:\s*0 auto/);
  assert.match(tight, /max-width:\s*100vw/);
});

test("the NCA gallery is a full-width touch-scrollable document", () => {
  const css = cssFor("app/nca/nca.module.scss");
  const root = declarations(css, ".root");

  assert.match(root, /width:\s*100%/);
  assert.match(root, /min-height:\s*100dvh/);
  assert.match(root, /overflow-x:\s*hidden/);
  assert.match(root, /overscroll-behavior-y:\s*contain/);
  assert.match(root, /-webkit-overflow-scrolling:\s*touch/);
  assert.match(root, /user-select:\s*text/);
});

for (const page of ["dashboard", "cv"]) {
  test(`the ${page} uses normal document flow and responsive columns`, () => {
    const css = cssFor(`app/${page}/${page}.module.scss`);
    const root = declarations(css, ".root");
    const columns = declarations(css, ".page");

    assert.match(root, /position:\s*relative/);
    assert.doesNotMatch(root, /position:\s*fixed/);
    assert.match(root, /height:\s*auto/);
    assert.match(root, /min-height:\s*100dvh/);
    assert.match(root, /overflow-y:\s*visible/);
    assert.match(columns, /display:\s*grid/);
    assert.match(columns, /grid-template-columns:/);
  });
}

test("the dashboard menu is a grid", () => {
  const css = cssFor("app/dashboard/dashboard.module.scss");
  assert.match(declarations(css, ".icons"), /grid-template-columns:/);
});
