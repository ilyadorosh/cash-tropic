import { remember, Words } from "../components/words";
import { vegSrc } from "../soup/draw";
import { inside, pick } from "../soup/kept";
import { plant } from "../soup/plants";
import { recordTopic } from "../game/NpcMemory";
import type { NPCDialogue } from "../game/types";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { LANDS, type Trip, TRIPS } from "./lands";
import { type Kind } from "../engine/machines";
import { NX, NZ, type Piece } from "../engine/matter";
import { WISHES } from "./plan";
import {
  type Chat,
  cubic,
  type Goal,
  HAND,
  machinesOf,
  type Reading,
  type Site,
  type Talk,
} from "./site";
import { ALL_PIECES } from "./town";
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
  | "menu"
  | "map"
  | "sign"
  | "friends"
  | "trip"
  | "garage"
  | "speed"
  | "soup"
  | "repo";

/** The board on the platform: where the S-Bahn goes, and what is left there. */
export function Board({ goal, go }: { goal: Goal; go(id: Trip["id"]): void }) {
  return (
    <ul className={styles.board}>
      {TRIPS.map((t) => {
        const main = t.levels.filter((l) => !l.side);
        const done = main.filter((l) => goal.done.includes(l.id)).length;
        const here = goal.trip === t.id;
        return (
          <li key={t.id}>
            <button
              type="button"
              data-trip={t.id}
              aria-current={here || undefined}
              onClick={() => go(t.id)}
            >
              <span aria-hidden="true">{t.icon}</span>
              <b>{t.name}</b>
              <small>{here ? "You are here" : t.line}</small>
              {!!main.length && (
                <em aria-label={`${done} of ${main.length} done`}>
                  {done === main.length ? "✓" : `${done}/${main.length}`}
                </em>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function Menu({
  goal,
  start,
  open,
  roll,
  ask,
  copy,
  kind,
  choose,
  block,
  lay,
  piece,
  mine,
  take,
  turn,
  plan,
  drop,
  games,
  seen,
  see,
  dusk,
  fresh,
  build,
  link,
  whose,
  belong,
}: {
  goal: Goal;
  start(id: string): void;
  /** The end credits. Not in the middle of a job. */
  roll?: () => void;
  open(page: Page): void;
  ask(): void;
  copy(): void;
  kind: Kind;
  choose(kind: Kind): void;
  block: number;
  lay(m: number): void;
  piece: string;
  mine: Piece | null;
  take(name: string, p: Piece): void;
  turn(): void;
  plan: Talk | null;
  drop(): void;
  games?: ReactNode;
  /** How clear the display is: 0, 1 or 2. */
  seen: number;
  see(k: number): void;
  /** Night, or day. */
  dusk(on: boolean): void;
  fresh?: () => void;
  build(): void;
  /** The city on another device, or for a friend. */
  link?: () => void;
  /** Everybody's city, or your own. Only where there are both. */
  whose?: "ours" | "mine";
  belong(to: "ours" | "mine"): void;
}) {
  const now = goal.level;
  const trip = TRIPS.find((t) => t.id === goal.trip)!;
  const tools: Array<[string, string, () => void]> = [
    ...(goal.trip === "repo"
      ? [
          ["🐙", "Town hall", () => open("repo")] as [
            string,
            string,
            () => void,
          ],
        ]
      : []),
    ["🏗️", "Build", build],
    ["🚆", "S-Bahn", () => open("trip")],
    ["🗺️", "Map", () => open("map")],
    [
      goal.night ? "☀️" : "🌙",
      goal.night ? "Day" : "Night",
      () => dusk(!goal.night),
    ],
    ["🔧", "Garage", () => open("garage")],
    ["📣", "Ask", ask],
    ["✍️", "Sign", () => open("sign")],
    ["👥", "Together", () => open("friends")],
    ["📋", "Copy", copy],
    ["📊", "Speed", () => open("speed")],
    ...(roll ? [["🎬", "Credits", roll] as [string, string, () => void]] : []),
    ...(link
      ? [
          ["🔗", whose === "ours" ? "Link" : "Other device", link] as [
            string,
            string,
            () => void,
          ],
        ]
      : []),
  ];
  return (
    <>
      {plan ? (
        <Agree plan={plan} drop={drop} />
      ) : (
        (now && (
          <div className={styles.now}>
            <p className={styles.german} lang="de">
              {now.de}
            </p>
            <p>{now.how}</p>
            <button
              type="button"
              className="ui-btn ui-go"
              onClick={() => start(now.id)}
            >
              {now.job ? `Start · ${now.job.pay} €` : "Take me there"}
            </button>
          </div>
        )) || (
          <div className={styles.now}>
            <p>You have done everything here. The S-Bahn goes on.</p>
            <button
              type="button"
              className="ui-btn ui-go"
              onClick={() => open("trip")}
            >
              Where to next?
            </button>
          </div>
        )
      )}
      <div className={styles.tools}>
        {tools.map(([icon, name, go]) => (
          <button key={name} type="button" onClick={go}>
            <span aria-hidden="true">{icon}</span>
            {name}
          </button>
        ))}
      </div>
      {whose && (
        <>
          <h3>Whose city?</h3>
          <div className={styles.row} role="group" aria-label="Whose city">
            <button
              type="button"
              className="ui-btn"
              aria-pressed={whose === "ours"}
              onClick={() => whose !== "ours" && belong("ours")}
            >
              🌍 Everybody&apos;s
            </button>
            <button
              type="button"
              className="ui-btn"
              aria-pressed={whose === "mine"}
              onClick={() => whose !== "mine" && belong("mine")}
            >
              👤 Only mine
            </button>
          </div>
        </>
      )}
      <h3>Drive</h3>
      <div className={styles.row} role="group" aria-label="Machines">
        {machinesOf(goal.trip).map((m) => (
          <button
            key={m.id}
            type="button"
            className="ui-btn"
            aria-pressed={kind === m.id}
            onClick={() => choose(m.id)}
          >
            {m.icon} {m.name}
          </button>
        ))}
      </div>
      {kind === "lifter" ? (
        <>
          <h3>Place</h3>
          <div className={styles.row} role="group" aria-label="Pieces">
            <button type="button" className="ui-btn" onClick={turn}>
              ⟳ Turn
            </button>
            {[
              ...(mine ? [{ name: "Your copy", piece: mine }] : []),
              ...ALL_PIECES,
            ].map((p) => (
              <button
                key={p.name}
                type="button"
                className="ui-btn"
                aria-pressed={piece === p.name}
                onClick={() => take(p.name, p.piece)}
              >
                {p.name}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <h3>Build with</h3>
          <div className={styles.row} role="group" aria-label="Material">
            {HAND.map((h) => (
              <button
                key={h.name}
                type="button"
                className="ui-btn"
                aria-pressed={block === h.m}
                onClick={() => lay(h.m)}
              >
                {h.name}
              </button>
            ))}
          </div>
        </>
      )}
      <h3>
        {trip.name}{" "}
        <small>
          {trip.levels.filter((l) => goal.done.includes(l.id)).length} of{" "}
          {trip.levels.length}
        </small>
      </h3>
      <ul className={styles.levels}>
        {trip.levels.map((l) => (
          <li key={l.id}>
            <button
              type="button"
              aria-current={now?.id === l.id || undefined}
              onClick={() => start(l.id)}
            >
              <span aria-hidden="true">
                {goal.done.includes(l.id) ? "✓" : l.icon}
              </span>
              <b>{l.title}</b>
              <small>
                {l.place}
                {goal.done.includes(l.id) && ", done"}
              </small>
            </button>
          </li>
        ))}
      </ul>
      <h3>Display</h3>
      <div className={styles.row} role="group" aria-label="Display">
        {["Faint", "Soft", "Clear"].map((name, k) => (
          <button
            key={name}
            type="button"
            className="ui-btn"
            aria-pressed={seen === k}
            onClick={() => see(k)}
          >
            {name}
          </button>
        ))}
      </div>
      <footer>
        {games}
        {fresh && (
          <button type="button" className="ui-link" onClick={fresh}>
            {goal.trip === "city"
              ? "Load the map from /editor again"
              : "New land"}
          </button>
        )}
      </footer>
    </>
  );
}

/** Who wants what, and how much of it is there. */
function Agree({ plan, drop }: { plan: Talk; drop(): void }) {
  return (
    <div className={styles.now}>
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

export function Atlas({
  site,
  trip,
  go,
  say,
}: {
  site: Site;
  trip: Trip["id"];
  go(id: string): void;
  say(text: string): void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { stops } = LANDS[TRIPS.find((t) => t.id === trip)!.land];
  const [who, setWho] = useState<ReturnType<Site["map"]>>([]);
  useEffect(() => setWho(site.map(canvas.current!)), [site]);
  const at = (x: number, z: number) => ({
    left: `${(x / NX) * 100}%`,
    top: `${(z / NZ) * 100}%`,
  });
  const here = async () => {
    const me = who.find((w) => w.you)!;
    const far = (s: { x: number; z: number }) =>
      Math.hypot(s.x - me.x, s.z - me.z);
    const stop = [...stops].sort((a, b) => far(a) - far(b))[0];
    const url = `${location.origin}/game?mode=earth&at=${stop.id}`;
    try {
      await navigator.clipboard.writeText(url);
      say(`Copied: a link straight to ${stop.name}.`);
    } catch {
      say(url);
    }
  };
  return (
    <>
      <div className={styles.paper}>
        <canvas ref={canvas} />
        {stops.map((s) => (
          <button
            key={s.id}
            type="button"
            style={at(...(s.pin ?? ([s.x, s.z] as const)))}
            title={s.name}
            aria-label={`Go to ${s.name}`}
            onClick={() => go(s.id)}
          >
            {s.icon}
          </button>
        ))}
        {who.map((w, i) => (
          <i
            key={i}
            data-you={w.you || undefined}
            style={{
              ...at(w.x, w.z),
              transform: `translate(-50%, -50%) rotate(${Math.PI - w.yaw}rad)`,
            }}
          />
        ))}
      </div>
      <div className={styles.row} role="group" aria-label="U-Bahn stops">
        {stops.map((s) => (
          <button
            key={s.id}
            type="button"
            className="ui-btn"
            onClick={() => go(s.id)}
          >
            {s.icon} {s.name}
          </button>
        ))}
      </div>
      <p className={styles.small}>
        You are there at once.{" "}
        <button type="button" className="ui-link" onClick={() => void here()}>
          Copy a link to this place
        </button>
      </p>
    </>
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
