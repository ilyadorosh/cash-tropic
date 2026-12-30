"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { adminFetch, askAdminCode, hasAdminCode } from "@/app/lib/admin-fetch";
import type { Stone } from "@/app/lib/stone";
import { type Layout, Run, type Tool, pack, parse, starter } from "./belts";
import { formula, joules, read, unfit } from "./concepts";
import Floor, { KINDS } from "./Floor";
import styles from "./foundry.module.scss";
import { SPAN, STORES, type Store, cost, price } from "./stores";

interface Item {
  id: string;
  title: string;
}
interface State {
  waiting: Item[];
  kept: Item[];
  fading: (Item & { until: number })[];
  stones: Stone[];
  broken: number | null;
}

const TOOLS: { id: Tool; label: string; color: string }[] = [
  { id: "belt", label: "Belt", color: "#b9c2d0" },
  { id: "matter", ...KINDS.matter },
  { id: "life", ...KINDS.life },
  { id: "idea", ...KINDS.idea },
  { id: "erase", label: "Erase", color: "#ff6b6b" },
];
const HINT: Record<string, string> = {
  belt: "Drag to lay belts from TO DO to a store.",
  erase: "Drag over belts to remove them.",
};
const SAMPLES = [
  "Buy coffee and bread",
  "Write to grandma",
  "Is time a direction?",
  "Fix the bike",
  "Thank my professor",
  "Learn French",
].map((title, i) => ({ id: `sample-${i}`, title }));
const EMPTY: State = {
  waiting: [],
  kept: [],
  fading: [],
  stones: [],
  broken: null,
};
const ORDER: Store[] = ["fade", "keep", "carve"];
const KEY = "foundry:belts";

/** Never shows a secret in full, even though someone typed it in here. */
const shown = (title: string) => {
  if (unfit(title) === "it looks like a secret key")
    return `${title.slice(0, 4)}… (hidden)`;
  return title.replace(/^https?:\/\/(www\.)?/, "").slice(0, 160);
};
const days = (until: number) =>
  Math.max(1, Math.ceil((until - Date.now()) / 86_400_000));

function Energy({ title }: { title: string }) {
  const r = useMemo(() => read(title), [title]);
  return (
    <span className={styles.energy}>
      {r.concepts.slice(0, 3).map((c, i) => (
        <span key={i} style={{ color: KINDS[c.kind].color }}>
          {c.word}
          {c.formula ? ` ${formula(c.formula)}` : ""}
        </span>
      ))}
      <span>≈ {joules(r.energy)}</span>
    </span>
  );
}

function Hold({ label, onDone }: { label: string; onDone(): void }) {
  const timer = useRef<number>();
  const [held, setHeld] = useState(false);
  const start = () => {
    if (timer.current) return;
    setHeld(true);
    timer.current = window.setTimeout(() => {
      stop();
      onDone();
    }, 1500);
  };
  const stop = () => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    setHeld(false);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const press = (e: React.KeyboardEvent) => e.key === " " || e.key === "Enter";
  return (
    <button
      type="button"
      className={styles.hold}
      data-held={held}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => press(e) && start()}
      onKeyUp={(e) => press(e) && stop()}
      onBlur={stop}
    >
      <span>{label}</span>
    </button>
  );
}

export default function Foundry() {
  const [state, setState] = useState<State>();
  const [practice, setPractice] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [layout, setLayout] = useState<Layout>();
  const [tool, setTool] = useState<Tool>("belt");
  const [run, setRun] = useState<Run | null>(null);
  const [ended, setEnded] = useState(false);
  const [authors, setAuthors] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/foundry", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      setState(await res.json());
      setPractice(false);
    } catch {
      setState({ ...EMPTY, waiting: SAMPLES });
      setPractice(true);
    }
  }, []);
  useEffect(() => {
    setAdmin(hasAdminCode());
    let saved: Layout | null = null;
    try {
      saved = parse(JSON.parse(localStorage.getItem(KEY) ?? "null"));
    } catch {
      // Unreadable or blocked storage: use the first layout.
    }
    setLayout(saved ?? starter());
    void load();
  }, [load]);

  const edit = (next: Layout) => {
    setLayout(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(pack(next)));
    } catch {
      // Private browsing: the belts last for this visit.
    }
  };
  const titles = useMemo(
    () => new Map(state?.waiting.map((i) => [i.id, i.title])),
    [state],
  );
  const start = () => {
    if (!state || !layout) return;
    setNote("");
    setEnded(false);
    setAuthors({});
    setRun(
      new Run(
        new Map(layout),
        state.waiting.map((i) => ({ id: i.id, kind: read(i.title).kind })),
      ),
    );
  };
  const reset = () => {
    setRun(null);
    setEnded(false);
  };

  /** Everything the finished run would write, by store. */
  const receipt = useMemo(() => {
    const out: Record<Store, Item[]> = { fade: [], keep: [], carve: [] };
    if (ended && run)
      run.delivered.forEach((d) =>
        out[d.store].push({ id: d.id, title: titles.get(d.id) ?? "" }),
      );
    return out;
  }, [ended, run, titles]);
  const refused = receipt.carve.filter((i) => unfit(i.title));
  const carving = receipt.carve.filter((i) => !unfit(i.title));
  const count = receipt.fade.length + receipt.keep.length + carving.length;

  const send = async (body: object) => {
    setBusy(true);
    setNote("");
    try {
      const res = await adminFetch("/api/foundry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (res.status === 401) {
        setAdmin(false);
        setNote("That admin code did not work.");
      } else if (!res.ok) setNote(data.error);
      else {
        setState(data);
        reset();
        return true;
      }
    } catch {
      setNote("No connection. Nothing was confirmed as written.");
    } finally {
      setBusy(false);
    }
    return false;
  };
  const write = async () => {
    const done = await send({
      fade: receipt.fade.map((i) => i.id),
      keep: receipt.keep.map((i) => i.id),
      carve: carving.map((i) => ({ id: i.id, author: authors[i.id] })),
    });
    if (done)
      setNote(`Written. ${carving.length ? "The stone will remember." : ""}`);
  };
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = draft.trim();
    if (!title || !state) return;
    let item: Item = { id: `local-${Date.now()}`, title };
    if (admin && !practice) {
      const res = await fetch("/api/todos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      }).catch(() => null);
      if (!res?.ok) return setNote("That could not be saved. Try again.");
      item = await res.json();
    }
    setState({ ...state, waiting: [item, ...state.waiting] });
    setDraft("");
    reset();
  };

  const counts = {
    waiting: state?.waiting.length ?? 0,
    keep: state?.kept.length ?? 0,
    fade: state?.fading.length ?? 0,
    carve: state?.stones.length ?? 0,
  };
  const canWrite = admin && !practice;
  const list = (title: string, items: React.ReactNode[], empty: string) => (
    <section>
      <h2>{title}</h2>
      {items.length ? <ul>{items}</ul> : <p className={styles.soft}>{empty}</p>}
    </section>
  );

  return (
    <main className={styles.root}>
      <header>
        <h1>Foundry</h1>
        <p>
          Every to-do is a crate. Your belts decide what fades, what is kept and
          what is carved in stone.
        </p>
        <nav>
          <Link href="/">Island</Link>
          <Link href="/dashboard">Dashboard</Link>
        </nav>
      </header>

      <div className={styles.main}>
        <div className={styles.works}>
          {layout && (
            <Floor
              layout={layout}
              tool={tool}
              run={run}
              titles={titles}
              counts={counts}
              onEdit={edit}
              onEnd={() => setEnded(true)}
            />
          )}
          <div className={styles.bar} role="group" aria-label="Tools">
            {TOOLS.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={tool === t.id}
                disabled={!!run}
                style={{ "--tool": t.color } as React.CSSProperties}
                onClick={() => setTool(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className={styles.go}>
            {run ? (
              <button type="button" onClick={reset} disabled={busy}>
                Back to building
              </button>
            ) : (
              <button
                type="button"
                className={styles.primary}
                onClick={start}
                disabled={!counts.waiting}
              >
                Run the belts
              </button>
            )}
            <p className={styles.soft} aria-live="polite">
              {run
                ? ended
                  ? run.stuck !== null
                    ? "Some crates have nowhere to go. Mend the belt at the red square."
                    : "A trial run. Nothing has been written yet."
                  : "Running…"
                : (HINT[tool] ??
                  `Tap a belt to place a sorter. ${KINDS[tool as "life"].label} goes straight on, the rest turns off.`)}
            </p>
            {!run && (
              <button
                type="button"
                className={styles.link}
                onClick={() => edit(starter())}
              >
                Start layout again
              </button>
            )}
          </div>
        </div>

        <aside className={styles.side}>
          {ended && run && run.delivered.length > 0 ? (
            <section className={styles.receipt}>
              <h2>What this would do</h2>
              {ORDER.filter((s) => receipt[s].length).map((s) => (
                <div
                  key={s}
                  style={{ "--store": STORES[s].color } as React.CSSProperties}
                >
                  <h3>
                    {STORES[s].name} in {STORES[s].where}
                  </h3>
                  <p className={styles.soft}>
                    {STORES[s].promise}. About{" "}
                    {price(
                      receipt[s].reduce((n, i) => n + cost(s, i.title), 0),
                    )}{" "}
                    {SPAN[s]}.
                  </p>
                  <ul>
                    {receipt[s].map((i) => {
                      const why = s === "carve" ? unfit(i.title) : null;
                      return (
                        <li key={i.id}>
                          {shown(i.title)}
                          {why && <em>Stays in your to-dos, because {why}.</em>}
                          {s === "carve" && !why && canWrite && (
                            <input
                              aria-label={`Who wrote “${i.title}”?`}
                              placeholder="Who wrote it? (optional, public)"
                              maxLength={80}
                              value={authors[i.id] ?? ""}
                              onChange={(e) =>
                                setAuthors({
                                  ...authors,
                                  [i.id]: e.target.value,
                                })
                              }
                            />
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
              {refused.length > 0 && count === 0 ? null : canWrite ? (
                busy ? (
                  <p>Writing…</p>
                ) : carving.length ? (
                  <Hold
                    label={`Hold to write, and carve ${carving.length} forever`}
                    onDone={write}
                  />
                ) : (
                  <button
                    type="button"
                    className={styles.primary}
                    onClick={write}
                  >
                    Write {count}
                  </button>
                )
              ) : (
                <p className={styles.soft}>
                  {practice
                    ? "These are examples, so there is nothing to write."
                    : "Only the owner can write this. "}
                  {!practice && (
                    <button
                      type="button"
                      className={styles.link}
                      onClick={() => setAdmin(askAdminCode())}
                    >
                      Enter the admin code
                    </button>
                  )}
                </p>
              )}
            </section>
          ) : (
            <section>
              <h2>To do</h2>
              <form onSubmit={add}>
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Add a thought"
                  aria-label="Add a thought"
                  maxLength={500}
                />
                <button type="submit">Add</button>
              </form>
              {!canWrite && state && (
                <p className={styles.soft}>
                  {practice
                    ? "Showing examples, because the real list is not reachable."
                    : "You are trying this out. What you add stays in this tab."}
                </p>
              )}
              {!state && <p className={styles.soft}>Loading…</p>}
              {state && !state.waiting.length && (
                <p className={styles.soft}>
                  Nothing left to do. Add a thought.
                </p>
              )}
              <ul>
                {state?.waiting.map((i) => (
                  <li key={i.id} data-kind={read(i.title).kind}>
                    {shown(i.title)}
                    <Energy title={i.title} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {note && (
            <p className={styles.note} role="status">
              {note}
            </p>
          )}
        </aside>
      </div>

      {state && !practice && (
        <div className={styles.stores}>
          {list(
            "Fading",
            state.fading.map((i) => (
              <li key={i.id}>
                {shown(i.title)}
                <span className={styles.energy}>
                  {days(i.until)} {days(i.until) === 1 ? "day" : "days"} left
                  {canWrite && (
                    <button
                      type="button"
                      className={styles.link}
                      disabled={busy}
                      onClick={() => send({ restore: i.id })}
                    >
                      Take it back
                    </button>
                  )}
                </span>
              </li>
            )),
            "Nothing is fading.",
          )}
          {list(
            "Kept",
            state.kept.map((i) => <li key={i.id}>{shown(i.title)}</li>),
            "Nothing is kept yet.",
          )}
          <section className={styles.stone}>
            <h2>Carved in stone</h2>
            {state.stones.length ? (
              <>
                <ol>
                  {state.stones.map((s) => (
                    <li key={s.n}>
                      {s.title}
                      <span className={styles.energy}>
                        {s.author && <span>{s.author}</span>}
                        <time dateTime={s.at}>{s.at.slice(0, 10)}</time>
                        <code title={s.hash}>{s.hash.slice(0, 12)}</code>
                      </span>
                    </li>
                  ))}
                </ol>
                <p className={styles.soft}>
                  {state.broken
                    ? `Warning: line ${state.broken} does not match its fingerprint.`
                    : "Every fingerprint matches. Each one contains the line before it, so no line can change unnoticed."}
                </p>
              </>
            ) : (
              <p className={styles.soft}>Empty. The first line matters most.</p>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
