"use client";

import { useEffect, useRef, useState } from "react";
import { keepPicture } from "@/app/looks/card";
import Postcard, { type Shot } from "@/app/looks/Postcard";
import { FOUND, TRAVEL } from "./found";
import { createCave, type Place, SPELLS, type State } from "./sim";
import { createView, type Paint } from "./view";
import { STUFF, type Wish } from "./wish";
import styles from "./cave.module.scss";

const ZONES = ["The depths", "The crossing", "Heaven's gate"];
const IDEAS = ["Make it rain gold", "Flood the cave", "Dig me a way down"];
const STEP = 1000 / 60;

interface Vitals {
  hp: number;
  mana: number;
  lev: number;
  gold: number;
  depth: number;
  below: number;
  state: State;
}
const START: Vitals = {
  hp: 100,
  mana: 100,
  lev: 100,
  gold: 0,
  depth: 1,
  below: 0,
  state: "title",
};

type Engine = ReturnType<typeof createCave>;

/** What you carry home from a road, and how far you got. */
export interface Trip {
  at: number;
  kept: string[];
}
/** A road through real places, instead of a random mountain. */
export interface Road {
  title: string;
  lede: string;
  end: string;
  key: string;
  ideas: string[];
  places: Place[];
  paint: Paint;
}

const packed = (key: string): Trip => {
  try {
    const t = JSON.parse(localStorage.getItem(key) ?? "null");
    if (t && Number.isInteger(t.at) && Array.isArray(t.kept)) return t;
  } catch {
    // An unreadable bag is an empty bag.
  }
  return { at: 1, kept: [] };
};

export default function Cave({
  onLeave,
  road,
}: {
  onLeave(): void;
  road?: Road;
}) {
  const [trip, setTrip] = useState<Trip>({ at: 1, kept: [] });
  const [news, setNews] = useState<{ title: string; text: string }>();
  const mount = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine>();
  const field = useRef<HTMLInputElement>(null);
  const [vitals, setVitals] = useState(START);
  const [spell, setSpell] = useState(0);
  const [stick, setStick] = useState<{ x: number; y: number }>();
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [touch, setTouch] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState("");
  const [asking, setAsking] = useState(false);
  const [broken, setBroken] = useState(false);
  const [asked, setAsked] = useState("");
  const [shot, setShot] = useState<Shot>();
  const picture = useRef<() => HTMLCanvasElement>();

  useEffect(() => {
    const box = mount.current!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTouch(matchMedia("(pointer: coarse)").matches);
    const bag = road ? packed(road.key) : { at: 1, kept: [] };
    if (road && bag.at > road.places.length) bag.at = 1;
    setTrip(bag);
    const cave = createCave({ calm, places: road?.places, from: bag.at });
    let view: ReturnType<typeof createView>;
    try {
      view = createView(box, cave, road?.paint);
    } catch {
      setBroken(true);
      return;
    }
    engine.current = cave;
    picture.current = () => {
      view.draw(performance.now() / 1000);
      return keepPicture(view.canvas);
    };
    if (process.env.NODE_ENV === "development")
      (window as unknown as { cave: Engine }).cave = cave;

    const { input } = cave;
    const keys = new Set<string>();
    const thumb = { id: -1, x: 0, y: 0, dx: 0, dy: 0 };
    let aimer = -1;
    let cursor: { x: number; y: number } | undefined;

    const read = () => {
      const on = (...codes: string[]) => codes.some((c) => keys.has(c));
      let mx = +on("KeyD", "ArrowRight") - +on("KeyA", "ArrowLeft");
      let up = on("KeyW", "Space", "ArrowUp");
      let down = on("KeyS", "ArrowDown");
      if (thumb.id >= 0) {
        if (Math.abs(thumb.dx) > 8) mx += thumb.dx / 42;
        up ||= thumb.dy < -22;
        down ||= thumb.dy > 22;
      }
      input.mx = Math.max(-1, Math.min(1, mx));
      input.up = up;
      input.down = down;
      input.aiming = Boolean(cursor);
      const at = cursor && view.point(cursor.x, cursor.y);
      if (at) Object.assign(cave.aim, at);
    };

    const down = (e: PointerEvent) => {
      cave.initAudio();
      (document.activeElement as HTMLElement | null)?.blur?.();
      if (e.pointerType === "mouse") {
        cursor = { x: e.clientX, y: e.clientY };
        if (e.button === 0) input.fire = true;
        return;
      }
      if (cave.state !== "play") return;
      e.preventDefault();
      if (thumb.id < 0 && e.clientX < innerWidth * 0.42) {
        Object.assign(thumb, {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          dx: 0,
          dy: 0,
        });
        setStick({ x: e.clientX, y: e.clientY });
        setKnob({ x: 0, y: 0 });
      } else if (aimer < 0) {
        aimer = e.pointerId;
        cursor = { x: e.clientX, y: e.clientY };
        input.fire = true;
      }
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === "mouse" || e.pointerId === aimer)
        cursor = { x: e.clientX, y: e.clientY };
      else if (e.pointerId === thumb.id) {
        const dx = e.clientX - thumb.x;
        const dy = e.clientY - thumb.y;
        const k = Math.min(1, 48 / (Math.hypot(dx, dy) || 1));
        thumb.dx = dx * k;
        thumb.dy = dy * k;
        setKnob({ x: thumb.dx, y: thumb.dy });
      }
    };
    const up = (e: PointerEvent) => {
      if (e.pointerType === "mouse") input.fire = false;
      if (e.pointerId === aimer) {
        aimer = -1;
        input.fire = false;
      }
      if (e.pointerId === thumb.id) {
        thumb.id = -1;
        thumb.dx = thumb.dy = 0;
        setStick(undefined);
      }
    };
    const choose = (i: number) => {
      cave.select(i);
      setSpell(cave.spell);
    };
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest?.("input, textarea, select")) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === "KeyT" && cave.state === "play") {
        e.preventDefault();
        setAsking(true);
        field.current?.focus();
        return;
      }
      // A focused button keeps its own space bar.
      if (el?.closest?.("button, a") && e.code === "Space") return;
      if (/^(Space|Arrow)/.test(e.code)) e.preventDefault();
      keys.add(e.code);
      if (/^Digit[1-5]$/.test(e.code)) choose(Number(e.code.slice(5)) - 1);
      if (e.code === "KeyQ") choose(cave.spell - 1);
      if (e.code === "KeyE") choose(cave.spell + 1);
    };
    const keyUp = (e: KeyboardEvent) => keys.delete(e.code);
    const still = () => {
      keys.clear();
      input.fire = false;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      choose(cave.spell + (e.deltaY > 0 ? 1 : -1));
    };
    const noMenu = (e: Event) => e.preventDefault();

    const { canvas } = view;
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("wheel", wheel, { passive: false });
    canvas.addEventListener("contextmenu", noMenu);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", keyUp);
    window.addEventListener("blur", still);
    window.addEventListener("focusin", still);
    // A new size wipes the canvas, so it is drawn again in the same breath.
    const sizer = new ResizeObserver(() => {
      view.resize();
      view.draw(performance.now() / 1000);
    });
    sizer.observe(box);

    let raf = 0;
    let last = performance.now();
    let owed = 0;
    let slow = 0;
    let shown = "";
    let place = 0;
    let taken = false;
    /** Remembers the road at every gate and every keepsake. */
    const travel = () => {
      const now = cave.place;
      if (!road || !now || cave.state === "title") return;
      const won = cave.state === "won";
      const next = won ? road.places.length + 1 : cave.depth;
      const found = cave.keep.taken;
      if (next === place && found === taken) return;
      const { icon, name, story } = now.keepsake;
      if (found && !taken && next === place)
        setNews({ title: `${icon} You found ${name}`, text: story });
      else if (!won)
        setNews({ title: `${now.name}, ${now.local}`, text: now.hello });
      place = next;
      taken = found;
      bag.at = next;
      if (found && !bag.kept.includes(now.id)) bag.kept.push(now.id);
      setTrip({ ...bag, kept: [...bag.kept] });
      try {
        localStorage.setItem(road.key, JSON.stringify(bag));
      } catch {
        // Then it is a trip without souvenirs.
      }
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const took = now - last;
      last = now;
      owed += Math.min(100, took);
      read();
      let ticks = 0;
      while (owed >= STEP && ticks < 3) {
        cave.tick(view.size.w, view.size.h);
        owed -= STEP;
        ticks++;
      }
      if (ticks === 3) owed = 0;
      // A second and a half of stutter buys fewer pixels.
      slow = took > 24 && took < 200 ? slow + took : Math.max(0, slow - 8);
      if (slow > 1500) {
        slow = 0;
        view.ease();
      }

      view.draw(now / 1000);
      travel();

      const h = cave.hero;
      const next: Vitals = {
        hp: Math.max(0, Math.ceil(h.hp)),
        mana: Math.floor(h.mana),
        lev: Math.floor(h.lev / 4) * 4,
        gold: h.gold,
        depth: cave.depth,
        below: Math.max(0, Math.round((cave.portal.y - h.y - 3) / 5) * 5),
        state: cave.state,
      };
      const id = Object.values(next).join();
      if (id !== shown) {
        shown = id;
        setVitals(next);
      }
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      sizer.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("wheel", wheel);
      canvas.removeEventListener("contextmenu", noMenu);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("blur", still);
      window.removeEventListener("focusin", still);
      cave.hush();
      view.dispose();
      engine.current = undefined;
    };
  }, [road]);

  const grant = (wish: Wish) => {
    const cave = engine.current;
    if (!cave || cave.state !== "play") return;
    const { hero, portal, aim } = cave;
    const x = hero.x + 2;
    const y = hero.y + 3;
    const side = aim.x >= x ? 1 : -1;
    // Nothing burns or blows up in a real town.
    if (road) {
      wish.blast = false;
      if (wish.pour && !["water", "sand", "gold", "steam"].includes(wish.pour))
        wish.pour = undefined;
    }
    if (wish.heal) {
      hero.hp = hero.max;
      hero.mana = 100;
      hero.burn = 0;
    }
    if (wish.tunnel) cave.tunnel(110);
    if (wish.blast) cave.explode(x + side * 26, y, 13, 50);
    if (wish.pour) {
      const n = wish.amount ?? 250;
      const wide = 10 + Math.sqrt(n);
      const [cx, cy] =
        wish.where === "gate"
          ? [portal.x, portal.y - 6]
          : wish.where === "ahead"
            ? [x + side * (wide + 8), y - 12]
            : [x, y - 26];
      cave.pour(STUFF[wish.pour], n, cx, cy, wide);
    }
  };

  const ask = async (say: string) => {
    if (busy || !say.trim()) return;
    setBusy(true);
    setAnswer("");
    setAsked("");
    try {
      const res = await fetch("/api/game/mind", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          place: "cave",
          say,
          sight: {
            ...(here
              ? { under: `${here.name}, Ukraine, about 2011` }
              : { health: vitals.hp }),
            gold: vitals.gold,
            gate: `${vitals.depth} of ${gates}`,
            cellsToGate: vitals.below,
          },
        }),
      });
      const wish = await res.json();
      if (!res.ok) throw new Error(wish.error);
      grant(wish);
      setAsked(say);
      setAnswer(wish.say || "Done.");
      setText("");
    } catch (e) {
      setAnswer(
        e instanceof Error && e.message ? `${e.message}.` : "No answer.",
      );
    }
    setBusy(false);
    setAsking(false);
    field.current?.blur();
  };

  useEffect(() => {
    if (!answer) return;
    const id = window.setTimeout(() => setAnswer(""), 14000);
    return () => window.clearTimeout(id);
  }, [answer]);

  useEffect(() => {
    if (!news) return;
    const id = window.setTimeout(() => setNews(undefined), 13000);
    return () => window.clearTimeout(id);
  }, [news]);

  const { state } = vitals;
  const tools = engine.current?.tools ?? SPELLS;
  const gates = road?.places.length ?? 3;
  const here = road?.places[vitals.depth - 1];
  const kept = road?.places.filter((p) => trip.kept.includes(p.id)) ?? [];
  const goesOn = Boolean(road && state === "title" && here && trip.at > 1);
  const snap = (top: string, bottom: string) => {
    if (picture.current) setShot({ picture: picture.current(), top, bottom });
  };
  const begin = () => {
    engine.current?.initAudio();
    engine.current?.start();
    // Space should jump now, not press this button again.
    (document.activeElement as HTMLElement | null)?.blur();
  };
  /** Up into the city, with whatever you carry. */
  const leave = (up = false) => {
    if (vitals.gold > 0 && state !== "dead") {
      try {
        const before = Number(localStorage.getItem(FOUND)) || 0;
        localStorage.setItem(FOUND, String(before + vitals.gold));
      } catch {
        // The gold stays in the mountain.
      }
    }
    if (up) window.dispatchEvent(new CustomEvent(TRAVEL, { detail: "cosmos" }));
    else onLeave();
  };

  const title = state === "dead" ? "Try again" : (road?.title ?? "Undercity");
  const lede = road
    ? state === "won"
      ? road.end
      : road.lede
    : state === "dead"
      ? `You fell in ${ZONES[vitals.depth - 1]}, and ${vitals.gold} gold fell with you.`
      : state === "won"
        ? `Three gates, ${vitals.gold} gold, and you. The city will change it into money.`
        : "Every grain falls, flows or burns. Three gates lie below you. Dig, blast and wish your way down, and leave while you still have your gold.";
  const help = touch
    ? [
        ["Left thumb", "walk, push up to float, down to dive"],
        ["Right thumb", "hold to aim and cast"],
      ]
    : [
        ["A D", "walk"],
        ["W or Space", "jump, hold to float"],
        ["S", "dive in water"],
        ["Mouse", "aim, hold to cast"],
        [`1 to ${tools.length}`, road ? "change tool" : "change spell"],
        ["T", "make a wish"],
      ];

  return (
    <div
      className={`ui ${styles.root}`}
      data-state={state}
      data-touch={touch}
      data-road={Boolean(road)}
    >
      <div ref={mount} className={styles.cave} />
      {state === "play" && (
        <>
          <dl className={styles.vitals}>
            {(
              [
                ["❤️", "Health", vitals.hp],
                ["💧", "Mana", vitals.mana],
                ["🪶", "Float", vitals.lev],
              ] as const
            )
              // Nothing on a road can hurt you, so there is nothing to count.
              .filter(([, name]) => !road || name !== "Health")
              .map(([icon, name, value]) => (
                <div key={name} data-kind={name}>
                  <dt aria-label={name}>{icon}</dt>
                  <dd>
                    <i style={{ transform: `scaleX(${value / 100})` }} />
                    <span>{value}</span>
                  </dd>
                </div>
              ))}
          </dl>
          <div className={styles.stats}>
            <b>{vitals.gold} gold</b>
            <span>
              {here
                ? `${here.name}, ${vitals.depth} of ${gates}`
                : `Gate ${vitals.depth} of ${gates}`}
              {vitals.below > 5 ? `, ${vitals.below} below` : ", near"}
            </span>
            <button type="button" className="ui-link" onClick={() => leave()}>
              {vitals.gold > 0 ? "Leave with it" : "Leave"}
            </button>
          </div>

          <div role="status" className={styles.voice}>
            {news && !answer && (
              <p>
                <b>{news.title}</b>
                {news.text}
              </p>
            )}
            {answer && (
              <p>
                {answer}
                {asked && (
                  <button
                    type="button"
                    className="ui-link"
                    onClick={() => snap(asked, answer)}
                  >
                    📸 Postcard
                  </button>
                )}
              </p>
            )}
          </div>

          <div className={styles.foot} data-asking={asking}>
            <div
              className={styles.spells}
              role="group"
              aria-label={road ? "Tools" : "Spells"}
            >
              {tools.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  className="ui-btn"
                  aria-pressed={spell === i}
                  data-low={vitals.mana < s.cost}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    engine.current?.select(i);
                    setSpell(i);
                  }}
                  onClick={() => {
                    engine.current?.select(i);
                    setSpell(i);
                  }}
                >
                  <span aria-hidden="true">{s.icon}</span>
                  {s.name}
                </button>
              ))}
              <button
                type="button"
                className={`ui-btn ui-go ${styles.call}`}
                aria-expanded={asking}
                onClick={() => setAsking(!asking)}
              >
                <span aria-hidden="true">🌠</span>
                Wish
              </button>
            </div>
            {asking && (
              <form
                className={styles.wish}
                onSubmit={(e) => {
                  e.preventDefault();
                  void ask(text);
                }}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Escape") setAsking(false);
                }}
              >
                <div>
                  <input
                    ref={field}
                    autoFocus
                    value={text}
                    maxLength={300}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Make it rain…"
                    aria-label="Your wish"
                    autoComplete="off"
                    enterKeyHint="send"
                  />
                  <button
                    className="ui-btn ui-go"
                    disabled={busy || !text.trim()}
                  >
                    {busy ? "…" : "Wish"}
                  </button>
                </div>
                <p>
                  {(road?.ideas ?? IDEAS).map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      className="ui-link"
                      disabled={busy}
                      onClick={() => void ask(idea)}
                    >
                      {idea}
                    </button>
                  ))}
                </p>
              </form>
            )}
          </div>
          {stick && (
            <div
              className={styles.stick}
              style={{ left: stick.x, top: stick.y }}
              aria-hidden="true"
            >
              <i style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
            </div>
          )}
        </>
      )}

      {state !== "play" && (
        <section className={`ui-win ${styles.card}`}>
          <div className="ui-body">
            <h1>{title}</h1>
            {broken ? (
              <p>
                This browser can&apos;t draw 3D.{" "}
                <a href="/heaven/index.html">Play the flat version</a>
              </p>
            ) : (
              <>
                <p>{lede}</p>
                {kept.length > 0 && (
                  <ul className={styles.kept}>
                    {kept.map(({ id, name, keepsake }) => (
                      <li key={id}>
                        <span aria-hidden="true">{keepsake.icon}</span>
                        {keepsake.name}, {name}
                      </li>
                    ))}
                  </ul>
                )}
                {state === "title" && (
                  <dl>
                    {help.map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                <div className={styles.go}>
                  <button
                    type="button"
                    className="ui-btn ui-go"
                    onClick={begin}
                  >
                    {goesOn
                      ? `Go on in ${here?.name}`
                      : road
                        ? state === "won"
                          ? "Once more"
                          : "Set off"
                        : state === "title"
                          ? "Climb down"
                          : state === "dead"
                            ? "Climb down again"
                            : "Once more"}
                  </button>
                  {!road && state === "title" && (
                    <button
                      type="button"
                      className="ui-btn"
                      onClick={() =>
                        window.dispatchEvent(
                          new CustomEvent(TRAVEL, { detail: "ukraine" }),
                        )
                      }
                    >
                      🇺🇦 Ukraine
                    </button>
                  )}
                  {!road && state === "won" && (
                    <button
                      type="button"
                      className="ui-btn"
                      onClick={() => leave(true)}
                    >
                      Up to heaven
                    </button>
                  )}
                  <button
                    type="button"
                    className="ui-btn"
                    onClick={() => leave()}
                  >
                    {state === "won" ? "Take it to the city" : "To the city"}
                  </button>
                  {state !== "title" && (
                    <button
                      type="button"
                      className="ui-btn"
                      onClick={() =>
                        state === "won"
                          ? snap(
                              road
                                ? "From the mountains to the sea"
                                : "Through heaven's gate",
                              road
                                ? kept.map((p) => p.keepsake.icon).join(" ")
                                : `${vitals.gold} gold and me`,
                            )
                          : snap(
                              "Almost heaven",
                              `I had ${vitals.gold} gold, for a moment`,
                            )
                      }
                    >
                      📸 Postcard
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </section>
      )}
      {shot && <Postcard shot={shot} onClose={() => setShot(undefined)} />}
    </div>
  );
}
