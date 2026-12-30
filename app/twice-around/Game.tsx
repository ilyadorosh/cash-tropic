"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Sim } from "./sim";
import { Sound } from "./sound";
import { Looks } from "@/app/looks/Looks";
import styles from "./twice-around.module.scss";
import { View } from "./view";

type Screen = "title" | "playing" | "paused" | "caught" | "escaped" | "failed";

/** Each room has one more world than the last. */
const ROOMS = [
  { worlds: 2, name: "Twice around" },
  { worlds: 3, name: "Three times around" },
  { worlds: 4, name: "Four times around" },
];
const OPENING = [
  [
    "The door is shut. It has two empty sockets.",
    "Walk all the way around the pillar.",
  ],
  ["Three sockets this time."],
  ["Four. This is the last door."],
];

const clock = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

const BEST = "twice-around:best";
const loadBest = () => {
  try {
    return Number(localStorage.getItem(BEST)) || undefined;
  } catch {
    return undefined;
  }
};

export default function Game() {
  const stage = useRef<HTMLDivElement>(null);
  const game = useRef<{
    play(): void;
    resume(): void;
    mute(m: boolean): void;
  }>();
  const [screen, setScreen] = useState<Screen>("title");
  const [room, setRoom] = useState(0);
  const [lights, setLights] = useState(0);
  const [line, setLine] = useState<{ text: string; hunter: boolean }>();
  const [time, setTime] = useState(0);
  const [best, setBest] = useState<number>();
  const [muted, setMuted] = useState(false);
  const [touch, setTouch] = useState(false);

  useEffect(() => {
    // A fresh canvas each time: a released one cannot be used again.
    const el = document.createElement("canvas");
    el.tabIndex = -1;
    stage.current!.append(el);
    const sound = new Sound();
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let view: View;
    try {
      view = new View(el, calm);
    } catch {
      setScreen("failed");
      return () => el.remove();
    }
    setTouch(matchMedia("(pointer: coarse)").matches);
    setBest(loadBest());

    let now: Screen = "title";
    let level = 0;
    let seed = 1;
    let total = 0;
    let pitch = 0;
    let sim = new Sim(ROOMS[0].worlds, seed);
    view.load(sim);
    let lines: { text: string; hunter: boolean; wait: number }[] = [];
    let quiet = 0;

    const show = (s: Screen) => {
      now = s;
      setScreen(s);
    };
    const enter = (n: number) => {
      level = n;
      sim = new Sim(ROOMS[n].worlds, seed);
      view.load(sim);
      pitch = 0;
      held.clear();
      setRoom(n);
      setLights(0);
      setLine(undefined);
      quiet = 0;
      lines = OPENING[n].map((text, i) => ({
        text,
        hunter: false,
        wait: i ? 0 : 0.8,
      }));
    };
    const lock = () => {
      if (matchMedia("(pointer: coarse)").matches) return;
      // Refused locks are fine: dragging and the arrow keys also turn.
      try {
        const asked = el.requestPointerLock() as unknown;
        if (asked instanceof Promise) asked.catch(() => {});
      } catch {
        // Not supported here.
      }
    };
    const unlock = () => {
      wasLocked = false;
      document.exitPointerLock?.();
    };

    // ── input ────────────────────────────────────────────────────────────
    const held = new Set<string>();
    let wasLocked = false;
    const stick = { id: -1, x: 0, y: 0, ahead: 0, side: 0 };
    const look = { id: -1, x: 0, y: 0 };
    const turn = (dx: number, dy: number, k: number) => {
      sim.yaw -= dx * k;
      pitch = Math.max(-1.2, Math.min(1.2, pitch - dy * k));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.type === "keyup") return void held.delete(e.code);
      if (now !== "playing") return;
      if (/^(Key[WASD]|Arrow|Shift)/.test(e.code)) {
        held.add(e.code);
        e.preventDefault();
      } else if (e.code === "Escape" || e.code === "KeyP") pause();
    };
    const onMouse = (e: MouseEvent) => {
      if (now === "playing" && document.pointerLockElement === el)
        turn(e.movementX, e.movementY, 0.0023);
    };
    const onDown = (e: PointerEvent) => {
      if (now !== "playing") return;
      if (e.pointerType === "mouse" && document.pointerLockElement !== el)
        lock();
      el.setPointerCapture?.(e.pointerId);
      const left = e.clientX < el.clientWidth / 2;
      if (e.pointerType !== "mouse" && left && stick.id < 0)
        Object.assign(stick, { id: e.pointerId, x: e.clientX, y: e.clientY });
      else if (look.id < 0)
        Object.assign(look, { id: e.pointerId, x: e.clientX, y: e.clientY });
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerId === stick.id) {
        const dx = (e.clientX - stick.x) / 50;
        const dy = (stick.y - e.clientY) / 50;
        const far = Math.max(1, Math.hypot(dx, dy));
        stick.side = dx / far;
        stick.ahead = dy / far;
      } else if (e.pointerId === look.id && !document.pointerLockElement) {
        turn(e.clientX - look.x, e.clientY - look.y, 0.0055);
        look.x = e.clientX;
        look.y = e.clientY;
      }
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerId === stick.id)
        Object.assign(stick, { id: -1, ahead: 0, side: 0 });
      if (e.pointerId === look.id) look.id = -1;
    };
    const pause = () => {
      if (now !== "playing") return;
      unlock();
      held.clear();
      sound.pause();
      show("paused");
    };
    const onLock = () => {
      if (document.pointerLockElement === el) wasLocked = true;
      else if (wasLocked) pause();
    };
    const onHide = () => document.hidden && pause();
    document.addEventListener("keydown", onKey);
    document.addEventListener("keyup", onKey);
    document.addEventListener("mousemove", onMouse);
    document.addEventListener("pointerlockchange", onLock);
    document.addEventListener("visibilitychange", onHide);
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    window.addEventListener("blur", pause);

    game.current = {
      play() {
        sound.start();
        // Caught: the same room with a new layout. Otherwise from the start.
        if (now === "caught") {
          seed++;
          enter(level);
        } else {
          total = 0;
          if (now === "escaped") seed++;
          enter(0);
        }
        show("playing");
        lock();
        el.focus();
      },
      resume() {
        sound.start();
        show("playing");
        lock();
        el.focus();
      },
      mute: (m) => sound.mute(m),
    };

    // ── every frame ──────────────────────────────────────────────────────
    const happened = () => {
      for (const e of sim.events) {
        if (e.type === "say") lines = [{ text: e.text, hunter: true, wait: 0 }];
        else if (e.type === "light") {
          setLights(sim.lights.length - sim.left);
          sound.notes([523, 659, 784, 1047]);
        } else if (e.type === "open")
          sound.notes([196, 262, 330, 392, 523], 0.12, 1.4, "triangle");
        else if (e.type === "seen")
          sound.notes([110, 104], 0.12, 0.5, "sawtooth");
        else if (e.type === "step") sound.step();
        else {
          total += sim.time;
          setTime(total);
          sound.near(Infinity);
          if (e.type === "caught") {
            sound.notes([98, 73, 55], 0.14, 0.9, "sawtooth");
            unlock();
            show("caught");
          } else if (level + 1 < ROOMS.length) {
            enter(level + 1);
            return;
          } else {
            unlock();
            show("escaped");
            const record = Math.min(loadBest() ?? Infinity, total);
            setBest(record);
            try {
              localStorage.setItem(BEST, String(record));
            } catch {
              // Private browsing: no record kept.
            }
          }
        }
      }
      sim.events = [];
    };
    let last = performance.now();
    let tour = 0;
    let raf = requestAnimationFrame(function frame(t) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0, t - last) / 1000);
      last = t;
      if (now === "title") {
        tour += calm ? 0 : dt * 0.32;
        view.draw(sim, 0, dt, 0, tour);
        return;
      }
      if (now !== "playing") {
        view.draw(sim, pitch, dt, 0);
        return;
      }
      const on = (...k: string[]) => (k.some((x) => held.has(x)) ? 1 : 0);
      sim.yaw += (on("ArrowLeft") - on("ArrowRight")) * dt * 2.4;
      const ahead =
        stick.ahead + on("KeyW", "ArrowUp") - on("KeyS", "ArrowDown");
      const side = stick.side + on("KeyD") - on("KeyA");
      const push = Math.min(1, Math.hypot(ahead, side));
      const quietly =
        !!on("ShiftLeft", "ShiftRight") || (stick.id >= 0 && push < 0.6);
      sim.step(dt, {
        ahead: quietly && push ? ahead / push : ahead,
        side: quietly && push ? side / push : side,
        quiet: quietly,
      });
      sound.near(sim.mood === "asleep" ? Infinity : sim.gap);
      happened();
      view.draw(sim, pitch, dt, quietly ? push * 0.5 : push);
      quiet -= dt;
      if (
        lines.length &&
        (lines[0].wait -= dt) <= 0 &&
        (quiet <= 0 || lines[0].hunter)
      ) {
        const next = lines.shift()!;
        setLine(next);
        quiet = 4;
      } else if (quiet <= 0 && !lines.length) setLine(undefined);
    });
    const resize = new ResizeObserver(() => view.resize());
    resize.observe(el);
    view.resize();

    return () => {
      cancelAnimationFrame(raf);
      resize.disconnect();
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("keyup", onKey);
      document.removeEventListener("mousemove", onMouse);
      document.removeEventListener("pointerlockchange", onLock);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("blur", pause);
      if (document.pointerLockElement === el) document.exitPointerLock();
      sound.dispose();
      view.dispose();
      el.remove();
    };
  }, []);

  const worlds = ROOMS[room].worlds;
  return (
    <main className={`ui ${styles.root}`}>
      <div ref={stage} className={styles.stage} />
      {screen === "playing" && (
        <>
          <p className={styles.count}>
            {lights} of {worlds} lights
          </p>
          <p
            className={styles.line}
            data-hunter={line?.hunter}
            aria-live="polite"
          >
            {line?.text}
          </p>
        </>
      )}
      {screen !== "playing" && (
        <div className={`ui-win ${styles.card}`} data-screen={screen}>
          {screen === "title" && (
            <>
              <h1>Twice Around</h1>
              <p>
                You wake in a locked room. Walk once around the pillar and you
                are somewhere else. Walk around it again and you are back.
              </p>
              <p>
                Find a light in every world to open the door. Something will
                want them back.
              </p>
              <button
                type="button"
                className="ui-btn ui-go"
                onClick={() => game.current?.play()}
              >
                Wake up
              </button>
              <p className={styles.keys}>
                {touch
                  ? "Left thumb walks, right thumb looks. Push gently to walk quietly."
                  : "WASD to walk, mouse to look, Shift to walk quietly."}
              </p>
            </>
          )}
          {screen === "paused" && (
            <>
              <h2>Paused</h2>
              <button
                type="button"
                className="ui-btn ui-go"
                onClick={() => game.current?.resume()}
              >
                Keep going
              </button>
            </>
          )}
          {screen === "caught" && (
            <>
              <h2>It has its light back</h2>
              <p>
                It takes the shortest way to you. Put the pillar between you,
                and walk quietly when it loses you.
              </p>
              <button
                type="button"
                className="ui-btn ui-go"
                onClick={() => game.current?.play()}
              >
                Try this room again
              </button>
            </>
          )}
          {screen === "escaped" && (
            <>
              <h2>You are outside</h2>
              <p>
                Three rooms in {clock(time)}.
                {best && best < time ? ` Your best is ${clock(best)}.` : ""}
              </p>
              <button
                type="button"
                className="ui-btn ui-go"
                onClick={() => game.current?.play()}
              >
                Play again
              </button>
            </>
          )}
          {screen === "failed" && (
            <>
              <h2>This room needs 3D graphics</h2>
              <p>Your browser has WebGL turned off or does not support it.</p>
              <Link href="/play" className="ui-btn">
                See everything else
              </Link>
            </>
          )}
          <div className={styles.foot}>
            {screen !== "failed" && (
              <button
                type="button"
                className="ui-link"
                aria-pressed={muted}
                onClick={() => {
                  setMuted(!muted);
                  game.current?.mute(!muted);
                }}
              >
                {muted ? "Sound is off" : "Sound is on"}
              </button>
            )}
            <Looks />
          </div>
        </div>
      )}
    </main>
  );
}
