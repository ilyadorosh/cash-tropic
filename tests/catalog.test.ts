import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { CATALOG } from "../app/play/catalog";

test("every catalog entry points at a page or file that exists", () => {
  const hrefs = CATALOG.flatMap((s) => s.items.map((i) => i.href));
  assert.equal(new Set(hrefs).size, hrefs.length, "duplicate links");
  for (const href of hrefs) {
    const path = href.split("?")[0];
    const target = path.endsWith(".html")
      ? `public${path}`
      : `app${path}/page.tsx`;
    assert.ok(existsSync(target), `${href} -> ${target}`);
  }
});
