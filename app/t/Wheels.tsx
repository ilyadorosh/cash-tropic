"use client";

import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  useRef,
} from "react";
import { buzz } from "../engine/fingers";
import type { Play } from "./play";
import { turnAt, way } from "./wheel";
import styles from "./wheels.module.scss";

/** Further than this, and the thumb turns. Before that, it taps. */
const TURNS = 0.012;

/** The formula. What you can turn in it, you can touch. */
export const Formula = ({ p }: { p: Play }) => (
  <>
    {p.figure.formula(p.values).map((part, i) =>
      typeof part === "string" ? (
        <span key={i}>{part}</span>
      ) : (
        <button
          key={i}
          type="button"
          aria-pressed={p.held === part}
          aria-label={`Hold ${p.figure.knobs[part].name}`}
          onClick={() => p.take(part)}
        >
          {p.figure.knobs[part].show(p.values[part])}
        </button>
      ),
    )}
  </>
);

/** All figures there are, in a row. */
export const Figures = ({ p }: { p: Play }) => (
  <nav className={styles.figures} aria-label="Figures">
    {p.figures.map((f, i) => (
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
);

/** The wheel for one number, with four places to tap, like on an iPod. */
export function Wheel({ p }: { p: Play }) {
  const { knob } = p;
  const value = p.values[p.held];
  return (
    <div
      className={styles.wheel}
      role="slider"
      tabIndex={0}
      aria-label={knob.name}
      aria-valuemin={knob.from}
      aria-valuemax={knob.to}
      aria-valuenow={value}
      aria-valuetext={knob.show(value)}
      {...useThumb(p)}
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
        <b>{knob.show(value)}</b>
      </button>
    </div>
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

/** A thumb that goes around the wheel, or taps on it. */
function useThumb(p: Play) {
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

/** The picture: one finger looks around, two come closer. */
export function useLook(stage: {
  current: {
    zoom(by: number): void;
    look(dx: number, dy: number): void;
  } | null;
}) {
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

/** The same with keys. Says if this one did something. */
export function keysFor(p: Play, e: KeyboardEvent) {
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
  if (!does[e.key] || (on && /^(Enter| )$/.test(e.key))) return false;
  does[e.key]();
  return true;
}
