"use client";

import Link from "next/link";
import {
  type DragEvent,
  type FormEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Looks } from "@/app/looks/Looks";
import { pack, readRdf, unpack, writeTurtle } from "./files";
import styles from "./graph.module.scss";
import { drop, keep, kept, type Kept } from "./keep";
import {
  add,
  apply,
  find,
  idFor,
  nameOf,
  play,
  relation,
  scene,
  type Step,
  understand,
  type World,
} from "./model";
import { SAMPLE } from "./sample";
import { createStage, hueOf, type Look, type Stage } from "./stage";

/** Chat apps and mail cut longer links in half. */
const LONGEST = 8000;
const fresh = () => Math.random().toString(36).slice(2, 10);
const isRdf = (f: File) => /\.(ttl|trig|nt|nq|n3|turtle)$/i.test(f.name);

function readLook(el: HTMLElement): Look {
  const css = getComputedStyle(el);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const ground = v("--ui-floor");
  const hex =
    ground.length === 4 ? ground.replace(/[^#]/g, (c) => c + c) : ground;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return {
    ink: v("--ui-ink"),
    soft: v("--ui-soft"),
    ground,
    accent: v("--ui-link"),
    font: css.fontFamily,
    dark: r * 0.3 + g * 0.6 + b * 0.1 < 128,
  };
}

/** A picture small enough to travel inside the graph. */
async function shrink(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 128 / Math.min(bitmap.width, bitmap.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bitmap.width * scale);
  c.height = Math.round(bitmap.height * scale);
  c.getContext("2d")!.drawImage(bitmap, 0, 0, c.width, c.height);
  bitmap.close();
  return c.toDataURL("image/webp", 0.8);
}

export default function Graph({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const bin = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const stage = useRef<Stage | null>(null);
  const world = useRef<World>(play([]));
  const past = useRef<Step[][]>([]);
  const film = useRef<ReturnType<typeof setTimeout>>();

  const [all, setAll] = useState<Kept[]>([]);
  const [now, setNow] = useState<Kept | null>(null);
  const [saved, setSaved] = useState<"yes" | "busy" | "no">("yes");
  const [selected, setSelected] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [text, setText] = useState("");
  const [ask, setAsk] = useState<{
    from: string;
    to: string | null;
    x: number;
    y: number;
  } | null>(null);
  const [over, setOver] = useState<"stage" | "list" | null>(null);
  const [overBin, setOverBin] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [dark, setDark] = useState(false);
  const live = useRef<Kept | null>(null);

  /** Shows a graph from the start. */
  const show = useCallback((g: Kept) => {
    live.current = g;
    past.current = [];
    world.current = play(g.steps);
    setNow(g);
    setSelected(null);
    setAsk(null);
    stage.current?.select(null);
    stage.current?.show(world.current);
  }, []);

  /** One thing you did, however many steps it takes. */
  const act = useCallback((steps: Step[]) => {
    const g = live.current;
    if (!g || !steps.length) return;
    past.current.push(g.steps);
    steps.forEach((s) => apply(world.current, s));
    const next = { ...g, steps: steps.reduce(add, g.steps), at: Date.now() };
    live.current = next;
    setNow(next);
    stage.current?.show(world.current);
  }, []);

  const undo = useCallback(() => {
    const g = live.current;
    if (!g) return;
    // After a reload the list itself remembers. The first step is the graph.
    const steps =
      past.current.pop() ?? (g.steps.length > 1 ? g.steps.slice(0, -1) : null);
    if (!steps) return;
    const next = { ...g, steps, at: Date.now() };
    live.current = next;
    world.current = play(steps);
    setNow(next);
    setAsk(null);
    setSelected((id) => (id && world.current.things.has(id) ? id : null));
    stage.current?.show(world.current);
  }, []);

  // ── The stage, and what was kept ─────────────────────────────────────────
  useEffect(() => {
    const el = root.current!;
    const s = createStage(canvas.current!, {
      onSelect: (id) => {
        setSelected(id);
        setAsk(null);
      },
      onStep: (step) => act([step]),
      onLine: (from, to, x, y) => setAsk({ from, to, x, y }),
      isBin: (x, y) => {
        const b = bin.current!.getBoundingClientRect();
        return (
          x > b.left - 8 && x < b.right + 8 && y > b.top - 8 && y < b.bottom + 8
        );
      },
      onOverBin: setOverBin,
    });
    stage.current = s;
    if (process.env.NODE_ENV !== "production") (window as any).__graph = s;
    const dress = () => {
      const look = readLook(el);
      setDark(look.dark);
      s.dress(look);
    };
    dress();
    const eye = new MutationObserver(dress);
    eye.observe(document.documentElement, { attributeFilter: ["data-look"] });
    let gone = false;
    (async () => {
      let list: Kept[] = [];
      try {
        list = await kept();
      } catch {
        setSaved("no");
      }
      const code = location.hash.match(/^#g=([\w-]+)$/)?.[1];
      let first: Kept | undefined;
      if (code) {
        try {
          const { name, steps } = await unpackNamed(code);
          first = { id: fresh(), name, steps, at: Date.now() };
          setSaid(`“${name}” came with the link. It is your own copy now.`);
          history.replaceState(null, "", location.pathname);
        } catch {
          setSaid("This link is damaged. Ask for it again, or for the file.");
        }
      }
      first ??= list[0] ?? {
        id: fresh(),
        name: "Canadian writers",
        steps: SAMPLE,
        at: Date.now(),
      };
      if (gone) return;
      setAll([first, ...list.filter((g) => g.id !== first!.id)]);
      show(first);
    })();
    return () => {
      gone = true;
      clearTimeout(film.current);
      eye.disconnect();
      s.free();
      stage.current = null;
    };
  }, [act, show]);

  // Every change is written down, a moment after you made it.
  useEffect(() => {
    if (!now) return;
    setAll((list) => list.map((g) => (g.id === now.id ? now : g)));
    setSaved((s) => (s === "no" ? s : "busy"));
    let done = false;
    const write = () => {
      if (done) return;
      done = true;
      keep(now).then(
        () => live.current === now && setSaved("yes"),
        () => setSaved("no"),
      );
    };
    const later = setTimeout(write, 250);
    // Closing the tab is no reason to lose the last move.
    window.addEventListener("pagehide", write);
    return () => {
      clearTimeout(later);
      window.removeEventListener("pagehide", write);
      if (live.current?.id !== now.id) write();
    };
  }, [now]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select")) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo();
      } else if (e.key === "Escape") setAsk(null);
      else if ((e.key === "Delete" || e.key === "Backspace") && selected) {
        act([{ do: "discard", id: selected }]);
        setSelected(null);
        stage.current?.select(null);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [act, selected, undo]);

  useEffect(() => {
    if (!said) return;
    const t = setTimeout(() => setSaid(""), 7000);
    return () => clearTimeout(t);
  }, [said]);

  // ── Things arriving ──────────────────────────────────────────────────────
  const start = (name: string, steps: Step[]) => {
    const g = { id: fresh(), name, steps, at: Date.now() };
    setAll((list) => [g, ...list]);
    show(g);
  };

  /** Files, pictures, addresses and words, dropped or chosen. */
  async function take(
    data: { files: File[]; text: string },
    asNew: boolean,
    at?: { x: number; y: number },
  ) {
    const place = at && stage.current?.place(at.x, at.y);
    const onto = at && stage.current?.at(at.x, at.y);
    let into = asNew;
    const put = (name: string, steps: Step[]) => {
      if (into) start(name, steps);
      else act(steps);
      into = false;
    };
    for (const f of data.files) {
      const name = f.name.replace(/\.[^.]+$/, "");
      try {
        if (isRdf(f)) {
          const steps = await readRdf(await f.text(), name);
          const read = steps[0].do === "read" ? steps[0] : null;
          put(name, steps);
          setSaid(
            `${read?.things.length ?? 0} things and ${read?.says.length ?? 0} statements from ${f.name}.`,
          );
        } else if (f.type.startsWith("image/")) {
          const pic = await shrink(f);
          const known =
            !into && onto ? world.current.things.get(onto) : undefined;
          if (known) act([{ do: "thing", thing: { ...known, pic } }]);
          else {
            const id = idFor(name, into ? new Map() : world.current.things);
            put(name, [
              {
                do: "thing",
                thing: { id, label: nameOf(name), kind: "Picture", pic },
              },
              { do: "activate", id },
              ...(place ? [{ do: "pin" as const, id, ...place }] : []),
            ]);
          }
        } else
          setSaid(
            `${f.name} is neither a picture nor a graph file (.ttl, .trig, .nt, .nq).`,
          );
      } catch (e) {
        const why = e instanceof Error ? e.message : "";
        setSaid(`${f.name} can't be read. ${why}`.trim());
      }
    }
    if (data.files.length || !data.text.trim()) return;
    const words = data.text.trim().slice(0, 20000);
    if (/^https?:\/\/\S+$/.test(words)) {
      const label = nameOf(words) || words;
      put(label, [
        ...(!into && world.current.things.has(words)
          ? []
          : [
              {
                do: "thing" as const,
                thing: { id: words, label, kind: "Link" },
              },
            ]),
        { do: "activate", id: words },
        ...(place ? [{ do: "pin" as const, id: words, ...place }] : []),
      ]);
    } else
      put(
        words.split("\n")[0].slice(0, 40),
        understand(words, into ? play([]) : world.current),
      );
  }
  const onDrop = (e: DragEvent, asNew: boolean) => {
    e.preventDefault();
    e.stopPropagation();
    setOver(null);
    const link = e.dataTransfer.getData("text/uri-list").split("\n")[0].trim();
    void take(
      {
        files: Array.from(e.dataTransfer.files),
        text: link || e.dataTransfer.getData("text/plain"),
      },
      asNew,
      { x: e.clientX, y: e.clientY },
    );
  };
  const onOver = (e: DragEvent, where: "stage" | "list") => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "copy";
    setOver(where);
  };

  const typed = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    void take({ files: [], text }, false);
    const w = world.current;
    const id = find(w, text.split(/\s*(?:->|→|>)\s*/)[0])?.id;
    if (id) {
      setSelected(id);
      stage.current?.select(id);
    }
    setText("");
  };

  // ── Leaving with it ──────────────────────────────────────────────────────
  const save = () => {
    if (!now) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([writeTurtle(world.current)], { type: "text/turtle" }),
    );
    a.download = `${now.name.replace(/[^\p{L}\p{N} _-]+/gu, "").trim() || "graph"}.ttl`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    setSaid(`Saved as ${a.download}. HuViz and other RDF tools can open it.`);
  };
  const share = async () => {
    if (!now) return;
    const code = await pack([
      { do: "read", name: now.name, things: [], says: [] },
      ...now.steps,
    ]);
    const url = `${location.origin}${location.pathname}#g=${code}`;
    if (url.length > LONGEST)
      return setSaid(
        "This graph is too big for a link. Save the file instead.",
      );
    try {
      await navigator.clipboard.writeText(url);
      setSaid("Link copied. The whole graph is inside the link itself.");
    } catch {
      window.prompt("The link with your graph", url);
    }
  };
  const replay = () => {
    clearTimeout(film.current);
    const steps = live.current?.steps ?? [];
    const w = play(steps.slice(0, 1));
    let i = 1;
    setPlaying(true);
    setSelected(null);
    stage.current?.select(null);
    // Seven hundred milliseconds a step, but never a whole evening.
    const pace = Math.min(700, 15_000 / steps.length);
    const next = () => {
      const step = steps[i++];
      // While it plays, you may already have changed something.
      if (!step || live.current?.steps !== steps) {
        setPlaying(false);
        stage.current?.show(world.current);
        return;
      }
      apply(w, step);
      stage.current?.show(w);
      film.current = setTimeout(next, pace);
    };
    stage.current?.show(w);
    film.current = setTimeout(next, pace);
  };

  const w = world.current;
  const kinds: string[] = [];
  const count = new Map<string, number>();
  w.things.forEach((t) => {
    if (!count.has(t.kind)) kinds.push(t.kind);
    count.set(t.kind, (count.get(t.kind) ?? 0) + 1);
  });
  const one = selected ? w.things.get(selected) : undefined;
  const lost = Array.from(w.discarded).filter((id) => w.things.has(id));
  const relations = new Set<string>();
  if (ask) w.says.forEach((t) => relations.add(nameOf(t.p)));
  const wanted = text.trim().toLowerCase();
  const hints: string[] = [];
  if (wanted.length > 1 && !/>|→/.test(text))
    w.things.forEach((t) => {
      if (hints.length < 8 && t.label.toLowerCase().includes(wanted))
        hints.push(t.label);
    });

  return (
    <div className={`ui ${styles.root}`} ref={root}>
      <nav className={`ui-bar ${styles.bar}`}>
        <Link href="/world">Island</Link>
        <h1>{title}</h1>
        <Looks />
      </nav>

      <section
        className={styles.stage}
        data-over={over === "stage" || undefined}
        onDragOver={(e) => onOver(e, "stage")}
        onDragLeave={() => setOver(null)}
        onDrop={(e) => onDrop(e, false)}
        aria-label="The graph"
      >
        <canvas ref={canvas} />
        <div className={styles.left}>
          {children}
          <ul className={styles.kinds} aria-label="Kinds">
            {kinds.slice(0, 7).map((k) => (
              <li key={k}>
                <i style={{ background: hueOf(kinds, k, dark) }} />
                {k} <span>{count.get(k)}</span>
              </li>
            ))}
          </ul>
        </div>

        <div
          ref={bin}
          className={styles.bin}
          data-over={overBin || undefined}
          data-full={lost.length > 0 || undefined}
        >
          <span>Discard{lost.length > 0 && <b> {lost.length}</b>}</span>
          {lost.length > 0 && (
            <button
              type="button"
              className="ui-link"
              onClick={() => act([{ do: "shelve", id: lost[lost.length - 1] }])}
            >
              Take back
            </button>
          )}
        </div>

        {one && !ask && (
          <Card
            key={one.id}
            world={w}
            id={one.id}
            act={act}
            go={(id) => {
              setSelected(id);
              stage.current?.select(id);
              if (!scene(w).graphed.has(id)) act([{ do: "activate", id }]);
            }}
            close={() => {
              setSelected(null);
              stage.current?.select(null);
            }}
          />
        )}
        {ask && (
          <Ask
            key={`${ask.from}${ask.to}${ask.x}`}
            ask={ask}
            world={w}
            relations={Array.from(relations)}
            done={(p, name) => {
              if (p && (ask.to || name)) {
                const steps: Step[] = [];
                let o = ask.to ?? find(w, name)?.id;
                if (!o) {
                  o = idFor(name, w.things);
                  steps.push({
                    do: "thing",
                    thing: { id: o, label: name.trim(), kind: "Thing" },
                  });
                }
                act([
                  ...steps,
                  { do: "say", say: { s: ask.from, p: relation(w, p), o } },
                  { do: "activate", id: ask.from },
                ]);
              }
              setAsk(null);
            }}
          />
        )}
        <p className={styles.said} role="status" data-on={!!said || undefined}>
          {said}
        </p>
      </section>

      <footer className={styles.foot}>
        <form onSubmit={typed}>
          <input
            className="ui-field"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="A name, or: Ada > knows > Bob"
            aria-label="Add a thing or a sentence"
            list="graph-things"
            autoComplete="off"
            enterKeyHint="done"
          />
          <datalist id="graph-things">
            {hints.map((h) => (
              <option key={h} value={h} />
            ))}
          </datalist>
          <button
            type="submit"
            className="ui-btn ui-go"
            disabled={!text.trim()}
          >
            Add
          </button>
        </form>
        <div
          className={styles.graphs}
          data-over={over === "list" || undefined}
          onDragOver={(e) => onOver(e, "list")}
          onDragLeave={() => setOver(null)}
          onDrop={(e) => onDrop(e, true)}
        >
          <select
            aria-label="Your graphs"
            value={now?.id ?? ""}
            onChange={(e) => {
              const id = e.target.value;
              if (id === "new") return start("Untitled", [NOTHING]);
              if (id === "sample") return start("Canadian writers", SAMPLE);
              if (id === "rename") {
                const name = window.prompt("Name of this graph", now?.name);
                const g = live.current;
                if (name?.trim() && g) {
                  live.current = { ...g, name: name.trim(), at: Date.now() };
                  setNow(live.current);
                }
                return;
              }
              if (id === "remove") {
                const g = live.current;
                if (
                  !g ||
                  !window.confirm(`Remove “${g.name}” from this browser?`)
                )
                  return;
                const rest = all.filter((x) => x.id !== g.id);
                drop(g.id).catch(() => setSaved("no"));
                setAll(rest);
                live.current = null;
                if (rest[0]) show(rest[0]);
                else start("Untitled", [NOTHING]);
                return;
              }
              const g = all.find((x) => x.id === id);
              if (g) show(g);
            }}
          >
            <optgroup label="Your graphs">
              {all.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="More">
              <option value="new">New, empty</option>
              <option value="sample">New, with Canadian writers</option>
              <option value="rename">Rename this one…</option>
              <option value="remove">Remove this one…</option>
            </optgroup>
          </select>
          <span className={styles.saved} data-no={saved === "no" || undefined}>
            {saved === "yes"
              ? "Saved in this browser"
              : saved === "busy"
                ? "Saving…"
                : "Not saved here. Use Save file."}
          </span>
        </div>
        <div className={styles.tools}>
          <button
            type="button"
            className="ui-btn"
            onClick={undo}
            disabled={!now || (!past.current.length && now.steps.length < 2)}
          >
            Undo
          </button>
          <button
            type="button"
            className="ui-btn"
            onClick={replay}
            disabled={playing || !now || now.steps.length < 2}
          >
            Replay
          </button>
          <button
            type="button"
            className="ui-btn"
            onClick={() => picker.current?.click()}
          >
            Open
          </button>
          <button type="button" className="ui-btn" onClick={save}>
            <span>
              Save<span className={styles.wide}> file</span>
            </span>
          </button>
          <button type="button" className="ui-btn" onClick={share}>
            Share
          </button>
          <input
            ref={picker}
            type="file"
            hidden
            multiple
            accept=".ttl,.trig,.nt,.nq,.n3,.turtle,image/*"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              void take({ files, text: "" }, files.some(isRdf));
            }}
          />
        </div>
      </footer>
    </div>
  );
}

const NOTHING: Step = { do: "read", name: "Untitled", things: [], says: [] };

/** The name travels as an empty first step. */
async function unpackNamed(code: string) {
  const [head, ...steps] = await unpack(code);
  if (head?.do !== "read" || !steps.length) throw new Error("not a graph");
  return { name: head.name.slice(0, 80) || "Untitled", steps };
}

function Card({
  world: w,
  id,
  act,
  go,
  close,
}: {
  world: World;
  id: string;
  act(steps: Step[]): void;
  go(id: string): void;
  close(): void;
}) {
  const thing = w.things.get(id)!;
  const [label, setLabel] = useState(thing.label);
  const [kind, setKind] = useState(thing.kind);
  const says = Array.from(w.says.values()).filter(
    (t) => t.s === id || (!t.words && t.o === id),
  );
  const keepIt = () => {
    const next = {
      ...thing,
      label: label.trim() || thing.label,
      kind: kind.trim() || thing.kind,
    };
    if (next.label !== thing.label || next.kind !== thing.kind)
      act([{ do: "thing", thing: next }]);
  };
  const enter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") e.currentTarget.blur();
  };
  const out = w.resting.has(id) || w.discarded.has(id);
  const active = w.active.has(id);
  return (
    <aside className={`ui-win ${styles.card}`} aria-label={thing.label}>
      <button type="button" className={styles.close} onClick={close}>
        Close
      </button>
      <input
        className={styles.name}
        value={label}
        aria-label="Name"
        onChange={(e) => setLabel(e.target.value)}
        onBlur={keepIt}
        onKeyDown={enter}
      />
      <input
        className={styles.kind}
        value={kind}
        aria-label="Kind"
        onChange={(e) => setKind(e.target.value)}
        onBlur={keepIt}
        onKeyDown={enter}
      />
      <ul>
        {says.slice(0, 60).map((t) => {
          const mine = t.s === id;
          const other = mine ? t.o : t.s;
          return (
            <li key={`${t.s} ${t.p} ${t.o}`}>
              <span>
                {!mine && <Go id={other} world={w} go={go} />}
                <em> {nameOf(t.p)} </em>
                {mine && (t.words ? t.o : <Go id={other} world={w} go={go} />)}
                {!mine && thing.label}
              </span>
              <button
                type="button"
                className={styles.x}
                aria-label="Remove this sentence"
                onClick={() => act([{ do: "unsay", say: t }])}
              >
                ×
              </button>
            </li>
          );
        })}
        {says.length > 60 && <li>and {says.length - 60} more</li>}
        {!says.length && (
          <li>Nothing is said about it yet. Pull a line from its + sign.</li>
        )}
      </ul>
      {/^https?:/.test(id) && thing.kind === "Link" && (
        <a className="ui-link" href={id} target="_blank" rel="noreferrer">
          Open the address
        </a>
      )}
      <div className={styles.verbs}>
        {(!active || out) && (
          <button
            type="button"
            className="ui-btn ui-go"
            onClick={() => act([{ do: "activate", id }])}
          >
            Activate
          </button>
        )}
        {w.pins.has(id) && (
          <button
            type="button"
            className="ui-btn"
            onClick={() => act([{ do: "unpin", id }])}
          >
            Unpin
          </button>
        )}
        <button
          type="button"
          className="ui-btn"
          onClick={() => act([{ do: "shelve", id }])}
        >
          Shelve
        </button>
        <button
          type="button"
          className="ui-btn"
          onClick={() => {
            act([{ do: "discard", id }]);
            close();
          }}
        >
          Discard
        </button>
      </div>
    </aside>
  );
}
const Go = ({
  id,
  world,
  go,
}: {
  id: string;
  world: World;
  go(id: string): void;
}) => (
  <button type="button" className="ui-link" onClick={() => go(id)}>
    {world.things.get(id)?.label ?? nameOf(id)}
  </button>
);

/** You pulled a line. What does it say? */
function Ask({
  ask,
  world: w,
  relations,
  done,
}: {
  ask: { from: string; to: string | null; x: number; y: number };
  world: World;
  relations: string[];
  done(p: string, name: string): void;
}) {
  const [p, setP] = useState("");
  const [name, setName] = useState("");
  return (
    <form
      className={`ui-win ${styles.ask}`}
      style={{
        left: `clamp(8px, ${ask.x - 130}px, calc(100vw - 268px))`,
        top: `clamp(60px, ${ask.y - 40}px, calc(100dvh - 330px))`,
      }}
      onSubmit={(e) => {
        e.preventDefault();
        done(p, name);
      }}
      onKeyDown={(e) => e.key === "Escape" && done("", "")}
    >
      <b>{w.things.get(ask.from)?.label}</b>
      <input
        autoFocus
        className="ui-field"
        placeholder="is friend of"
        aria-label="Relation"
        value={p}
        onChange={(e) => setP(e.target.value)}
        list="graph-relations"
        autoComplete="off"
      />
      <datalist id="graph-relations">
        {relations.slice(0, 40).map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>
      {ask.to ? (
        <b>{w.things.get(ask.to)?.label}</b>
      ) : (
        <input
          className="ui-field"
          placeholder="somebody or something new"
          aria-label="To whom or what"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="off"
        />
      )}
      <div className={styles.verbs}>
        <button
          type="submit"
          className="ui-btn ui-go"
          disabled={!p.trim() || !(ask.to || name.trim())}
        >
          Connect
        </button>
        <button type="button" className="ui-btn" onClick={() => done("", "")}>
          Cancel
        </button>
      </div>
    </form>
  );
}
