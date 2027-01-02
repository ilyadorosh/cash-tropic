import {
  type PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { type Sight, within } from "./region";

interface Size {
  w: number;
  h: number;
}
const ease = (t: number) => 1 - (1 - t) ** 3;

/**
 * Your fingers on a map. One of them drags it, two of them zoom, and so does
 * the wheel. It glides on a little, and a tap is still a tap.
 */
export function useSight(free: boolean) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ w: 0, h: 0 });
  const [sight, setSight] = useState<Sight | null>(null);
  const now = useRef({ sight, size, free });
  now.current = { sight, size, free };
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const hand = useRef({ far: 0, moved: false, t: 0, vx: 0, vy: 0, run: 0 });

  const put = useCallback((s: Sight) => {
    const { size, free } = now.current;
    const next = free ? within(s, size.w) : s;
    now.current.sight = next;
    setSight(next);
  }, []);
  const stop = () => cancelAnimationFrame(hand.current.run);
  /** Over there, in less than half a second. */
  const fly = useCallback(
    (to: Partial<Sight>) => {
      const from = now.current.sight;
      if (!from) return;
      stop();
      const goal = { ...from, ...to };
      const t0 = performance.now();
      const step = (t: number) => {
        const a = ease(Math.min(1, (t - t0) / 460));
        put({
          x: from.x + (goal.x - from.x) * a,
          z: from.z + (goal.z - from.z) * a,
          k: from.k * (goal.k / from.k) ** a,
        });
        if (a < 1) hand.current.run = requestAnimationFrame(step);
      };
      hand.current.run = requestAnimationFrame(step);
    },
    [put],
  );
  /** Closer or further away, and what is under your finger stays there. */
  const zoom = useCallback(
    (by: number, px: number, py: number) => {
      const { sight: s, size: q } = now.current;
      if (!s) return;
      const k = within({ ...s, k: s.k * by }, q.w).k;
      const [dx, dy] = [px - q.w / 2, py - q.h / 2];
      put({ k, x: s.x + dx / s.k - dx / k, z: s.z + dy / s.k - dy / k });
    },
    [put],
  );

  useEffect(() => {
    const el = box.current!;
    const eye = new ResizeObserver(() =>
      setSize({ w: el.clientWidth, h: el.clientHeight }),
    );
    eye.observe(el);
    const wheel = (e: WheelEvent) => {
      if (!now.current.free) return;
      e.preventDefault();
      stop();
      const r = el.getBoundingClientRect();
      const by = Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0018));
      zoom(by, e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      eye.disconnect();
      stop();
      el.removeEventListener("wheel", wheel);
    };
  }, [zoom]);

  const on = {
    onPointerDown(e: PointerEvent) {
      if (e.button > 0 || !now.current.free) return;
      stop();
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.current.size === 1)
        Object.assign(hand.current, { far: 0, moved: false, vx: 0, vy: 0 });
    },
    onPointerMove(e: PointerEvent) {
      const one = fingers.current.get(e.pointerId);
      const { sight: s } = now.current;
      if (!one || !s) return;
      const h = hand.current;
      const [dx, dy] = [e.clientX - one.x, e.clientY - one.y];
      const other = [...fingers.current].find(
        ([id]) => id !== e.pointerId,
      )?.[1];
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      h.far += Math.hypot(dx, dy);
      if (!h.moved) {
        if (h.far < 6) return;
        h.moved = true;
        box.current!.setPointerCapture(e.pointerId);
      }
      if (other) {
        const was = Math.hypot(one.x - other.x, one.y - other.y) || 1;
        const is = Math.hypot(e.clientX - other.x, e.clientY - other.y) || 1;
        const r = box.current!.getBoundingClientRect();
        put({ ...s, x: s.x - dx / 2 / s.k, z: s.z - dy / 2 / s.k });
        zoom(
          is / was,
          (e.clientX + other.x) / 2 - r.left,
          (e.clientY + other.y) / 2 - r.top,
        );
        return;
      }
      const dt = Math.max(1, e.timeStamp - h.t);
      h.t = e.timeStamp;
      h.vx += (dx / dt - h.vx) * 0.5;
      h.vy += (dy / dt - h.vy) * 0.5;
      put({ ...s, x: s.x - dx / s.k, z: s.z - dy / s.k });
    },
    onPointerUp(e: PointerEvent) {
      if (!fingers.current.delete(e.pointerId) || fingers.current.size) return;
      const h = hand.current;
      if (!h.moved || e.timeStamp - h.t > 60) return;
      let last = performance.now();
      const glide = (t: number) => {
        const dt = Math.min(40, t - last);
        last = t;
        const { sight: s } = now.current;
        if (!s || Math.hypot(h.vx, h.vy) < 0.02) return;
        put({ ...s, x: s.x - (h.vx * dt) / s.k, z: s.z - (h.vy * dt) / s.k });
        const k = Math.exp(-dt / 160);
        h.vx *= k;
        h.vy *= k;
        h.run = requestAnimationFrame(glide);
      };
      h.run = requestAnimationFrame(glide);
    },
    onPointerCancel(e: PointerEvent) {
      fingers.current.delete(e.pointerId);
    },
    /** You dragged the map. Whatever was under your finger isn't meant. */
    onClickCapture(e: { stopPropagation(): void; preventDefault(): void }) {
      if (!hand.current.moved) return;
      hand.current.moved = false;
      e.stopPropagation();
      e.preventDefault();
    },
  };
  return { box, size, sight, put, fly, on };
}
