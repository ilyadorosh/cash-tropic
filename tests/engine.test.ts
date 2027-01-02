import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { build } from "esbuild";

const DIR = "app/engine/";
const files = readdirSync(DIR).filter((f) => f.endsWith(".ts"));

test("nothing in the engine asks for anything outside of it", () => {
  assert.ok(files.length > 10);
  for (const f of files) {
    const text = readFileSync(DIR + f, "utf8");
    const asks = text.matchAll(/(?:from|import)\s*\(?\s*"([^"]+)"/g);
    for (const [, from] of asks) {
      assert.match(from, /^\.\/[a-z.]+$/, `${f} asks for ${from}`);
      assert.ok(files.includes(from.slice(2) + ".ts"), `${f}: ${from}`);
    }
    // No address of ours, and no name of a place either.
    assert.doesNotMatch(text, /["'`]\/api\//, f);
    assert.doesNotMatch(text, /Nuremberg|"town"|"city"|"works"/, f);
  }
});

test("it is one small file for any page, and a land lives without a screen", async () => {
  const { outputFiles } = await build({
    entryPoints: [DIR + "index.ts"],
    bundle: true,
    minify: true,
    format: "esm",
    write: false,
    logLevel: "silent",
  });
  const code = outputFiles[0].text;
  assert.ok(code.length < 100_000, `${code.length} letters`);
  const file = `data:text/javascript,${encodeURIComponent(code)}`;
  const { at, Earth, NX, NZ, run, SOIL, start } = await import(file);
  const e = new Earth();
  for (let z = 0; z < NZ; z++)
    for (let x = 0; x < NX; x++)
      for (let y = 0; y < (z > 70 && z < 90 ? 16 : 12); y++)
        e.cells[at(x, y, z)] = SOIL;
  // A dozer drives into a bank of earth, and nothing gets lost on the way.
  const all = e.matter();
  const m = start("dozer", 60, 60, e);
  m.yaw = 0;
  const hands = { gas: 1, steer: 0, lift: 0, dig: true, dump: false };
  for (let i = 0; i < 150; i++) {
    run(m, e, hands, 1 / 60);
    e.step();
  }
  assert.ok(m.z > 85 && e.top(60, 80) < 16, "it came through");
  assert.equal(e.matter(), all);
});
