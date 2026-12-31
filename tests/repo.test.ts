import assert from "node:assert/strict";
import test from "node:test";
import { lead, nameFrom, pageOf, ways } from "../app/earth/github";
import {
  about,
  ask,
  city,
  type House,
  land,
  linesOf,
  plan,
  type Repo,
  shape,
  show,
  sights,
  signed,
  sortOf,
  titleOf,
  trouble,
} from "../app/earth/repo";
import { AIR, Earth, NX } from "../app/engine/matter";

/** Made up, but in the shape of real ones. */
function made(n: number, deep = 5) {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const dirs = [""];
  for (let i = 0; i < n / 12; i++) {
    const up = dirs[Math.floor(rnd() ** 1.6 * dirs.length)];
    if (up.split("/").length <= deep) dirs.push(`${up}part${i}/`);
  }
  const ends = ["ts", "py", "c", "css", "md", "json", "png", "test.ts"];
  const files = Array.from({ length: n }, (_, i) => ({
    path: `${dirs[Math.floor(rnd() * dirs.length)]}f${i}.${ends[i % 8]}`,
    bytes: Math.round(Math.exp(5 + rnd() * 6)),
  }));
  files[0] = { path: "README.md", bytes: 900 };
  return files;
}
const repo = (files: Repo["files"], more: Partial<Repo> = {}): Repo => ({
  ...{ name: "a/b", sha: "1", branch: "main", about: "", files },
  ...{ more: false, fresh: {}, news: [], ...more },
});
const box = ({ x, z, p }: House) => ({ x, z, w: p.w, d: p.d });
const housed = (houses: House[]) =>
  houses.flatMap((h) => h.file.inside ?? [h.file.path]).sort();
const paths = (files: Array<{ path: string }>) =>
  files.map((f) => f.path).sort();

for (const n of [1, 7, 60, 900, 20_000])
  test(`${n} files: all have a home, and nothing stands in the way`, () => {
    const files = made(n);
    const { houses, districts, station } = plan(files);
    assert.deepEqual(housed(houses), paths(files));
    houses.forEach((h, i) => {
      const a = box(h);
      assert.ok(a.x > 8 && a.z > 8 && a.x + a.w < NX - 8, h.file.path);
      // The S-Bahn passes in the south.
      assert.ok(a.z + a.d < 430, h.file.path);
      for (const other of houses.slice(i + 1)) {
        const b = box(other);
        const apart =
          a.x + a.w <= b.x ||
          b.x + b.w <= a.x ||
          a.z + a.d <= b.z ||
          b.z + b.d <= a.z;
        assert.ok(apart, `${h.file.path} stands in ${other.file.path}`);
      }
    });
    assert.ok(station.x > 40 && station.x < NX - 40);
    assert.equal(new Set(districts.map((d) => d.path)).size, districts.length);
  });

test("the same files always make the same city", () => {
  const files = made(300);
  const look = (p: ReturnType<typeof plan>) =>
    p.houses.map((h) => [h.file.path, h.x, h.y, h.z, h.p.w, h.p.d].join());
  assert.deepEqual(look(plan(files)), look(plan([...files].reverse())));
});

test("a gigantic one doesn't keep anybody waiting", () => {
  const files = made(70_000, 7);
  const from = performance.now();
  const { houses } = plan(files);
  // Here it takes half a second. A slow machine may need longer.
  assert.ok(performance.now() - from < 6000);
  assert.ok(houses.length > 200 && houses.length < 1100, `${houses.length}`);
  assert.ok(houses.some((h) => h.sort === "start"));
  assert.equal(housed(houses).length, files.length);
});

test("you can walk to every door, and knock", () => {
  show(repo(made(250)));
  const e = new Earth();
  shape(e);
  const doors = land.doors!();
  assert.equal(doors.length, city().houses.length);
  for (const d of doors) {
    const [x, z] = [Math.floor(d.x), Math.floor(d.z)];
    assert.equal(e.get(x, d.y + 1, z), AIR, `in front of ${d.id}`);
    assert.ok(land.way!(d.id));
  }
  // And whoever taps on a wall gets to the same house.
  for (const { file, x, y, z, p } of city().houses)
    assert.equal(land.wall!(x + (p.w >> 1), y + 1, z + (p.d >> 1)), file.path);
});

test("a folder can be a city of its own", () => {
  const files = [
    { path: "README.md", bytes: 500 },
    { path: "lib/a.ts", bytes: 3000 },
    { path: "lib/deep/b.ts", bytes: 3000 },
    { path: "lib/deep/c.ts", bytes: 3000 },
  ];
  show(repo(files), "lib");
  assert.deepEqual(housed(city().houses), paths(files.slice(1)));
  // And if that folder is gone, you get to see all of it.
  show(repo(files), "gone");
  assert.equal(housed(city().houses).length, 4);
});

test("there is something to find out about each one", () => {
  const files = made(80);
  const { path } = files[2];
  show(repo(files, { fresh: { [path]: [40, 2] } }));
  const { start, news, big } = sights();
  assert.equal(start?.file.path, "README.md");
  assert.equal(news?.file.path, path);
  assert.deepEqual(
    land.levels!().map((l) => l.when),
    [start, news, big].map((h) => h!.file.path),
  );
  // An empty one is only a station in a field.
  show(repo([]));
  assert.deepEqual([land.levels!(), land.doors!()], [[], []]);
});

test("a file's name says what kind of house it is", () => {
  const kinds = {
    "README.md": "start",
    "docs/how.md": "words",
    "src/main.rs": "code",
    "app/api/chat/route.ts": "door",
    "tests/a.test.ts": "test",
    "src/__tests__/b.js": "test",
    "app/look.module.scss": "look",
    "package.json": "rules",
    ".github/workflows/ci.yml": "works",
    "public/cat.png": "art",
  };
  for (const [path, kind] of Object.entries(kinds))
    assert.equal(sortOf(path), kind, path);
  const long = { path: "app/api/chat/route.ts", bytes: 3200 };
  assert.equal(titleOf(long), "chat/route.ts");
  assert.equal(linesOf(long), 100);
  assert.equal(about(314_847), "310,000");
});

test("one that isn't there says so, and the city around you stays", async () => {
  show(repo(made(30)));
  const real = globalThis.fetch;
  const answer = (status: number, body = {}, headers = {}) => {
    globalThis.fetch = async () =>
      new Response(JSON.stringify(body), { status, headers });
  };
  try {
    answer(404);
    ask("nobody/nothing");
    await assert.rejects(land.open!(), /no public repository/);
    assert.equal(trouble()?.name, "nobody/nothing");
    assert.equal(signed(), "a/b");
    answer(403, {}, { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "9" });
    ask("some/thing");
    await assert.rejects(land.open!(), /60 questions an hour/);
    answer(200, { sha: "2", tree: [{ type: "blob", path: "a.py", size: 9 }] });
    ask("some/thing");
    await land.open!();
    assert.equal(trouble(), null);
    assert.equal(signed(), "some/thing");
  } finally {
    globalThis.fetch = real;
  }
});

test("a name can be pasted in many ways", () => {
  for (const text of [
    "a-b/c.d_e",
    " https://github.com/a-b/c.d_e ",
    "https://github.com/a-b/c.d_e.git",
    "git@github.com:a-b/c.d_e.git",
    "github.com/a-b/c.d_e/tree/main/src?x=1#top",
  ])
    assert.equal(nameFrom(text), "a-b/c.d_e", text);
  for (const text of ["", "word", "a b/c", "https://example.com/", "x.y/z"])
    assert.equal(nameFrom(text), null, text);
  const at = { name: "a/b", sha: "1", branch: "main" };
  assert.equal(pageOf(at), "https://github.com/a/b");
  assert.equal(
    pageOf(at, "x y/[z].ts", "edit"),
    "https://github.com/a/b/edit/main/x%20y/%5Bz%5D.ts",
  );
});

test("signposts lead to files that are there, and nowhere else", () => {
  const all = new Set([
    ...["src/a.ts", "src/b/index.ts", "src/look.module.scss", "lib/x.py"],
    ...["lib/pkg/__init__.py", "docs/how.md", "README.md", "lib/y.py"],
  ]);
  const code = `import a from "./a"; import { b } from '@/b';
    import styles from "./look.module.scss"; import React from "react";
    const c = await import("./gone"); // from "nowhere"`;
  assert.deepEqual(ways("src/main.ts", code, all), [
    "src/a.ts",
    "src/b/index.ts",
    "src/look.module.scss",
  ]);
  const snake = "from . import y\nimport pkg.z\nfrom .y import q";
  assert.deepEqual(ways("lib/x.py", snake, all), ["lib/y.py"]);
  const page = "[how](docs/how.md) [web](https://a.b/docs)";
  assert.deepEqual(ways("README.md", page, all), ["docs/how.md"]);
  assert.equal(lead("docs/how.md", "../README.md", all), "README.md");
  assert.equal(lead("docs/how.md", "//evil.example/x", all), null);
});
