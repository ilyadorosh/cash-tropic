"use client";

import Link from "next/link";
import { type KeyboardEvent, useEffect, useMemo, useState } from "react";
import { DEFAULT_MODELS, type ServiceProvider } from "@/app/constant";
import { masked } from "@/app/foundry/concepts";
import { Looks, Win } from "@/app/looks/Looks";
import { type ModelType, useAppConfig } from "@/app/store/config";
import { useChatStore } from "@/app/store/chat";
import { PLAY, type Place, STACK, WORK } from "./places";
import styles from "./dashboard.module.scss";

interface Todo {
  id: string;
  title: string;
  completed: boolean;
}

export default function Desk() {
  return (
    <div className={`ui ${styles.root}`}>
      <nav className="ui-bar">
        <h1>Desk</h1>
        <Link href="/world">Island</Link>
        <Link href="/cv">CV</Link>
        <Looks />
      </nav>
      <main className={styles.page}>
        <div>
          <Win title="Menu">
            <Menu />
          </Win>
          <Win title="Model">
            <Model />
          </Win>
        </div>
        <div>
          <Win title="To do">
            <Todos />
          </Win>
          <Win title="From sand to people">
            <ol className={styles.stack}>
              {STACK.map((s) => (
                <li key={s.name} data-us={s.us}>
                  <span aria-hidden="true">{s.icon}</span>
                  <b>{s.name}</b>
                  <small>{s.who}</small>
                </li>
              ))}
            </ol>
            <p className={styles.note}>
              Electricity comes in at the bottom and leaves at the top as
              something somebody loves. We build the top two.
            </p>
          </Win>
        </div>
      </main>
    </div>
  );
}

/** Icons you can walk with the arrow keys, the way a joystick did it. */
function Menu() {
  const [tab, setTab] = useState<"play" | "work">("play");
  const places: Place[] = tab === "play" ? PLAY : WORK;

  const walk = (e: KeyboardEvent<HTMLUListElement>) => {
    const links = [...e.currentTarget.querySelectorAll("a")];
    const at = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (at < 0) return;
    const wide = getComputedStyle(e.currentTarget).gridTemplateColumns.split(
      " ",
    ).length;
    const step: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -wide,
      ArrowDown: wide,
    };
    if (!(e.key in step)) return;
    e.preventDefault();
    links[(at + step[e.key] + links.length) % links.length]?.focus();
  };

  return (
    <>
      <div className={styles.tabs}>
        <button
          type="button"
          className="ui-btn"
          aria-pressed={tab === "play"}
          onClick={() => setTab("play")}
        >
          Play
        </button>
        <button
          type="button"
          className="ui-btn"
          aria-pressed={tab === "work"}
          onClick={() => setTab("work")}
        >
          Work
        </button>
      </div>
      <ul className={styles.icons} onKeyDown={walk}>
        {places.map((p) => (
          <li key={p.href}>
            <Link href={p.href}>
              <span aria-hidden="true">{p.icon}</span>
              {p.name}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function Todos() {
  const [todos, setTodos] = useState<Todo[]>();
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");

  const load = async () => {
    try {
      const res = await fetch("/api/todos");
      if (!res.ok) throw new Error();
      setTodos(await res.json());
    } catch {
      setTodos([]);
      setError("The list can't be reached right now.");
    }
  };
  useEffect(() => {
    void load();
  }, []);

  /** Sends one change and then shows what the server really has. */
  const change = async (path: string, method: string, body?: object) => {
    setError("");
    try {
      const res = await fetch(`/api/todos${path}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body && JSON.stringify(body),
      });
      if (!res.ok) throw new Error();
      await load();
    } catch {
      setError("That wasn't saved. Try again.");
    }
  };

  return (
    <>
      <form
        className={styles.add}
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          void change("", "POST", { title: title.trim() });
          setTitle("");
        }}
      >
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Something to do"
          aria-label="Something to do"
        />
        <button className="ui-btn ui-go" disabled={!title.trim()}>
          Add
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      <ul className={styles.todos}>
        {todos?.map((t) => (
          <li key={t.id} data-done={t.completed}>
            <label>
              <input
                type="checkbox"
                checked={t.completed}
                onChange={() =>
                  void change(`/${t.id}`, "PATCH", { completed: !t.completed })
                }
              />
              <span>{masked(t.title)}</span>
            </label>
            <button
              type="button"
              className="ui-link"
              aria-label={`Delete ${masked(t.title)}`}
              onClick={() => {
                if (window.confirm(`Delete "${masked(t.title)}"?`))
                  void change(`/${t.id}`, "DELETE");
              }}
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
      {!todos && <p>Loading…</p>}
      {todos?.length === 0 && !error && <p>Nothing to do. Go outside.</p>}
      <p className={styles.note}>
        <Link href="/foundry">Send them through the Foundry</Link> to decide
        what fades and what stays.
      </p>
    </>
  );
}

/** The chat and the 3D city both read this setting. */
function Model() {
  const config = useAppConfig((s) => s.modelConfig);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const groups = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const m of DEFAULT_MODELS) {
      if (!m.available) continue;
      const list = map.get(m.provider.providerName) ?? [];
      if (!list.includes(m.name)) list.push(m.name);
      map.set(m.provider.providerName, list);
    }
    return [...map];
  }, []);

  const set = (next: {
    model?: string;
    providerName?: string;
    temperature?: number;
  }) => {
    const wear = (c: typeof config) => {
      if (next.model) c.model = next.model as ModelType;
      if (next.providerName)
        c.providerName = next.providerName as ServiceProvider;
      if (next.temperature !== undefined) c.temperature = next.temperature;
    };
    useAppConfig.getState().update((c) => wear(c.modelConfig));
    // The open conversation keeps its own copy.
    useChatStore.getState().updateCurrentSession((session) => {
      wear(session.mask.modelConfig);
      session.mask.syncGlobalConfig = false;
    });
  };

  if (!ready) return <p>Loading…</p>;
  const heat = config.temperature;
  return (
    <div className={styles.model}>
      <label>
        Who answers
        <select
          value={`${config.providerName}|${config.model}`}
          onChange={(e) => {
            const [providerName, model] = e.target.value.split("|");
            set({ providerName, model });
          }}
        >
          {groups.map(([provider, names]) => (
            <optgroup key={provider} label={provider}>
              {names.map((name) => (
                <option key={name} value={`${provider}|${name}`}>
                  {name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <label>
        <span>
          Temperature <output>{heat.toFixed(1)}</output>
        </span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.1}
          value={Math.min(1, heat)}
          onChange={(e) => set({ temperature: Number(e.target.value) })}
        />
      </label>
      <p className={styles.note}>
        {heat >= 0.75
          ? "🌧️ Hot head: it rains in the 3D city."
          : heat >= 0.4
            ? "🌫️ Lukewarm: fog in the 3D city."
            : "☀️ Cool head: clear sky over the 3D city."}
      </p>
    </div>
  );
}
