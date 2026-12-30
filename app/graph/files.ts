import type { Quad, Term } from "n3";
import {
  apply,
  empty,
  nameOf,
  type Say,
  type Step,
  type Thing,
  type World,
} from "./model";

const RDF = "http://www.w3.org/1999/02/22-rdf-syntax-ns#";
const RDFS = "http://www.w3.org/2000/01/rdf-schema#";
const PIC = "http://xmlns.com/foaf/0.1/depiction";
/** Best name first. */
const NAMES = [
  `${RDFS}label`,
  "http://www.w3.org/2004/02/skos/core#prefLabel",
  "http://xmlns.com/foaf/0.1/name",
  "https://schema.org/name",
  "http://schema.org/name",
  "http://purl.org/dc/terms/title",
  "http://purl.org/dc/elements/1.1/title",
];
/** Our own remark at the end of a file. To everybody else it is a comment. */
const VIEW = "#view ";

/**
 * Nameless things are only unique within their file, so each file gets its own
 * tag. One that is tagged already keeps it, and a file you saved merges with
 * itself again.
 */
const idIn = (tag: string) => (t: Term) => {
  if (t.termType !== "BlankNode") return t.value;
  const name = t.value.replace(/^b\d+_/, "");
  return `_:${/^t[a-z0-9]{5}\./.test(name) ? "" : tag}${name}`;
};

/** Reads Turtle, TriG, N-Triples or N-Quads. */
export async function readRdf(text: string, name: string): Promise<Step[]> {
  const { Parser } = await import("n3");
  const quads: Quad[] = new Parser().parse(text);
  const idOf = idIn(
    `t${Math.random().toString(36).slice(2).padEnd(5, "0").slice(0, 5)}.`,
  );
  const things = new Map<string, Thing>();
  const rank = new Map<string, number>();
  const says: Say[] = [];
  const meet = (id: string) => {
    let t = things.get(id);
    if (!t) things.set(id, (t = { id, label: nameOf(id), kind: "Thing" }));
    return t;
  };
  const kinds = new Map<string, string>();
  for (const { subject, predicate, object } of quads) {
    const s = idOf(subject);
    const p = predicate.value;
    const at = NAMES.indexOf(p);
    if (p === `${RDF}type`) {
      meet(s);
      // The first kind that says more than "a thing" wins.
      if (!kinds.has(s) && !/#(Thing|NamedIndividual)$/.test(object.value))
        kinds.set(s, object.value);
    } else if (at >= 0 && object.termType === "Literal") {
      const language = object.language;
      const worth = at * 2 + (language && !language.startsWith("en") ? 1 : 0);
      const t = meet(s);
      if (worth < (rank.get(s) ?? Infinity)) {
        rank.set(s, worth);
        t.label = object.value;
      }
    } else if (p === PIC && object.value.startsWith("data:image/"))
      meet(s).pic = object.value;
    else if (object.termType === "Literal") {
      meet(s);
      says.push({ s, p, o: object.value, words: true });
    } else {
      meet(s);
      meet(idOf(object));
      says.push({ s, p, o: idOf(object) });
    }
  }
  kinds.forEach((kind, id) => {
    meet(id).kind = things.get(kind)?.label ?? nameOf(kind);
  });
  // A bare blank is nobody you could talk about by name.
  things.forEach((t) => {
    if (t.id.startsWith("_:") && !rank.has(t.id))
      t.label = t.kind === "Thing" ? "unnamed" : `a ${t.kind.toLowerCase()}`;
  });

  const steps: Step[] = [
    { do: "read", name, things: Array.from(things.values()), says },
  ];
  const view = text.split("\n").find((l) => l.startsWith(VIEW));
  if (view) steps.push(...readView(view.slice(VIEW.length), things));
  if (steps.length === 1) {
    // An empty middle tells nothing. Begin with whoever knows the most others.
    const knows = new Map<string, Set<string>>();
    const know = (a: string, b: string) =>
      knows.set(a, (knows.get(a) ?? new Set()).add(b));
    says.forEach((t) => {
      if (t.words || t.s === t.o) return;
      know(t.s, t.o);
      know(t.o, t.s);
    });
    const ranked = Array.from(
      knows,
      ([id, all]) => [id, all.size] as const,
    ).sort((a, b) => b[1] - a[1]);
    // A whole page of names is the best beginning, a thousand is a wall. In a
    // file about one person, that person comes first all the same.
    const some = ranked.find(([, n]) => n <= 60);
    const id =
      (some && some[1] >= 5
        ? some
        : (ranked.find(([, n]) => n <= 600) ?? some))?.[0] ??
      things.keys().next().value;
    if (id) steps.push({ do: "activate", id });
  }
  return steps;
}

/** Only steps we know, about things in this very file. */
function readView(json: string, things: Map<string, Thing>): Step[] {
  try {
    const steps: unknown = JSON.parse(json);
    return Array.isArray(steps)
      ? steps.filter(
          (s) =>
            s &&
            things.has(s.id) &&
            (["activate", "shelve", "discard"].includes(s.do) ||
              (s.do === "pin" && Number.isFinite(s.x) && Number.isFinite(s.y))),
        )
      : [];
  } catch {
    return [];
  }
}

const quote = (s: string) =>
  JSON.stringify(s).replace(
    /[\u007f-\u009f]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
const iri = (id: string) =>
  id.startsWith("_:")
    ? id
    : `<${id.replace(/[\u0000-\u0020<>"{}|^`\\]/g, (c) => encodeURIComponent(c))}>`;

/** Writes a Turtle file that any RDF tool can read, HuViz too. */
export function writeTurtle(w: World) {
  const lines = [
    `@prefix rdfs: <${RDFS}> .`,
    "@prefix kind: <https://www.actinlove.com/graph/kind#> .",
    "",
  ];
  w.things.forEach((t) => {
    lines.push(`${iri(t.id)} rdfs:label ${quote(t.label)} .`);
    if (t.kind !== "Thing")
      lines.push(
        `${iri(t.id)} a ${iri(`https://www.actinlove.com/graph/kind#${encodeURIComponent(t.kind.replace(/ /g, "_"))}`)} .`,
      );
    if (t.pic) lines.push(`${iri(t.id)} <${PIC}> ${iri(t.pic)} .`);
  });
  lines.push("");
  w.says.forEach((t) =>
    lines.push(`${iri(t.s)} ${iri(t.p)} ${t.words ? quote(t.o) : iri(t.o)} .`),
  );
  const view: Step[] = [];
  w.active.forEach((id) => view.push({ do: "activate", id }));
  w.resting.forEach((id) => view.push({ do: "shelve", id }));
  w.discarded.forEach((id) => view.push({ do: "discard", id }));
  w.pins.forEach((at, id) => view.push({ do: "pin", id, ...at }));
  lines.push("", VIEW + JSON.stringify(view), "");
  return lines.join("\n");
}

// ── A whole graph inside a link ────────────────────────────────────────────
// It sits behind the #, which browsers never send to any server.

const through = async (data: BlobPart, by: any) =>
  new Uint8Array(
    await new Response(new Blob([data]).stream().pipeThrough(by)).arrayBuffer(),
  );

export async function pack(steps: Step[]) {
  const bytes = await through(
    JSON.stringify(steps),
    new CompressionStream("deflate-raw"),
  );
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export async function unpack(code: string): Promise<Step[]> {
  const raw = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = await through(
    Uint8Array.from(raw, (c) => c.charCodeAt(0)),
    new DecompressionStream("deflate-raw"),
  );
  return checked(JSON.parse(new TextDecoder().decode(bytes)));
}

const text = (x: unknown): x is string => typeof x === "string";
const isThing = (t: any): t is Thing =>
  t &&
  text(t.id) &&
  text(t.label) &&
  text(t.kind) &&
  (t.pic === undefined || (text(t.pic) && t.pic.startsWith("data:image/")));
const isSay = (t: any): t is Say => t && text(t.s) && text(t.p) && text(t.o);
const list = <T>(x: any, is: (y: any) => y is T): x is T[] =>
  Array.isArray(x) && x.every(is);

/** Links and storage can hold anything. Only real steps get in. */
export function checked(x: unknown): Step[] {
  if (!Array.isArray(x)) throw new Error("not a graph");
  const good = (s: any) => {
    switch (s?.do) {
      case "read":
        return text(s.name) && list(s.things, isThing) && list(s.says, isSay);
      case "say":
      case "unsay":
        return isSay(s.say);
      case "thing":
        return isThing(s.thing);
      case "pin":
        return text(s.id) && Number.isFinite(s.x) && Number.isFinite(s.y);
      case "activate":
      case "shelve":
      case "discard":
      case "unpin":
        return text(s.id);
      default:
        return false;
    }
  };
  if (!x.every(good)) throw new Error("not a graph");
  const steps = x as Step[];
  steps.reduce(apply, empty());
  return steps;
}
