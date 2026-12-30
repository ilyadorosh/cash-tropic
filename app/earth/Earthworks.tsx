"use client";

import { type PointerEvent, useEffect, useRef, useState } from "react";
import { RING } from "./land";
import type { Kind } from "./machines";
import { HOLD, NX, NZ, type Piece, STONE } from "./matter";
import {
  CALLS,
  createSite,
  cubic,
  type Facts,
  HAND,
  MACHINES,
  type Reading,
  type Site,
  type Talk,
} from "./site";
import { WISHES } from "./plan";
import { STOPS } from "./signs";
import { ALL_PIECES } from "./town";
import styles from "./earth.module.scss";

const KEYS: Record<string, string> = {
  w: "up",
  arrowup: "up",
  s: "down",
  arrowdown: "down",
  a: "left",
  arrowleft: "left",
  d: "right",
  arrowright: "right",
  " ": "dig",
  x: "dump",
  r: "rise",
  f: "sink",
};
/** On foot the hands do the digging, and Space is for jumping. */
const FEET: Record<string, string> = { ...KEYS, " ": "rise", f: "dig" };

export default function Earthworks() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const site = useRef<Site | null>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const [ready, setReady] = useState(false);
  const [broken, setBroken] = useState("");
  const [kind, setKind] = useState<Kind>("foot");
  const [chosen, setChosen] = useState("Floor");
  const [mine, setMine] = useState<Piece | null>(null);
  const [block, setBlock] = useState(STONE);
  const [locked, setLocked] = useState(false);
  /** The code from a friend's link, until you go there or stay home. */
  const [invited, setInvited] = useState("");
  const [going, setGoing] = useState("");
  const [meeting, setMeeting] = useState(false);
  const [link, setLink] = useState("");
  const [reading, setReading] = useState<Reading | null>(null);
  const [plan, setPlan] = useState<Talk | null>(null);
  const [map, setMap] = useState(false);
  const [writing, setWriting] = useState(false);
  const [said, setSaid] = useState("");
  const [touch, setTouch] = useState(false);
  const [facts, setFacts] = useState<Facts>({
    load: 0,
    parts: 0,
    closed: false,
    under: false,
    near: "",
    others: 0,
    role: "alone",
  });

  useEffect(() => {
    setTouch(matchMedia("(pointer: coarse)").matches);
    setInvited(new URLSearchParams(location.search).get("with") ?? "");
    let s: Site;
    try {
      s = createSite(canvas.current!, over.current!, {
        facts: (f) =>
          setFacts((old) =>
            old.load === f.load &&
            old.parts === f.parts &&
            old.closed === f.closed &&
            old.under === f.under &&
            old.near === f.near &&
            old.others === f.others &&
            old.role === f.role
              ? old
              : f,
          ),
        say: setSaid,
        plan: setPlan,
        read: (sign) => {
          setReading(sign);
          // There are links to click on.
          if (sign) document.exitPointerLock?.();
        },
        kind: (k) => {
          setKind(k);
          if (k !== "foot") document.exitPointerLock?.();
        },
        broken: (why) => {
          setReady(false);
          setBroken(why || "It can't be drawn here.");
        },
      });
    } catch (e) {
      setBroken(e instanceof Error ? e.message : "It can't be drawn here.");
      return;
    }
    site.current = s;
    if (process.env.NODE_ENV !== "production") (window as any).__site = s;
    void s.open().then((k) => {
      if (!k) return;
      setKind(k);
      setReady(true);
      // A link can lead straight to a place.
      const at = new URLSearchParams(location.search).get("at");
      if (at && s.travel(at)) {
        setKind("foot");
        history.replaceState(null, "", "/game?mode=earth");
      }
    });
    const typing = (e: KeyboardEvent) =>
      (e.target as HTMLElement).closest?.("input, textarea, select");
    const down = (e: KeyboardEvent) => {
      if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      const what = (s.mode() === "foot" ? FEET : KEYS)[key];
      if (what) {
        // Space would also press the button you clicked last.
        e.preventDefault();
        if (!e.repeat) s.hold(what, true);
      } else if (/^[1-7]$/.test(key)) choose(MACHINES[Number(key) - 1].id);
      else if (key === "e") s.act();
      else if (key === "m") {
        document.exitPointerLock?.();
        setMap((on) => !on);
      } else if (key === "g") s.ask();
      else if (key === "t") {
        document.exitPointerLock?.();
        e.preventDefault();
        setWriting(true);
      } else if (key === "escape") {
        s.close();
        setMap(false);
        setWriting(false);
      } else if (key === "q") {
        if (s.mode() !== "foot") return s.turn();
        // The next thing to build with.
        setBlock((old) => {
          const i = HAND.findIndex((h) => h.m === old);
          const next = HAND[(i + 1) % HAND.length].m;
          s.block(next);
          return next;
        });
      } else if (key === "c") copy();
    };
    const up = (e: KeyboardEvent) => {
      // It may have been pressed on foot and let go in a machine.
      const key = e.key.toLowerCase();
      if (KEYS[key]) s.hold(KEYS[key], false);
      if (FEET[key]) s.hold(FEET[key], false);
    };
    // With the mouse caught, it looks around by itself, and its buttons work.
    const caught = () => {
      const on = document.pointerLockElement === canvas.current;
      setLocked(on);
      if (!on) ["dig", "dump"].forEach((w) => s.hold(w, false));
    };
    const free = (e: MouseEvent) => {
      if (document.pointerLockElement === canvas.current)
        s.look(e.movementX * 0.45, e.movementY * 0.45);
    };
    const click = (on: boolean) => (e: MouseEvent) => {
      if (document.pointerLockElement !== canvas.current) return;
      if (e.button === 0) s.hold("dig", on);
      if (e.button === 2) s.hold("dump", on);
    };
    const press = click(true);
    const release = click(false);
    document.addEventListener("pointerlockchange", caught);
    document.addEventListener("mousemove", free);
    document.addEventListener("mousedown", press);
    document.addEventListener("mouseup", release);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      document.removeEventListener("pointerlockchange", caught);
      document.removeEventListener("mousemove", free);
      document.removeEventListener("mousedown", press);
      document.removeEventListener("mouseup", release);
      s.free();
      site.current = null;
    };
    // The handlers only touch refs and setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Somebody came: the panel makes room for them.
  const company = facts.others > 0;
  useEffect(() => {
    if (company) setMeeting(false);
  }, [company]);

  useEffect(() => {
    if (!said) return;
    const t = setTimeout(() => setSaid(""), 4000);
    return () => clearTimeout(t);
  }, [said]);

  function choose(next: Kind) {
    site.current?.use(next);
    setKind(next);
  }
  function copy() {
    const s = site.current;
    if (!s) return;
    const got = s.copy();
    if (!got) return setSaid("There is nothing to copy here.");
    choose("lifter");
    setMine(got);
    setChosen("Your copy");
    setSaid(`Copied ${cubic(got.cost)}. Fly on and place it anywhere.`);
  }
  const share = async () => {
    setGoing("Opening your land…");
    try {
      const room = await site.current!.invite();
      setLink(`${location.origin}/game?mode=earth&with=${room}`);
      setGoing("");
    } catch (e) {
      setGoing(e instanceof Error ? e.message : "That didn't work.");
    }
  };
  const send = async () => {
    try {
      if (touch && navigator.share)
        await navigator.share({ title: "Dig with me", url: link });
      else {
        await navigator.clipboard.writeText(link);
        setSaid("Copied. Send it to a friend.");
      }
    } catch {
      // They changed their mind, or the link has to be copied by hand.
    }
  };
  /** The code leaves the address bar, so a reload brings you home. */
  const home = () => {
    setInvited("");
    setGoing("");
    history.replaceState(null, "", "/game?mode=earth");
  };
  const join = async () => {
    setGoing("Knocking…");
    try {
      await site.current!.visit(invited, (part) =>
        setGoing(
          part < 0
            ? "The land arrived damaged. Try again."
            : `Bringing the land over: ${Math.round(part * 100)}%`,
        ),
      );
      home();
      setSaid("You are on your friend's land. Dig!");
    } catch (e) {
      setGoing(e instanceof Error ? e.message : "That didn't work.");
    }
  };
  const take = (name: string, p: Piece) => {
    site.current?.piece(p);
    setChosen(name);
  };

  // One finger looks around, two bring it closer.
  const press = (e: PointerEvent) => {
    if (document.pointerLockElement) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const slide = (e: PointerEvent) => {
    const all = fingers.current;
    const was = all.get(e.pointerId);
    if (!was) return;
    const now = { x: e.clientX, y: e.clientY };
    if (all.size === 1) site.current?.look(now.x - was.x, now.y - was.y);
    else {
      const other = Array.from(all).find(([id]) => id !== e.pointerId)![1];
      const far = (p: { x: number; y: number }) =>
        Math.hypot(p.x - other.x, p.y - other.y);
      site.current?.zoom(far(was) / Math.max(1, far(now)));
    }
    all.set(e.pointerId, now);
  };
  const lift = (e: PointerEvent) => fingers.current.delete(e.pointerId);
  const grab = () => {
    if (touch || kind !== "foot" || document.pointerLockElement) return;
    // Some browsers say no, or answer later. Dragging works either way.
    const asked: unknown = canvas.current?.requestPointerLock?.();
    if (asked instanceof Promise) asked.catch(() => {});
  };

  const lifter = kind === "lifter";
  const foot = kind === "foot";
  const holdable = (what: string, label: string, key: string) => (
    <button
      type="button"
      className="ui-btn"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        site.current?.hold(what, true);
      }}
      onPointerUp={() => site.current?.hold(what, false)}
      onPointerCancel={() => site.current?.hold(what, false)}
      onLostPointerCapture={() => site.current?.hold(what, false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
      {!touch && <kbd>{key}</kbd>}
    </button>
  );
  const goals: Record<Kind, string> = {
    foot: "Look around in the museum next door, or take the U-Bahn from the map. Everything here is yours to change.",
    car: "Drive up to the castle, or out to the village.",
    drone:
      "It fits through windows and tunnels. Copy takes the house next to it along.",
    wheel:
      "Hold Dig and drive into a hill, or a house. Dump puts it down again.",
    dozer: "Hold Dig and drive. The blade makes everything level.",
    borer: facts.closed
      ? "The collider runs. The land is yours."
      : facts.parts
        ? `Ring ${Math.floor((facts.parts / RING.parts) * 100)}% dug. Hold Dig and drive along the lights.`
        : "Under the meadow lies a ring of lights. Hold Dig and Down to dive to it.",
    lifter: "Place floors on floors, or copy what already stands.",
  };
  const act = foot
    ? reading
      ? "Close"
      : facts.near
    : kind === "drone"
      ? "Land"
      : "Get out";

  const fresh = (
    <button
      type="button"
      className="ui-link"
      onClick={() => {
        if (
          !window.confirm("Start over with fresh land? This one is gone then.")
        )
          return;
        void site.current?.again();
        setMine(null);
      }}
    >
      New land
    </button>
  );

  return (
    <div className={`ui ${styles.root}`}>
      <canvas
        ref={canvas}
        className={styles.world}
        onClick={grab}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={press}
        onPointerMove={slide}
        onPointerUp={lift}
        onPointerCancel={lift}
        onWheel={(e) => site.current?.zoom(Math.exp(e.deltaY * 0.001))}
        aria-label="A valley with an old town, a museum and a campus you can walk, dig and build in"
      />
      <canvas ref={over} className={styles.over} />
      {!ready && <p className={styles.wait}>{broken || "Shaping the land…"}</p>}
      <div className={styles.top}>
        <div className={styles.machines} role="group" aria-label="Machines">
          {MACHINES.map((m, i) => (
            <button
              key={m.id}
              type="button"
              className="ui-btn"
              aria-pressed={kind === m.id}
              aria-label={m.name}
              title={`${m.name} (${i + 1})`}
              onClick={() => choose(m.id)}
            >
              <span aria-hidden="true">{m.icon}</span>
              {kind === m.id && <b>{m.name}</b>}
            </button>
          ))}
        </div>
        <div className={styles.friends}>
          <button
            type="button"
            className="ui-btn"
            aria-expanded={meeting}
            onClick={() => setMeeting(!meeting)}
          >
            👥{" "}
            {facts.role === "alone"
              ? "Dig together"
              : `${facts.others + 1} here`}
          </button>
          <button
            type="button"
            className="ui-btn"
            title="Where is what? (M)"
            onClick={() => setMap(true)}
          >
            🗺️ Map
          </button>
          <button
            type="button"
            className="ui-btn"
            title="Ask the neighbours about what you look at (G)"
            onClick={() => site.current?.ask()}
          >
            📣 Ask
          </button>
          <button
            type="button"
            className="ui-btn"
            title="Write a sign (T)"
            onClick={() => setWriting(true)}
          >
            ✍️ Sign
          </button>
          {facts.others > 0 &&
            CALLS.map((c, i) => (
              <button
                key={c}
                type="button"
                className="ui-btn"
                aria-label={`Call ${c}`}
                onClick={() => site.current?.call(i)}
              >
                {c}
              </button>
            ))}
        </div>
        {meeting && (
          <div className={styles.facts}>
            {facts.role === "guest" ? (
              <p>
                This is your friend&apos;s land. Yours is safe at home.{" "}
                <button
                  type="button"
                  className="ui-btn"
                  onClick={() => {
                    setMeeting(false);
                    void site.current?.goHome();
                  }}
                >
                  Go home
                </button>
              </p>
            ) : link ? (
              <>
                <p>
                  Your land is open as long as this page is. Up to five friends
                  can come.
                </p>
                <input
                  className={styles.link}
                  readOnly
                  value={link}
                  aria-label="Link to your land"
                  onFocus={(e) => e.currentTarget.select()}
                />
                <div className={styles.friends}>
                  <button
                    type="button"
                    className="ui-btn ui-go"
                    onClick={() => void send()}
                  >
                    {touch ? "Send link" : "Copy link"}
                  </button>
                  <button
                    type="button"
                    className="ui-btn"
                    onClick={() => {
                      site.current?.closeUp();
                      setLink("");
                    }}
                  >
                    Close my land
                  </button>
                </div>
              </>
            ) : (
              <>
                <p>
                  Friends with your link dig on this land with you. Your
                  browsers talk to each other directly, so you can see each
                  other&apos;s internet address. Only send it to people you
                  trust.
                </p>
                <button
                  type="button"
                  className="ui-btn ui-go"
                  onClick={() => void share()}
                >
                  Open my land
                </button>
                {going && <p role="status">{going}</p>}
              </>
            )}
          </div>
        )}
        {plan && !meeting && (
          <Agree plan={plan} drop={() => site.current?.drop()} />
        )}
        <div className={styles.facts} hidden={meeting || !!plan}>
          <span
            className={styles.load}
            data-full={facts.load >= HOLD || undefined}
          >
            <i style={{ width: `${(facts.load / HOLD) * 100}%` }} />
            <b>{cubic(facts.load)}</b> on board
          </span>
          <p>
            <b className={styles.name}>
              {MACHINES.find((m) => m.id === kind)!.name}.{" "}
            </b>
            {goals[kind]} {touch && facts.role === "alone" && fresh}
          </p>
        </div>
      </div>
      {ready && invited && (
        <div className={styles.invited}>
          <div className="ui-win">
            <h2>A friend invites you to dig</h2>
            <p>
              You go to their land, and yours stays safe at home. Your browsers
              talk to each other directly, so you can see each other&apos;s
              internet address.
            </p>
            {going && <p role="status">{going}</p>}
            <div className={styles.friends}>
              <button
                type="button"
                className="ui-btn ui-go"
                disabled={/…$|%$/.test(going)}
                onClick={() => void join()}
              >
                Go there
              </button>
              <button type="button" className="ui-btn" onClick={home}>
                Stay home
              </button>
            </div>
          </div>
        </div>
      )}
      {reading && (
        <Card
          sign={reading}
          close={() => site.current?.close()}
          erase={() => site.current?.erase(reading)}
        />
      )}
      {map && (
        <Atlas
          site={site.current!}
          close={() => setMap(false)}
          go={(id) => {
            site.current?.travel(id);
            setKind("foot");
            setMap(false);
          }}
          say={setSaid}
        />
      )}
      {writing && (
        <Write
          close={() => setWriting(false)}
          save={(title, text) => {
            site.current?.write(title, text);
            setWriting(false);
            setSaid("Your sign stands. Everybody here can read it.");
          }}
        />
      )}
      <p className={styles.said} role="status" data-on={!!said || undefined}>
        {said}
      </p>
      {touch && <Stick move={(x, y) => site.current?.stick(x, y)} />}
      <div className={styles.hands}>
        {foot && (
          <div className={styles.pieces} role="group" aria-label="Material">
            {HAND.map((h) => (
              <button
                key={h.name}
                type="button"
                className="ui-btn"
                aria-pressed={block === h.m}
                onClick={() => {
                  setBlock(h.m);
                  site.current?.block(h.m);
                }}
              >
                {h.name}
              </button>
            ))}
          </div>
        )}
        {kind === "drone" && (
          <div className={styles.pieces}>
            <button type="button" className="ui-btn" onClick={copy}>
              Copy{!touch && <kbd>C</kbd>}
            </button>
          </div>
        )}
        {lifter && (
          <div className={styles.pieces} role="group" aria-label="Pieces">
            {ALL_PIECES.map((p) => (
              <button
                key={p.name}
                type="button"
                className="ui-btn"
                aria-pressed={chosen === p.name}
                onClick={() => take(p.name, p.piece)}
              >
                {p.name}
              </button>
            ))}
            {mine && (
              <button
                type="button"
                className="ui-btn"
                aria-pressed={chosen === "Your copy"}
                onClick={() => take("Your copy", mine)}
              >
                Your copy
              </button>
            )}
            <button type="button" className="ui-btn" onClick={copy}>
              Copy{!touch && <kbd>C</kbd>}
            </button>
            <button
              type="button"
              className="ui-btn"
              onClick={() => site.current?.turn()}
            >
              Turn{!touch && <kbd>Q</kbd>}
            </button>
          </div>
        )}
        <div className={styles.main}>
          {act && (
            <button
              type="button"
              className="ui-btn ui-go"
              onClick={() => site.current?.act()}
            >
              {act}
              {!touch && <kbd>E</kbd>}
            </button>
          )}
          {foot ? (
            <>
              {holdable("rise", "Jump", "Space")}
              {holdable("dig", "Dig", locked ? "Click" : "F")}
              {holdable("dump", "Build", locked ? "Right click" : "X")}
            </>
          ) : (
            <>
              {kind !== "dozer" &&
                kind !== "car" &&
                holdable("rise", "Up", "R")}
              {kind !== "car" &&
                kind !== "drone" &&
                holdable("dig", "Dig", "Space")}
              {kind !== "dozer" &&
                kind !== "car" &&
                holdable("sink", "Down", "F")}
              {kind !== "car" &&
                kind !== "drone" &&
                holdable("dump", lifter ? "Place" : "Dump", "X")}
            </>
          )}
        </div>
      </div>
      {!touch && (
        <p className={styles.help}>
          {foot
            ? locked
              ? "WASD to walk, Q for another material, Esc lets the mouse go."
              : "WASD to walk. Click the picture to look with the mouse."
            : "WASD to steer, drag to look, wheel to zoom."}{" "}
          {facts.role === "alone" && fresh}
        </p>
      )}
    </div>
  );
}

/** Who wants what, and how much of it is there. */
function Agree({ plan, drop }: { plan: Talk; drop(): void }) {
  const heard = plan.all.filter((w) => w.heard).length;
  const glad = plan.all.filter((w) => w.happy).length;
  return (
    <div className={styles.facts}>
      <b>📣 {plan.what === "house" ? "This house" : "This place"}</b>{" "}
      {heard < plan.all.length
        ? `Listen to everybody: ${heard} of ${plan.all.length}`
        : `${glad} of ${plan.all.length} have their wish`}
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
function Card({
  sign,
  close,
  erase,
}: {
  sign: Reading;
  close(): void;
  erase(): void;
}) {
  return (
    <article className={`ui-win ${styles.card}`}>
      <button
        type="button"
        className="ui-btn"
        aria-label="Close"
        onClick={close}
      >
        ✕
      </button>
      <h2>{sign.title}</h2>
      <p className={sign.own ? undefined : styles.german} lang="de">
        {sign.de}{" "}
        {!sign.own && "speechSynthesis" in window && (
          <button
            type="button"
            className="ui-link"
            aria-label="Listen"
            onClick={() => aloud(sign.de)}
          >
            🔊
          </button>
        )}
      </p>
      {sign.en && <p>{sign.en}</p>}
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
        <p className={styles.friends}>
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
    </article>
  );
}

function Atlas({
  site,
  go,
  close,
  say,
}: {
  site: Site;
  go(id: string): void;
  close(): void;
  say(text: string): void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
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
    const stop = [...STOPS].sort((a, b) => far(a) - far(b))[0];
    const url = `${location.origin}/game?mode=earth&at=${stop.id}`;
    try {
      await navigator.clipboard.writeText(url);
      say(`Copied: a link straight to ${stop.name}.`);
    } catch {
      say(url);
    }
  };
  return (
    <div className={styles.invited} onClick={close}>
      <div
        className={`ui-win ${styles.map}`}
        role="dialog"
        aria-label="Map"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.paper}>
          <canvas ref={canvas} />
          {STOPS.map((s) => (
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
        <div className={styles.friends} role="group" aria-label="U-Bahn stops">
          {STOPS.map((s) => (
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
        <p>
          The U-Bahn takes you there at once.{" "}
          <button type="button" className="ui-link" onClick={() => void here()}>
            Copy a link to this place
          </button>
        </p>
      </div>
    </div>
  );
}

function Write({
  save,
  close,
}: {
  save(title: string, text: string): void;
  close(): void;
}) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  return (
    <div className={styles.invited}>
      <form
        className="ui-win"
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim()) save(title.trim(), text.trim());
        }}
      >
        <h2>Write a sign</h2>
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
          rows={4}
          placeholder="Tell its story."
          aria-label="Text"
          onChange={(e) => setText(e.target.value)}
        />
        <p>
          It stands right in front of you. Friends who dig here can read it.
        </p>
        <div className={styles.friends}>
          <button
            type="submit"
            className="ui-btn ui-go"
            disabled={!title.trim()}
          >
            Put it up
          </button>
          <button type="button" className="ui-btn" onClick={close}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

function Stick({ move }: { move(x: number, y: number): void }) {
  const [at, setAt] = useState({ x: 0, y: 0 });
  const go = (e: PointerEvent) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const box = e.currentTarget.getBoundingClientRect();
    let x = (e.clientX - box.left) / (box.width / 2) - 1;
    let y = (e.clientY - box.top) / (box.height / 2) - 1;
    const far = Math.hypot(x, y);
    if (far > 1) {
      x /= far;
      y /= far;
    }
    setAt({ x, y });
    // The middle is quiet, so a resting thumb stands still.
    const calm = (v: number) => (Math.abs(v) < 0.16 ? 0 : v);
    move(calm(x), calm(y));
  };
  const rest = () => {
    setAt({ x: 0, y: 0 });
    move(0, 0);
  };
  return (
    <div
      className={styles.stick}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        go(e);
      }}
      onPointerMove={go}
      onPointerUp={rest}
      onPointerCancel={rest}
    >
      <i style={{ transform: `translate(${at.x * 38}px, ${at.y * 38}px)` }} />
    </div>
  );
}
