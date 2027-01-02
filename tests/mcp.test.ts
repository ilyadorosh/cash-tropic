import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { POST } from "../app/api/mcp/route";
import { between, everywhere, linkTo, placeOf } from "../app/earth/places";

const ask = async (body: unknown) =>
  POST(
    new NextRequest("https://example.com/api/mcp", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
const rpc = async (method: string, params?: object) =>
  (await ask({ jsonrpc: "2.0", id: 1, method, params })).json();
const use = async (name: string, args = {}) =>
  (await rpc("tools/call", { name, arguments: args })).result;

test("every place has its own name, and its link finds it again", () => {
  const all = everywhere();
  assert.equal(new Set(all.map((p) => p.id)).size, all.length);
  for (const p of all) {
    const to = new URL(`https://example.com${linkTo(p)}`).searchParams;
    assert.deepEqual(placeOf(to.get("to")!), p);
  }
  for (const name of ["Fürth", "fuerth", "Aufseßplatz", "BERLIN", "Kraftshof"])
    assert.ok(placeOf(name), name);
  assert.deepEqual(
    [placeOf("1470,-1600")?.x, placeOf("1470,-1600")?.z],
    [1470, -1600],
  );
  for (const bad of ["", "nowhere", "999999,0", "1e9,2", "<b>"])
    assert.equal(placeOf(bad), null, bad);
});

test("there is a road from town to Berlin", () => {
  const way = between(placeOf("town")!, placeOf("berlin")!)!;
  assert.ok(way.km > 4 && way.km < 12, `${way.km}`);
  assert.ok(way.roads.includes("A 73"), way.roads.join());
});

test("an assistant says hello, sees the tools and uses them", async () => {
  const hello = await rpc("initialize", { protocolVersion: "2025-06-18" });
  assert.equal(hello.result.protocolVersion, "2025-06-18");
  const note = { jsonrpc: "2.0", method: "notifications/initialized" };
  assert.equal((await ask(note)).status, 202);
  const { tools } = (await rpc("tools/list")).result;
  assert.ok(tools.every((t: any) => t.annotations.readOnlyHint));
  const link = await use("link_to_place", { place: "Erlangen" });
  assert.match(link.content[0].text, /https:\/\/example\.com.*to=erlangen$/);
  const cities = JSON.parse(
    (await use("list_places", { kind: "city" })).content[0].text,
  );
  assert.equal(cities.length, 7);
});

test("nonsense gets an answer, and no crash", async () => {
  assert.equal((await ask("{")).status, 400);
  assert.equal((await ask([])).status, 400);
  assert.equal((await ask("null")).status, 400);
  assert.equal((await ask("x".repeat(30_000))).status, 413);
  assert.equal((await rpc("nothing")).error.code, -32601);
  assert.equal((await rpc("tools/call", { name: "x" })).error.code, -32602);
  for (const place of [5, null, {}, "atlantis"])
    assert.ok((await use("link_to_place", { place })).isError);
});
