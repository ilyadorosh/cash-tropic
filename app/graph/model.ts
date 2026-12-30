/**
 * A graph of things, kept as the list of steps that made it. Undo drops the
 * last step, saving writes the list down, and replay walks through it.
 *
 * The sets and verbs (activate, shelve, discard, pin) follow HuViz, by Shawn
 * Murphy and contributors: https://github.com/smurp/huviz. The code is new.
 */
export interface Thing {
  id: string;
  label: string;
  kind: string;
  /** A small picture, as a data address. */
  pic?: string;
}
/** Somebody, does something, to something. */
export interface Say {
  s: string;
  p: string;
  o: string;
  /** o is plain words, not a thing. */
  words?: boolean;
}
export type Verb = "activate" | "shelve" | "discard" | "unpin";
export type Step =
  | { do: "read"; name: string; things: Thing[]; says: Say[] }
  | { do: "say"; say: Say }
  | { do: "unsay"; say: Say }
  | { do: "thing"; thing: Thing }
  | { do: "pin"; id: string; x: number; y: number }
  | { do: Verb; id: string };

export interface World {
  things: Map<string, Thing>;
  says: Map<string, Say>;
  /** Put into the graph by hand. Their neighbours come along. */
  active: Set<string>;
  /** On the shelf, and staying there until you take them down. */
  resting: Set<string>;
  discarded: Set<string>;
  /** Fixed places, with the shelf at distance 1. */
  pins: Map<string, { x: number; y: number }>;
}

export const sayKey = (t: Say) =>
  JSON.stringify([t.s, t.p, t.o, t.words ? 1 : 0]);

/** The readable end of an address: `…#sisterOf` becomes "sister of". */
export function nameOf(id: string) {
  const end =
    id
      .replace(/[/#]+$/, "")
      .split(/[/#]/)
      .pop() || id;
  let text = end;
  try {
    text = decodeURIComponent(end);
  } catch {
    // Not an encoded address after all.
  }
  return text
    .replace(/[_-]+/g, " ")
    .replace(
      /([a-z])([A-Z])/g,
      (_, a: string, b: string) => `${a} ${b.toLowerCase()}`,
    )
    .trim();
}

export const empty = (): World => ({
  things: new Map(),
  says: new Map(),
  active: new Set(),
  resting: new Set(),
  discarded: new Set(),
  pins: new Map(),
});

function meet(w: World, id: string) {
  if (!w.things.has(id))
    w.things.set(id, { id, label: nameOf(id), kind: "Thing" });
}
function say(w: World, t: Say) {
  meet(w, t.s);
  if (!t.words) meet(w, t.o);
  w.says.set(sayKey(t), t);
}

/** Changes the world by one step. */
export function apply(w: World, step: Step) {
  switch (step.do) {
    case "read":
      step.things.forEach((t) => w.things.set(t.id, t));
      step.says.forEach((t) => say(w, t));
      break;
    case "say":
      say(w, step.say);
      break;
    case "unsay":
      w.says.delete(sayKey(step.say));
      break;
    case "thing":
      w.things.set(step.thing.id, step.thing);
      break;
    case "pin":
      w.pins.set(step.id, { x: step.x, y: step.y });
      break;
    case "unpin":
      w.pins.delete(step.id);
      break;
    case "activate":
      w.active.add(step.id);
      w.resting.delete(step.id);
      w.discarded.delete(step.id);
      break;
    case "shelve":
    case "discard":
      w.active.delete(step.id);
      w.pins.delete(step.id);
      w.resting.delete(step.id);
      w.discarded.delete(step.id);
      (step.do === "shelve" ? w.resting : w.discarded).add(step.id);
      break;
  }
  return w;
}
export const play = (steps: Step[]) => steps.reduce(apply, empty());

/** Moving the same pin twice in a row is one move. */
export function add(steps: Step[], step: Step): Step[] {
  const last = steps[steps.length - 1];
  const again = last?.do === "pin" && step.do === "pin" && last.id === step.id;
  return [...(again ? steps.slice(0, -1) : steps), step];
}

export interface Scene {
  /** In the middle: the active ones, and whoever they bring along. */
  graphed: Set<string>;
  shelf: string[];
  links: Say[];
}
/** What is to be seen where. */
export function scene(w: World): Scene {
  const graphed = new Set<string>(w.active);
  const links: Say[] = [];
  const out = (id: string) => w.resting.has(id) || w.discarded.has(id);
  w.says.forEach((t) => {
    if (t.words || out(t.s) || out(t.o)) return;
    if (!w.active.has(t.s) && !w.active.has(t.o)) return;
    graphed.add(t.s);
    graphed.add(t.o);
    links.push(t);
  });
  const shelf = Array.from(w.things.values())
    .filter((t) => !graphed.has(t.id) && !w.discarded.has(t.id))
    .sort(
      (a, b) =>
        a.kind.localeCompare(b.kind) ||
        a.label.localeCompare(b.label) ||
        a.id.localeCompare(b.id),
    )
    .map((t) => t.id);
  return { graphed, shelf, links };
}

export const HOME = "https://www.actinlove.com/graph#";
/** An address for something you just named. */
export function idFor(label: string, taken: Map<string, unknown>) {
  const base =
    HOME +
    (encodeURIComponent(
      label.trim().toLowerCase().replace(/\s+/g, "-").slice(0, 60),
    ).replace(/[()'*!~]/g, "") || "thing");
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

const same = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();
export const find = (w: World, label: string) =>
  Array.from(w.things.values()).find((t) => same(t.label, label));
/** The address of a relation, reusing one that reads the same. */
export function relation(w: World, words: string) {
  const known = Array.from(w.says.values()).find((t) =>
    same(nameOf(t.p), words),
  );
  return (
    known?.p ??
    HOME + encodeURIComponent(words.trim().toLowerCase().replace(/\s+/g, "_"))
  );
}

/**
 * What typed or dropped words mean. "Moodie > sister of > Traill" is a
 * sentence, every other line is the name of a thing.
 */
export function understand(text: string, w: World): Step[] {
  const next = play([]);
  w.things.forEach((t, id) => next.things.set(id, t));
  w.says.forEach((t, k) => next.says.set(k, t));
  const steps: Step[] = [];
  const act = (step: Step) => {
    steps.push(step);
    apply(next, step);
  };
  const thing = (label: string) => {
    const known = find(next, label);
    if (known) return known.id;
    const id = idFor(label, next.things);
    act({ do: "thing", thing: { id, label: label.trim(), kind: "Thing" } });
    return id;
  };
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    const parts = line.split(/\s*(?:->|→|>|\t|;)\s*/).filter(Boolean);
    if (parts.length === 3) {
      const [s, p, o] = parts;
      const from = thing(s);
      const to = thing(o);
      act({ do: "say", say: { s: from, p: relation(next, p), o: to } });
      act({ do: "activate", id: from });
    } else act({ do: "activate", id: thing(line.trim().slice(0, 200)) });
  }
  return steps;
}
