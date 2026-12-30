"use client";

import { useEffect, useRef } from "react";
import {
  H,
  INTAKE,
  type Layout,
  type Run,
  STORE_AT,
  type Tool,
  W,
  draw as stroke,
} from "./belts";
import { type Kind, read } from "./concepts";
import styles from "./foundry.module.scss";
import { STORES, type Store } from "./stores";

export const KINDS: Record<Kind, { label: string; color: string }> = {
  matter: { label: "Matter", color: "var(--ui-matter)" },
  life: { label: "Life", color: "var(--ui-life)" },
  idea: { label: "Idea", color: "var(--ui-idea)" },
};
const TICK = 150;

/** The canvas wears the same look as the page: it reads the same variables. */
const INKS = [
  "floor",
  "dot",
  "belt",
  "mark",
  "casing",
  "matter",
  "life",
  "idea",
  "erase",
  "keep",
  "fade",
  "carve",
  "chip",
  "ink",
  "mono",
  "crate",
] as const;
type Ink = Record<(typeof INKS)[number], string>;
const inks = () => {
  const css = getComputedStyle(document.documentElement);
  return Object.fromEntries(
    INKS.map((k) => [k, css.getPropertyValue(`--ui-${k}`).trim()]),
  ) as Ink;
};

/** The factory floor, drawn in whichever look the page wears. */
export default function Floor({
  layout,
  tool,
  run,
  titles,
  onEdit,
  onEnd,
  counts,
}: {
  layout: Layout;
  tool: Tool;
  run: Run | null;
  titles: Map<string, string>;
  onEdit(next: Layout): void;
  onEnd(run: Run): void;
  counts: Record<Store | "waiting", number>;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const now = useRef({ layout, tool, run, titles, onEdit, onEnd, counts });
  now.current = { layout, tool, run, titles, onEdit, onEnd, counts };

  useEffect(() => {
    const c = canvas.current!;
    const ctx = c.getContext("2d")!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let ts = 40;
    let ink = inks();
    const dressed = new MutationObserver(() => (ink = inks()));
    dressed.observe(document.documentElement, {
      attributeFilter: ["data-look"],
    });
    const fit = () => {
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      ts = c.clientWidth / W;
      c.width = Math.round(c.clientWidth * dpr);
      c.height = Math.round(((c.clientWidth * H) / W) * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const tile = (x: number, y: number, s: number) => {
      ctx.beginPath();
      ctx.roundRect(x - s / 2, y - s / 2, s, s, s * Number(ink.crate));
      ctx.fill();
    };
    const mid = (cell: number) => [
      ((cell % W) + 0.5) * ts,
      (Math.floor(cell / W) + 0.5) * ts,
    ];
    const text = (
      t: string,
      x: number,
      y: number,
      size: number,
      color: string,
    ) => {
      ctx.fillStyle = color;
      ctx.font = `700 ${Math.max(9, size)}px ${ink.mono}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(t, x, y);
    };
    const looks = new Map<
      string,
      { size: number; symbol: string; kind: Kind }
    >();
    const look = (id: string) => {
      let l = looks.get(id);
      if (!l) {
        const r = read(now.current.titles.get(id) ?? "");
        // From a single idea (10⁻¹⁸ J) to a ship (10¹³ J).
        const big = Math.max(0, Math.min(1, (Math.log10(r.energy) + 19) / 32));
        l = {
          size: 0.42 + big * 0.36,
          symbol: r.symbol,
          kind: r.kind,
        };
        looks.set(id, l);
      }
      return l;
    };

    let last = performance.now();
    let told: Run | null = null;
    let raf = requestAnimationFrame(function frame(t) {
      raf = requestAnimationFrame(frame);
      const { layout, run, onEnd, counts } = now.current;
      if (run && !run.done && run.stuck === null) {
        if (t - last > TICK * 8) last = t - TICK;
        while (t - last >= TICK) {
          run.tick();
          last += TICK;
        }
      } else {
        last = t;
        if (run && told !== run) {
          told = run;
          onEnd(run);
        }
      }
      const part = calm ? 1 : Math.min(1, (t - last) / TICK);

      ctx.fillStyle = ink.floor;
      ctx.fillRect(0, 0, W * ts, H * ts);
      ctx.fillStyle = ink.dot;
      for (let i = 0; i < W * H; i++) {
        const [x, y] = mid(i);
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
      const roll = calm ? 0 : (t / 420) % 1;
      layout.forEach((b, cell) => {
        const [x, y] = mid(cell);
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = ink.belt;
        ctx.fillRect(-ts / 2 + 1, -ts / 2 + 1, ts - 2, ts - 2);
        ctx.rotate((b.dir * Math.PI) / 2);
        ctx.strokeStyle = ink.mark;
        ctx.lineWidth = Math.max(1.5, ts * 0.07);
        ctx.beginPath();
        ctx.rect(-ts / 2 + 1, -ts / 2 + 1, ts - 2, ts - 2);
        ctx.clip();
        ctx.beginPath();
        for (const o of [-1, 0]) {
          const p = (o + 0.5 + roll) * ts - ts * 0.1;
          ctx.moveTo(p - ts * 0.14, -ts * 0.2);
          ctx.lineTo(p + ts * 0.06, 0);
          ctx.lineTo(p - ts * 0.14, ts * 0.2);
        }
        ctx.stroke();
        ctx.restore();
        if (b.sort) {
          ctx.fillStyle = ink.casing;
          tile(x, y, ts * 0.84);
          ctx.fillStyle = ink[b.sort];
          ctx.beginPath();
          ctx.moveTo(x, y - ts * 0.34);
          ctx.lineTo(x + ts * 0.34, y);
          ctx.lineTo(x, y + ts * 0.34);
          ctx.lineTo(x - ts * 0.34, y);
          ctx.fill();
          text(KINDS[b.sort].label[0], x, y + 1, ts * 0.34, ink.chip);
        }
      });

      const block = (cell: number, color: string, label: string, n: number) => {
        const [x, y] = mid(cell);
        const s = ts * 0.94;
        ctx.fillStyle = color;
        tile(x, y, s);
        text(String(n), x, y + 1, ts * 0.42, ink.chip);
        ctx.font = `700 ${Math.max(10, ts * 0.3)}px ${ink.mono}`;
        const edge = cell % W ? W * ts - 3 : 3;
        ctx.textAlign = cell % W ? "right" : "left";
        ctx.fillStyle = color;
        ctx.fillText(label, edge, y + ts * 0.82);
      };
      const at = { ...counts };
      if (run) {
        at.waiting = run.left;
        run.delivered.forEach((d) => at[d.store]++);
      }
      block(INTAKE, ink.ink, "TO DO", at.waiting);
      (Object.keys(STORES) as Store[]).forEach((s) =>
        block(STORE_AT[s], ink[s], STORES[s].name.toUpperCase(), at[s]),
      );

      run?.riding.forEach((r) => {
        const [ax, ay] = mid(r.was);
        const [bx, by] = mid(r.cell);
        const x = ax + (bx - ax) * part;
        const y = ay + (by - ay) * part;
        const l = look(r.id);
        const s = l.size * ts;
        ctx.fillStyle = ink.casing;
        tile(x, y, s + 4);
        ctx.fillStyle = ink[l.kind];
        tile(x, y, s);
        text(l.symbol, x, y + 1, s * 0.52, ink.chip);
      });
      if (run?.stuck != null) {
        const [x, y] = mid(run.stuck);
        ctx.strokeStyle = ink.erase;
        ctx.lineWidth = 3;
        ctx.strokeRect(x - ts / 2, y - ts / 2, ts, ts);
      }
    });
    const resize = new ResizeObserver(fit);
    resize.observe(c);
    fit();

    let from = -1;
    const cellAt = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      const x = Math.floor(((e.clientX - r.left) / r.width) * W);
      const y = Math.floor(((e.clientY - r.top) / r.height) * H);
      return x < 0 || y < 0 || x >= W || y >= H ? -1 : y * W + x;
    };
    const paint = (e: PointerEvent) => {
      const cell = cellAt(e);
      if (cell < 0 || cell === from) return;
      const next: Layout = new Map(now.current.layout);
      stroke(next, now.current.tool, from < 0 ? cell : from, cell);
      from = cell;
      now.current.layout = next;
      now.current.onEdit(next);
    };
    const down = (e: PointerEvent) => {
      if (now.current.run || !e.isPrimary || e.button) return;
      c.setPointerCapture(e.pointerId);
      from = -1;
      paint(e);
    };
    const move = (e: PointerEvent) =>
      e.isPrimary && e.buttons & 1 && !now.current.run && paint(e);
    c.addEventListener("pointerdown", down);
    c.addEventListener("pointermove", move);
    return () => {
      cancelAnimationFrame(raf);
      resize.disconnect();
      dressed.disconnect();
      c.removeEventListener("pointerdown", down);
      c.removeEventListener("pointermove", move);
    };
  }, []);

  return (
    <canvas
      ref={canvas}
      className={styles.floor}
      style={{ aspectRatio: `${W} / ${H}` }}
      role="img"
      aria-label="Factory floor. Belts carry to-dos from the left to three stores on the right."
    />
  );
}
