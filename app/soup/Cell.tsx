"use client";

/* The picture of the cell, and the hand of whoever plays it. First you decide,
   then you watch the cell do it alone. Outside swims what you have cooked. */

import { type CSSProperties, useEffect, useRef, useState } from "react";
import { AT, need } from "./body";
import { creatureSrc } from "./draw";
import { type Door, HIGH, Life, LOW, ROUND, SHOP, SLOTS } from "./life";
import * as sound from "./sound";
import s from "./soup.module.scss";

const INK = "#181410";

class Scene extends Life {
  raf = 0;
  last = 0;
  pics: HTMLCanvasElement[] = [];
  g: CanvasRenderingContext2D;

  constructor(
    public cv: HTMLCanvasElement,
    share: number[],
    onChange: () => void,
  ) {
    super(share, onChange);
    this.onEat = sound.pop;
    this.g = cv.getContext("2d")!;
    SHOP.forEach((id, i) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = 128;
        c.height = 120;
        c.getContext("2d")!.drawImage(img, 0, 0, 128, 120);
        this.pics[i] = c;
      };
      img.src = creatureSrc(id, "awake");
    });
  }

  fit() {
    const r = this.cv.getBoundingClientRect();
    if (!r.width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.cv.width = r.width * dpr;
    this.cv.height = r.height * dpr;
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.size(r.width, r.height);
  }

  draw() {
    const { g, w, tall, R, t } = this;
    if (!w) return;
    const cx = w / 2,
      cy = tall / 2;
    g.clearRect(0, 0, w, tall);
    g.lineJoin = g.lineCap = "round";
    const low = this.stock.filter((v) => v <= LOW).length,
      high = this.stock.filter((v) => v >= HIGH).length,
      bad = this.begun ? low + high : 0;

    for (const m of this.motes)
      if (m.via < 0) this.pic(m.kind, m.x, m.y, 30, m.a);

    // the inside
    g.beginPath();
    g.arc(cx, cy, R, 0, 7);
    g.fillStyle = bad > 2 ? "#ffd3c4" : bad ? "#ffe9c9" : "#dff7ea";
    g.fill();
    // what it has in stock drifts about in it
    this.stock.forEach((v, k) => {
      g.fillStyle = need(SHOP[k]).color;
      g.strokeStyle = INK;
      g.lineWidth = 1.6;
      const n = Math.round(v * 9);
      for (let i = 0; i < n; i++) {
        const a = i * 2.4 + k * 1.1 + t * (0.12 + 0.03 * k),
          r = R * (0.5 + 0.34 * Math.abs(Math.sin(i * 1.7 + k * 2 + t * 0.2)));
        g.beginPath();
        g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3.9, 0, 7);
        g.fill();
        g.stroke();
      }
    });
    // the nucleus has a face, because this is you
    const beat = 1 + Math.sin(t * 2) * 0.015,
      N = R * 0.37 * beat;
    g.beginPath();
    g.arc(cx, cy, N, 0, 7);
    g.fillStyle = "#b9a8ff";
    g.strokeStyle = INK;
    g.lineWidth = 3;
    g.fill();
    g.stroke();
    const e = N * 0.34;
    for (const d of [-1, 1]) {
      g.beginPath();
      g.arc(cx + d * e, cy - N * 0.12, N * 0.2, 0, 7);
      g.fillStyle = "#fff";
      g.lineWidth = 2;
      g.fill();
      g.stroke();
      g.beginPath();
      g.arc(cx + d * e + Math.sin(t * 0.7) * 2, cy - N * 0.1, N * 0.1, 0, 7);
      g.fillStyle = INK;
      g.fill();
    }
    g.beginPath();
    const mouth = bad > 2 ? -1 : bad ? 0 : 1;
    g.moveTo(cx - N * 0.25, cy + N * (0.42 - 0.08 * mouth));
    g.quadraticCurveTo(
      cx,
      cy + N * (0.42 + 0.24 * mouth),
      cx + N * 0.25,
      cy + N * (0.42 - 0.08 * mouth),
    );
    g.lineWidth = 2.8;
    g.stroke();

    // the wall: two rows of fat, the tails turned to each other
    const n = Math.round((2 * Math.PI * R) / 10.5);
    g.lineWidth = 1.5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI;
      if (this.gap(a)) continue;
      const wob = Math.sin(a * 5 + t * 1.5) * 1.1;
      const c = Math.cos(a),
        q = Math.sin(a);
      g.strokeStyle = "rgba(24,20,16,.65)";
      g.beginPath();
      for (const [r0, r1] of [
        [R + 3, R + 11],
        [R + 25, R + 17],
      ]) {
        g.moveTo(cx + c * (r0 + wob), cy + q * (r0 + wob));
        g.lineTo(cx + c * (r1 + wob), cy + q * (r1 + wob));
      }
      g.stroke();
      g.strokeStyle = INK;
      for (const r of [R + 1, R + 27]) {
        g.beginPath();
        g.arc(cx + c * (r + wob), cy + q * (r + wob), 4.3, 0, 7);
        g.fillStyle = "#ff90bd";
        g.fill();
        g.stroke();
      }
    }
    // oxygen needs no door
    for (const o of this.air) {
      const r = (R + 62) * (1 - o.k) + N * 1.25 * o.k;
      g.globalAlpha = Math.min(1, 5 * o.k, 5 * (1 - o.k));
      for (const d of [-3, 3]) {
        g.beginPath();
        g.arc(cx + Math.cos(o.a) * r + d, cy + Math.sin(o.a) * r, 3.6, 0, 7);
        g.fillStyle = "#ff4d3d";
        g.fill();
        g.lineWidth = 1.4;
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    this.doors.forEach((d, i) => d && this.door(d, i));
    for (const m of this.motes)
      if (m.via >= 0) {
        const a = this.angle(m.via),
          k = m.go;
        // to the door, then through it
        const ox = cx + Math.cos(a) * (R + 46),
          oy = cy + Math.sin(a) * (R + 46);
        const q = Math.min(1, k / 0.45),
          r = R + 46 - 76 * Math.max(0, (k - 0.45) / 0.55);
        const x = k < 0.45 ? m.x0 + (ox - m.x0) * q : cx + Math.cos(a) * r,
          y = k < 0.45 ? m.y0 + (oy - m.y0) * q : cy + Math.sin(a) * r;
        this.pic(m.kind, x, y, k > 0.85 ? 30 * (1 - (k - 0.85) * 5) : 27, 0);
      }
  }
  gap(a: number) {
    return this.doors.some((d, i) => {
      if (!d) return false;
      let x = Math.abs(a - ((this.angle(i) + 2 * Math.PI) % (2 * Math.PI)));
      if (x > Math.PI) x = 2 * Math.PI - x;
      return x * this.R < 18 * d.grown;
    });
  }
  door(d: Door, i: number) {
    const { g, R } = this;
    g.save();
    g.translate(this.w / 2, this.tall / 2);
    g.rotate(this.angle(i));
    // it comes from the inside in a little bubble, and goes back the same way
    g.translate(R + 14 - (1 - d.grown) * 42, 0);
    g.scale(0.5 + 0.5 * d.grown, 0.5 + 0.5 * d.grown);
    const open = d.busy > 0.2 && d.busy < 0.95 ? 15 : 7;
    g.fillStyle = need(SHOP[d.kind]).color;
    g.strokeStyle = INK;
    g.lineWidth = 2.8;
    for (const q of [-1, 1]) {
      g.beginPath();
      g.moveTo(-21, q * open);
      g.quadraticCurveTo(0, q * (open - 5), 21, q * open);
      g.quadraticCurveTo(25, q * (open + 14), 15, q * (open + 14));
      g.quadraticCurveTo(0, q * (open + 9), -15, q * (open + 14));
      g.quadraticCurveTo(-25, q * (open + 14), -21, q * open);
      g.fill();
      g.stroke();
    }
    g.restore();
  }
  pic(kind: number, x: number, y: number, size: number, a: number) {
    const p = this.pics[kind];
    if (!p || size < 1) return;
    const { g } = this;
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.drawImage(p, -size * 0.53, -size / 2, size * 1.066, size);
    g.restore();
  }

  frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    let dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    while (dt > 0) {
      this.step(Math.min(dt, 1 / 60));
      dt -= 1 / 60;
    }
    this.draw();
  };

  tap(x: number, y: number) {
    const cx = this.w / 2,
      cy = this.tall / 2;
    for (let i = 0; i < SLOTS; i++) {
      const a = this.angle(i);
      if (
        this.doors[i] &&
        Math.hypot(
          cx + Math.cos(a) * (this.R + 14) - x,
          cy + Math.sin(a) * (this.R + 14) - y,
        ) < 30
      )
        return this.remove(i);
    }
  }
}

export function Cell({ share }: { share: number[] }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const life = useRef<Scene>();
  const [, redraw] = useState(0);
  const l = life.current;

  useEffect(() => {
    const el = cv.current!;
    const a = (life.current = new Scene(el, share, () => redraw((n) => n + 1)));
    a.start(false);
    a.fit();
    const ro = new ResizeObserver(() => a.fit());
    ro.observe(el);
    a.last = performance.now();
    a.raf = requestAnimationFrame(a.frame);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(a.raf);
    };
  }, [share]);

  const short =
    l && SHOP.find((id, i) => l.stock[i] < 0.12 && share[AT[id]] < 0.4);
  const full = l && SHOP.find((_, i) => l.stock[i] > 0.93);
  const line = !l
    ? ""
    : l.over
      ? l.auto
        ? `The cell alone: ${Math.round(l.good)} of ${ROUND} seconds in balance. Without a brain.`
        : `You: ${Math.round(l.good)} of ${ROUND} seconds in balance. Now watch the cell do it.`
      : short
        ? `There is hardly any ${need(short).name.toLowerCase()} in your soup. No number of doors helps.`
        : full
          ? full === "Fe"
            ? "Too much iron! It rusts inside you. Tap the door to take it away."
            : `Full of ${need(full).name.toLowerCase().replace(" (salt)", "")}. Tap the door to take it away.`
          : !l.begun
            ? "Tap one below to build its door. Keep all six between the lines."
            : l.auto
              ? "Too little: one more door. Enough: one less. That is the whole decision."
              : `${Math.ceil(ROUND - l.time)} s left. Too many doors is as bad as too few.`;

  return (
    <>
      <div className={s.cell}>
        <canvas
          ref={cv}
          role="img"
          aria-label="A cell in the blood, with doors in its wall"
          onPointerDown={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            life.current!.tap(e.clientX - r.left, e.clientY - r.top);
          }}
        />
      </div>
      <p className={s.line} role="status">
        {line}
      </p>
      <div className={s.shop}>
        {SHOP.map((id, i) => {
          const v = l?.stock[i] ?? 0.5;
          const n = l?.count(i) ?? 0;
          return (
            <button
              key={id}
              data-bad={(l?.begun && (v <= LOW || v >= HIGH)) || undefined}
              disabled={l?.auto || l?.over}
              aria-label={`Build a door for ${need(id).name}`}
              onClick={() => {
                sound.click();
                life.current!.build(i);
              }}
              style={{ "--v": v, "--c": need(id).color } as CSSProperties}
            >
              <i />
              <img
                src={creatureSrc(id, v <= LOW ? "asleep" : "awake")}
                alt=""
              />
              <span>
                {need(id).sign}
                <em>{"▮".repeat(n)}</em>
              </span>
            </button>
          );
        })}
      </div>
      <div className={s.people}>
        <button
          aria-pressed={!l?.auto}
          onClick={() => life.current!.start(false)}
        >
          {l?.over && !l.auto ? "Once more" : "You decide"}
        </button>
        <button
          aria-pressed={!!l?.auto}
          onClick={() => life.current!.start(true)}
        >
          The cell decides
        </button>
      </div>
      <div className={s.small}>
        <p>
          <b>No shopping list, no brain.</b> When iron runs low, the note that
          says “build an iron door”{" "}
          <a href="https://www.frontiersin.org/articles/10.3389/fphar.2014.00176">
            lives longer
          </a>
          , so more doors get built. When there is enough, the note falls apart
          and the doors are pulled back in. Zinc and{" "}
          <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC2740366">
            cholesterol
          </a>{" "}
          work in the same way.
        </p>
        <p>
          <b>The shape decides who fits.</b> The door for potassium lets it
          through{" "}
          <a href="https://www.amherst.edu/system/files/media/0820/science.280.69.pdf">
            at least 10,000 times better
          </a>{" "}
          than sodium, although sodium is smaller. A formula tells you how hard
          it pushes. The door tells you who gets in.
        </p>
        <p>
          <b>The red pairs are oxygen.</b> It is small and has no charge, so it
          slips straight through the fat.
        </p>
      </div>
    </>
  );
}
