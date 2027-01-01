import { remember, Words } from "../components/words";
import { vegSrc } from "../soup/draw";
import { inside, pick } from "../soup/kept";
import { plant } from "../soup/plants";
import { recordTopic } from "../game/NpcMemory";
import type { NPCDialogue } from "../game/types";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Grip } from "./build";
import { WISHES } from "./plan";
import { type Chat, cubic, type Reading, type Site, type Talk } from "./site";
import styles from "./earth.module.scss";

/** Everything that opens comes from below, and the world moves out of its way. */
export function Sheet({
  title,
  close,
  children,
  size,
}: {
  title: ReactNode;
  close(): void;
  children: ReactNode;
  /** Some need more room, and in a talk only the words move. */
  size?: "tall" | "talk";
}) {
  return (
    <section
      className={`ui-win ${styles.sheet}`}
      data-size={size}
      role="dialog"
      aria-label={typeof title === "string" ? title : undefined}
    >
      <header>
        <h2>{title}</h2>
        <button
          type="button"
          className={styles.close}
          aria-label="Close"
          onClick={close}
        >
          ✕
        </button>
      </header>
      <div className={styles.inside}>{children}</div>
    </section>
  );
}

export type Page =
  | "sign"
  | "name"
  | "friends"
  | "garage"
  | "speed"
  | "soup"
  | "repo";

/** Who wants what, and how much of it is there. */
export function Agree({ plan, drop }: { plan: Talk; drop(): void }) {
  return (
    <div>
      <p>
        {plan.all.some((w) => !w.heard)
          ? "Walk up to everybody with a question mark, and listen."
          : "Now build it, until everybody has their wish."}
      </p>
      <ul className={styles.wishes}>
        {plan.all.map((w, k) => (
          <li key={k} data-done={w.happy || undefined} title={w.en}>
            {w.heard ? (
              <>
                {w.happy ? "✓" : w.icon} {w.word}{" "}
                {w.need > 1 && !w.happy && (
                  <small>
                    {w.have}/{w.need}
                  </small>
                )}
              </>
            ) : (
              <>❔ {w.name}</>
            )}
          </li>
        ))}
      </ul>
      <button type="button" className="ui-link" onClick={drop}>
        Drop the plan
      </button>
    </div>
  );
}

function aloud(text: string) {
  speechSynthesis.cancel();
  const words = new SpeechSynthesisUtterance(text);
  words.lang = "de-DE";
  words.rate = 0.85;
  speechSynthesis.speak(words);
}
export function Listen({ text }: { text: string }) {
  if (!("speechSynthesis" in window)) return null;
  return (
    <button
      type="button"
      className={styles.listen}
      aria-label="Listen"
      onClick={() => aloud(text)}
    >
      🔊
    </button>
  );
}

/** Something grows here, and you may take one. */
function Harvest({
  id,
  picked,
  cook,
}: {
  id: string;
  picked(kinds: number): void;
  cook(): void;
}) {
  const [pot, setPot] = useState(inside);
  const p = plant(id);
  const n = pot[id] || 0;
  const kinds = Object.keys(pot).length;
  return (
    <div className={styles.harvest}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={vegSrc(id)} alt="" key={n} data-in={n || undefined} />
      <div className={styles.row}>
        <button
          type="button"
          className="ui-btn ui-go"
          disabled={n >= p.max}
          onClick={() => {
            const next = pick(id);
            setPot(next);
            picked(Object.keys(next).length);
          }}
        >
          Take {p.one}
        </button>
        {kinds > 0 && (
          <button type="button" className="ui-btn" onClick={cook}>
            🥣 {kinds} {kinds > 1 ? "plants" : "plant"}
          </button>
        )}
      </div>
    </div>
  );
}

export function Card({
  sign,
  erase,
  picked,
  cook,
}: {
  sign: Reading;
  erase(): void;
  picked(kinds: number): void;
  cook(): void;
}) {
  return (
    <>
      <p className={sign.own ? undefined : styles.german} lang="de">
        {sign.de} {!sign.own && <Listen text={sign.de} />}
      </p>
      {sign.en && <p>{sign.en}</p>}
      {sign.plant && !sign.own && (
        <Harvest id={sign.plant} picked={picked} cook={cook} />
      )}
      {sign.more && <p className={styles.more}>{sign.more}</p>}
      {sign.pages &&
        (sign.pages.length ? (
          <ul className={styles.pages}>
            {sign.pages.map((p, i) => (
              <li key={i}>
                <b>{p.when}</b> {p.what === "house" ? "🏚️ → 🏡" : "🌱 → 🏡"}{" "}
                {p.wishes.map((w) => WISHES[w].icon).join(" ")}
                <small>
                  {" "}
                  {cubic(p.from)} → {cubic(p.to)}
                </small>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.more}>
            It is still empty. Look at a house, press 📣 Ask, listen to
            everybody, and build it so that they all get their wish. Then it is
            written down here.
          </p>
        ))}
      {!sign.own && sign.links && (
        <p className={styles.row}>
          {sign.links.map(([name, url]) => (
            <a
              key={url}
              className="ui-link"
              href={url}
              target="_blank"
              rel="noreferrer"
            >
              {name} ↗
            </a>
          ))}
        </p>
      )}
      {sign.own && (
        <button type="button" className="ui-link" onClick={erase}>
          Take it down
        </button>
      )}
    </>
  );
}

const FIRST: Array<[string, string]> = [
  ["Was ist hier?", "What is this place?"],
  ["Was kann ich tun?", "What can I do?"],
];
const THEN: Record<string, [string, string]> = {
  town: ["Wie komme ich nach Fürth?", "How do I get to Fürth?"],
  works: ["Was arbeitest du?", "What is your work?"],
  city: ["Was fehlt hier noch?", "What is still missing here?"],
  room: ["Wie fährt der Rover?", "How does the rover drive?"],
};
interface Said {
  you?: boolean;
  de: string;
  en?: string;
}
/** You say whatever you like, and somebody who lives here answers. */
/** What they were given to say in the editor. You choose what you answer. */
function Told({ chat, site }: { chat: Chat; site: Site }) {
  const tree = chat.tree!;
  const [all, setAll] = useState<Said[]>([
    { de: chat.line[0] },
    ...(chat.line[1] ? [{ de: chat.line[1] }] : []),
  ]);
  const [at, setAt] = useState<NPCDialogue | undefined>(tree[0]);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current!.scrollTop = end.current!.scrollHeight;
  }, [all]);
  return (
    <>
      <div ref={end} className={styles.talk} aria-live="polite">
        {all.map((s, i) => (
          <p key={i} data-you={s.you || undefined}>
            <span>{s.de}</span>
          </p>
        ))}
      </div>
      <div className={styles.row}>
        {(at?.responses ?? []).map((r) => (
          <button
            key={r.text}
            type="button"
            className="ui-btn"
            onClick={() => {
              const next = tree.find((d) => d.id === r.nextDialogueId);
              if (chat.id) recordTopic(chat.id, r.text);
              setAll((old) => [
                ...old,
                { you: true, de: r.text },
                ...(next ? [{ de: next.text }] : []),
              ]);
              if (next) site.answer(chat.who, [next.text, ""]);
              setAt(next);
            }}
          >
            {r.text}
          </button>
        ))}
      </div>
    </>
  );
}

export function Talking(props: { chat: Chat; site: Site }) {
  return props.chat.tree ? <Told {...props} /> : <Asking {...props} />;
}
function Asking({ chat, site }: { chat: Chat; site: Site }) {
  const [all, setAll] = useState<Said[]>([
    { de: chat.line[0], en: chat.line[1] },
  ]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [plain, setPlain] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  // The newest is what counts.
  useEffect(() => {
    end.current!.scrollTop = end.current!.scrollHeight;
  }, [all]);

  const ask = async (what: string) => {
    const said = what.trim();
    if (!said || busy) return;
    remember(said);
    setText("");
    setBusy(true);
    const before = all.map((s) => ({ you: !!s.you, text: s.de }));
    setAll((old) => [...old, { you: true, de: said }]);
    let line: Chat["line"];
    try {
      const res = await fetch("/api/earth/talk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...site.where(),
          name: chat.name,
          said,
          before,
        }),
      });
      if (!res.ok) throw new Error();
      const { de, en } = await res.json();
      line = [de, en ?? ""];
      if (alive.current) setPlain(false);
    } catch {
      // No line out of the old town. They still have their own words.
      line = site.smalltalk(chat.who);
      if (alive.current) setPlain(true);
    }
    site.answer(chat.who, line);
    if (!alive.current) return;
    setAll((old) => [...old, { de: line[0], en: line[1] }]);
    setBusy(false);
  };
  return (
    <>
      <div ref={end} className={styles.talk} aria-live="polite">
        {all.map((s, i) => (
          <p key={i} data-you={s.you || undefined}>
            <span lang={s.you ? undefined : "de"}>{s.de}</span>{" "}
            {!s.you && <Listen text={s.de} />}
            {s.en && <small>{s.en}</small>}
          </p>
        ))}
        {busy && <p>…</p>}
      </div>
      {all.length === 1 && (
        <div className={`${styles.row} ${styles.line}`}>
          {[...FIRST, THEN[site.where().land]].map(([de, en]) => (
            <button
              key={de}
              type="button"
              className="ui-btn"
              title={en}
              onClick={() => void ask(de)}
            >
              {de}
            </button>
          ))}
        </div>
      )}
      <form
        className={styles.ask}
        onSubmit={(e) => {
          e.preventDefault();
          void ask(text);
        }}
      >
        <input
          className={styles.link}
          value={text}
          maxLength={240}
          enterKeyHint="send"
          autoComplete="off"
          placeholder="Any language is fine"
          aria-label={`Say something to ${chat.name}`}
          onChange={(e) => setText(e.target.value)}
        />
        <button
          type="submit"
          className="ui-btn ui-go"
          disabled={busy || !text.trim()}
        >
          Say
        </button>
      </form>
      <Words text={text} write={setText} lang="de" />
      <p className={styles.small}>
        {plain
          ? "Nobody could answer that right now, so this is one of their usual lines."
          : "What you type goes to a language model at Groq. It can be wrong. Nothing of it is kept here."}
      </p>
    </>
  );
}

/** What it is called, and what it is for. */
export function Call({
  grip,
  save,
}: {
  grip: Grip;
  save(name: string, text: string): void;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const all = new FormData(e.currentTarget);
        const said = (what: string, most: number) =>
          String(all.get(what) ?? "")
            .trim()
            .slice(0, most);
        save(said("name", 60) || grip.name, said("text", 200));
      }}
    >
      <input
        className={styles.link}
        name="name"
        aria-label="Name"
        maxLength={60}
        defaultValue={grip.name}
        autoFocus
      />
      {grip.own && (
        <input
          className={styles.link}
          name="text"
          aria-label="What is it?"
          placeholder="What is it?"
          maxLength={200}
          defaultValue={grip.text}
        />
      )}
      <button type="submit" className="ui-btn ui-go">
        Save
      </button>
    </form>
  );
}

export function Write({ save }: { save(title: string, text: string): void }) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim()) save(title.trim(), text.trim());
      }}
    >
      <input
        className={styles.link}
        value={title}
        maxLength={60}
        autoFocus
        placeholder="What is this?"
        aria-label="Title"
        onChange={(e) => setTitle(e.target.value)}
      />
      <textarea
        className={styles.link}
        value={text}
        maxLength={600}
        rows={3}
        placeholder="Tell its story."
        aria-label="Text"
        onChange={(e) => setText(e.target.value)}
      />
      <p className={styles.small}>
        It stands right in front of you. Friends who dig here can read it.
      </p>
      <button type="submit" className="ui-btn ui-go" disabled={!title.trim()}>
        Put it up
      </button>
    </form>
  );
}
