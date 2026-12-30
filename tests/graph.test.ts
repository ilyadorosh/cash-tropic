import assert from "node:assert/strict";
import test from "node:test";
import {
  checked,
  pack,
  readRdf,
  unpack,
  writeTurtle,
} from "../app/graph/files";
import {
  add,
  apply,
  find,
  HOME,
  nameOf,
  play,
  scene,
  type Step,
  understand,
} from "../app/graph/model";
import { SAMPLE } from "../app/graph/sample";

const at = (key: string) => HOME + key;

test("an active thing brings its neighbours, the others wait on the shelf", () => {
  const w = play(SAMPLE);
  const { graphed, shelf, links } = scene(w);
  assert.ok(graphed.has(at("moodie")) && graphed.has(at("journals")));
  assert.ok(links.some((t) => t.p === at("speaks_as")));
  assert.ok(shelf.includes(at("munro")));
  assert.equal(graphed.size + shelf.length, w.things.size);
  // Nobody in the sample is mentioned without being introduced.
  w.things.forEach((t) => assert.notEqual(t.kind, "Thing", t.id));
});

test("shelved and discarded things are not pulled back in", () => {
  for (const verb of ["shelve", "discard"] as const) {
    const w = play([...SAMPLE, { do: verb, id: at("journals") }]);
    assert.ok(!scene(w).graphed.has(at("journals")));
    assert.equal(scene(w).shelf.includes(at("journals")), verb === "shelve");
    const back = play([
      ...SAMPLE,
      { do: verb, id: at("journals") },
      { do: "activate", id: at("journals") },
    ]);
    assert.ok(scene(back).graphed.has(at("journals")));
  }
});

test("typed words become things and sentences", () => {
  const w = play(SAMPLE);
  const steps = understand(
    "Alice Munro > friend of > Margaret Atwood\nHuViz -> draws → Graphs\nJust a note",
    w,
  );
  const now = play([...SAMPLE, ...steps]);
  // It knows both writers already.
  assert.equal(now.things.size, w.things.size + 3);
  assert.ok(
    Array.from(now.says.values()).some(
      (t) =>
        t.s === at("munro") &&
        nameOf(t.p) === "friend of" &&
        t.o === at("atwood"),
    ),
  );
  assert.ok(now.active.has(find(now, "Just a note")!.id));
  // A relation that reads the same is the same.
  const again = understand("HuViz > wrote > Graphs", now);
  assert.ok(again.some((s) => s.do === "say" && s.say.p === at("wrote")));
});

test("a file comes back exactly as it left, view and all", async () => {
  const steps: Step[] = [
    ...SAMPLE,
    { do: "pin", id: at("atwood"), x: 0.25, y: -0.5 },
    { do: "discard", id: at("king") },
    {
      do: "thing",
      thing: {
        id: at("odd"),
        label: 'Says "hi" \\ in\ntwo lines, Київ',
        kind: "Odd Thing",
        pic: "data:image/png;base64,iVBORw0KGgo=",
      },
    },
    {
      do: "say",
      say: { s: at("odd"), p: at("note"), o: 'a "word"', words: true },
    },
  ];
  const w = play(steps);
  const back = play(await readRdf(writeTurtle(w), "x"));
  assert.deepEqual(Array.from(back.things).sort(), Array.from(w.things).sort());
  assert.deepEqual(Array.from(back.says).sort(), Array.from(w.says).sort());
  assert.deepEqual(back.active, w.active);
  assert.deepEqual(back.discarded, w.discarded);
  assert.deepEqual(back.pins, w.pins);
});

test("other people's Turtle, TriG and N-Quads are understood", async () => {
  const w = play(
    await readRdf(
      `@prefix : <http://example.org/> . @prefix foaf: <http://xmlns.com/foaf/0.1/> .
       @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
       :g { :ada a foaf:Person ; rdfs:label "Ada"@en, "Ада"@uk ; :worksWith [ a :Machine ] ; :born 1815 . }`,
      "a.trig",
    ),
  );
  const ada = w.things.get("http://example.org/ada")!;
  assert.deepEqual([ada.label, ada.kind], ["Ada", "Person"]);
  const said = Array.from(w.says.values()).map((t) => nameOf(t.p));
  assert.deepEqual(said.sort(), ["born", "works with"]);
  assert.ok(Array.from(w.things.values()).some((t) => t.label === "a machine"));
});

test("nameless things keep their place, and two files never share one", async () => {
  const file =
    "<http://e.org/a> <http://e.org/has> _:x . _:x <http://e.org/of> [] .";
  const first = await readRdf(file, "a");
  const w = play(first);
  const blank = Array.from(w.things.keys()).find((id) => id.startsWith("_:"))!;
  apply(w, { do: "pin", id: blank, x: 0.1, y: 0.2 });
  const back = play(await readRdf(writeTurtle(w), "b"));
  assert.deepEqual(back.pins, w.pins);
  assert.deepEqual(
    Array.from(back.says.keys()).sort(),
    Array.from(w.says.keys()).sort(),
  );
  // The same words in another file are about somebody else.
  assert.equal(play([...first, ...(await readRdf(file, "c"))]).things.size, 5);
  assert.equal(w.active.size, 1);
});

test("a graph fits into a link, and a broken link does no harm", async () => {
  const code = await pack(SAMPLE);
  assert.match(code, /^[\w-]+$/);
  assert.ok(code.length < 2000, `${code.length} letters`);
  assert.deepEqual(await unpack(code), SAMPLE);
  await assert.rejects(unpack("rubbish"));
  assert.throws(() => checked([{ do: "explode", id: "x" }]));
  assert.throws(() =>
    checked([
      {
        do: "thing",
        thing: {
          id: "a",
          label: "b",
          kind: "c",
          pic: "https://spy.example/x.png",
        },
      },
    ]),
  );
});

test("dragging a pin about is one step to undo", () => {
  let steps = add(SAMPLE, { do: "pin", id: at("moodie"), x: 0, y: 0 });
  steps = add(steps, { do: "pin", id: at("moodie"), x: 0.5, y: 0 });
  assert.equal(steps.length, SAMPLE.length + 1);
});
