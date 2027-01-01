import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { weave } from "../app/user/[username]/pattern";

test("a name always grows the same cloth, and names differ", () => {
  const cloth = (n: string) => JSON.stringify(weave(n));
  assert.equal(cloth("Ada"), cloth("ada"));
  const names = ["ada", "grace", "alan", "Їжак", "李", "", "a", "b", "love"];
  assert.equal(new Set(names.map(cloth)).size, names.length);
  for (const n of names) {
    const { rows } = weave(n);
    assert.equal(rows.length, 25);
    for (const row of rows) assert.ok(row.some(Boolean), n);
  }
});

test("only the admin route reads chats that are kept under a name", () => {
  const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
  for (const page of [
    "../app/user/[username]/page.tsx",
    "../app/love/page.tsx",
    "../app/cart/[user]/page.tsx",
    "../app/cart/page.tsx",
    "../app/messages/[range]/page.tsx",
    "../app/api/post/route.ts",
    "../app/shawn-page/[query]/page.tsx",
    "../app/sitemap.ts",
  ])
    assert.doesNotMatch(read(page), /redis|drizzle|postgres/i, page);
  for (const route of ["user-chats", "fetch-messages", "move-message"])
    assert.match(
      read(`../app/api/${route}/route.ts`),
      /\(req: NextRequest\) \{\s+if \(!isAdmin\(req\)\)/,
      route,
    );
  // Writing your own backup is open, reading one is not.
  assert.match(
    read("../app/api/storeChat/route.ts"),
    /GET\(req: NextRequest\) \{\s+if \(!isAdmin\(req\)\)/,
  );
});
