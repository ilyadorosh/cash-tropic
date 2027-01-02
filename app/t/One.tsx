"use client";

import Link from "next/link";
import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import { useNight } from "../components/use-night";
import { tick } from "../engine/bell";
import { buzz } from "../engine/fingers";
import { FIGURES } from "./figures";
import { createPlay, type Play } from "./play";
import type { Stage } from "./stage";
import styles from "./t.module.scss";
import { turnAt, way } from "./wheel";

/** Further than this, and the thumb turns. Before that, it taps. */
const TURNS = 0.012;

export default function One() {
  const [night] = useNight();
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [broken, setBroken] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const play = useRef<Play>();
  play.current ??= createPlay({
    change: redraw,
    click(high) {
      tick(0.8 + high * 0.7);
      buzz(3);
    },
    stop() {
      tick(1.9);
      buzz(12);
    },
  });
  const p = play.current;
  const { figure, values, knob } = p;
  const looks = useLook(stage);
  const turns = useWheel(p);

  // three.js only comes with this page, and leaves with it.
  useEffect(() => {
    let gone = false;
    const found = FIGURES.findIndex((f) => `#${f.id}` === location.hash);
    if (found > 0) p.open(found);
    import("./stage")
      .then(({ createStage }) => {
        if (gone) return;
        stage.current = createStage(
          host.current!,
          p.step,
          document.documentElement.hasAttribute("data-night"),
        );
        p.on(stage.current);
        if (process.env.NODE_ENV !== "production") (window as any).__one = p;
        room();
      })
      .catch(() => setBroken(true));
    return () => {
      gone = true;
      stage.current?.free();
      stage.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => stage.current?.night(night), [night]);

  /** The figure stands where there is no text and no wheel. */
  const room = () => {
    const all = host.current!.getBoundingClientRect();
    const a = head.current!.getBoundingClientRect();
    const b = foot.current!.getBoundingClientRect();
    // On a wide screen the wheel stands next to it, and not below it.
    const wide = b.left > all.width / 2;
    stage.current?.leave({
      top: wide ? 14 : a.bottom,
      bottom: wide ? 14 : all.height - b.top,
      // If there is room, it stays away from the text.
      left: wide ? Math.max(0, Math.min(230, b.left - all.height + 28)) : 0,
      right: wide ? all.width - b.left : 0,
    });
  };
  useLayoutEffect(() => {
    const look = new ResizeObserver(room);
    [host, head, foot].forEach((r) => look.observe(r.current!));
    return () => look.disconnect();
  }, []);
  useEffect(() => {
    history.replaceState(history.state, "", `#${figure.id}`);
  }, [figure]);

  const keys = (e: KeyboardEvent) => {
    const does: Record<string, () => void> = {
      ArrowRight: () => p.click(e.shiftKey ? 10 : 1),
      ArrowLeft: () => p.click(e.shiftKey ? -10 : -1),
      ArrowUp: () => p.open(p.at - 1),
      ArrowDown: () => p.open(p.at + 1),
      " ": p.play,
      Enter: () => p.take(p.held + 1),
      v: p.side,
    };
    const on = (e.target as HTMLElement).closest("button, a");
    if (!does[e.key] || (on && /^(Enter| )$/.test(e.key))) return;
    e.preventDefault();
    does[e.key]();
  };
  // The keys work from everywhere on the page.
  const typed = useRef(keys);
  typed.current = keys;
  useEffect(() => {
    const down = (e: globalThis.KeyboardEvent) =>
      typed.current(e as unknown as KeyboardEvent);
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);

  return (
    <main
      className={styles.root}
      onWheel={(e) => {
        if (e.ctrlKey) return stage.current?.zoom(Math.exp(-e.deltaY / 200));
        p.hold(true);
        p.turn(e.deltaY / 900, 0.2);
        p.hold(false);
      }}
    >
      <div ref={host} className={styles.stage} {...looks} />
      <div ref={head} className={styles.head}>
        <Link href="/" aria-label="Home" className={styles.home}>
          ‹
        </Link>
        <h1>{figure.name(values)}</h1>
        <output className={styles.comes}>{figure.comes(values)}</output>
        <p className={styles.formula}>
          {figure.formula(values).map((part, i) =>
            typeof part === "string" ? (
              <span key={i}>{part}</span>
            ) : (
              <button
                key={i}
                type="button"
                aria-pressed={p.held === part}
                aria-label={`Hold ${figure.knobs[part].name}`}
                onClick={() => p.take(part)}
              >
                {figure.knobs[part].show(values[part])}
              </button>
            ),
          )}
        </p>
      </div>
      {broken && (
        <p className={styles.sorry}>This browser can&apos;t draw in 3D.</p>
      )}
      <div ref={foot} className={styles.foot}>
        <p className={styles.says} aria-live="polite">
          {p.says}
        </p>
        <nav className={styles.figures} aria-label="Figures">
          {FIGURES.map((f, i) => (
            <button
              key={f.id}
              type="button"
              aria-label={f.name(f.knobs.map((k) => k.start))}
              aria-current={i === p.at || undefined}
              onClick={() => p.open(i)}
            >
              {f.icon}
            </button>
          ))}
        </nav>
        <div
          className={styles.wheel}
          role="slider"
          tabIndex={0}
          aria-label={knob.name}
          aria-valuemin={knob.from}
          aria-valuemax={knob.to}
          aria-valuenow={values[p.held]}
          aria-valuetext={knob.show(values[p.held])}
          {...turns}
        >
          <i style={{ transform: `rotate(${p.mark}turn)` }} />
          <button type="button" data-does="side" onClick={keyed(p.side)}>
            {p.above ? "side" : "above"}
          </button>
          <button
            type="button"
            data-does="back"
            aria-label="Previous figure"
            onClick={keyed(() => p.open(p.at - 1))}
          >
            <Arrow back />
          </button>
          <button
            type="button"
            data-does="next"
            aria-label="Next figure"
            onClick={keyed(() => p.open(p.at + 1))}
          >
            <Arrow />
          </button>
          <button
            type="button"
            data-does="play"
            aria-label={p.runs ? "Stop" : "Play"}
            onClick={keyed(p.play)}
          >
            <svg viewBox="0 0 12 10" aria-hidden="true">
              <path d={p.runs ? "M2 1h3v8H2zM7 1h3v8H7z" : "M2 0l9 5-9 5z"} />
            </svg>
          </button>
          <button
            type="button"
            data-does="take"
            aria-label={`${knob.name}. Hold the other number`}
            onClick={keyed(() => p.take(p.held + 1))}
          >
            <small>{knob.name}</small>
            <b>{knob.show(values[p.held])}</b>
          </button>
        </div>
      </div>
    </main>
  );
}
/** On the wheel a thumb can tap or turn, so it asks itself. Keys come here. */
const keyed = (go: () => void) => (e: MouseEvent) => {
  if (e.detail === 0) go();
};
const Arrow = ({ back }: { back?: boolean }) => (
  <svg viewBox="0 0 16 10" aria-hidden="true">
    <path
      d="M0 0l7 5-7 5zM7 0l7 5-7 5zM14 0h2v10h-2z"
      transform={back ? "matrix(-1 0 0 1 16 0)" : undefined}
    />
  </svg>
);

/** The picture: one finger looks around, two come closer. */
function useLook(stage: { current: Stage | null }) {
  const all = useRef(new Map<number, { x: number; y: number }>());
  const far = () => {
    const [a, b] = Array.from(all.current.values());
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const up = (e: PointerEvent) => void all.current.delete(e.pointerId);
  return {
    onPointerDown(e: PointerEvent) {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      all.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    },
    onPointerMove(e: PointerEvent) {
      const f = all.current.get(e.pointerId);
      if (!f) return;
      const two = all.current.size === 2;
      const was = two ? far() : 0;
      const [dx, dy] = [e.clientX - f.x, e.clientY - f.y];
      Object.assign(f, { x: e.clientX, y: e.clientY });
      if (two) stage.current?.zoom(far() / Math.max(1, was));
      else stage.current?.look(dx, dy);
    },
    onPointerUp: up,
    onPointerCancel: up,
  };
}

/** A thumb that goes around the wheel, or taps on it. */
function useWheel(p: Play) {
  const f = useRef<{
    at: number;
    time: number;
    gone: number;
    on: string;
  } | null>(null);
  const where = (e: PointerEvent) => {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return turnAt(
      e.clientX - box.left - box.width / 2,
      e.clientY - box.top - box.height / 2,
    );
  };
  const up = (e: PointerEvent) => {
    if (!f.current) return;
    const { gone, on } = f.current;
    f.current = null;
    p.hold(false);
    if (gone > TURNS || e.type !== "pointerup") return;
    buzz(6);
    if (on === "side") p.side();
    if (on === "play") p.play();
    if (on === "take") p.take(p.held + 1);
    if (on === "back") p.open(p.at - 1);
    if (on === "next") p.open(p.at + 1);
  };
  return {
    onPointerDown(e: PointerEvent) {
      const button = (e.target as HTMLElement).closest("button");
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      const on = button?.dataset.does ?? "";
      f.current = { at: where(e), time: e.timeStamp, gone: 0, on };
      p.touch();
    },
    onPointerMove(e: PointerEvent) {
      if (!f.current) return;
      const to = where(e);
      const turned = way(f.current.at, to);
      const was = f.current.gone;
      f.current.gone += Math.abs(turned);
      if (f.current.gone > TURNS) {
        if (was <= TURNS) p.hold(true);
        p.turn(turned, (e.timeStamp - f.current.time) / 1000);
      }
      f.current.at = to;
      f.current.time = e.timeStamp;
    },
    onPointerUp: up,
    onPointerCancel: up,
  };
}
