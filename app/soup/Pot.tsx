"use client";

import { useEffect, useRef } from "react";
import { vegSrc } from "./draw";
import { PLANTS, plant } from "./plants";
import type { Pot, Way } from "./sum";

/* The pot, seen from the side. Things fall in, splash, float or sink, and you
   can stir them with a finger. A tap takes one out again. */

type Bit = {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Turned by, and how fast it turns. */
  a: number;
  va: number;
  r: number;
  /** 0 floats on top, 1 lies on the ground. */
  deep: number;
  wet: boolean;
  /** Seconds until it is dropped. */
  wait: number;
  seed: number;
  out: boolean;
};

type RGB = [number, number, number];
const rgb = (hex: string): RGB => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];
const css = (c: RGB, a = 1, k = 1) =>
  `rgba(${c.map((v) => Math.round(Math.min(255, v * k))).join(",")},${a})`;
const INK = "#181410";
const BROTH = rgb("#f2dfae");
const WAVES = 48;

/** Seeds and leaves swim on top, roots and beans lie at the bottom. */
const DEEP: Record<string, number> = {
  potato: 1,
  beet: 0.95,
  bean: 1,
  lentil: 1,
  barley: 0.95,
  carrot: 0.75,
  kohlrabi: 0.8,
  pumpkin: 0.7,
  apple: 0.35,
  onion: 0.6,
  garlic: 0.85,
  pea: 0.55,
  cabbage: 0.45,
  broccoli: 0.35,
  tomato: 0.4,
  pepper: 0.25,
  mushroom: 0.15,
  celery: 0.5,
};

/** Colours mix here as paint does: a little beetroot goes a long way. */
export function mix(pot: Pot, way: Way): RGB {
  let w = way === "soup" ? 1.6 : 0.05;
  const log = BROTH.map((c) => Math.log(c) * w);
  for (const p of PLANTS) {
    const n = pot[p.id] || 0;
    if (!n || (way === "juice" && !p.press)) continue;
    const k = ((n * p.g) / 100) * p.dye;
    rgb(p.tint).forEach((c, i) => (log[i] += Math.log(Math.max(c, 8)) * k));
    w += k;
  }
  return log.map((l) => Math.exp(l / w)) as RGB;
}

class Brew {
  bits: Bit[] = [];
  way: Way = "soup";
  tint: RGB = [...BROTH];
  aim: RGB = [...BROTH];
  /** How full, 0 to 1. */
  fill = 0.3;
  full = 0.3;
  h = new Float32Array(WAVES);
  v = new Float32Array(WAVES);
  w = 0;
  tall = 0;
  t = 0;
  last = 0;
  raf = 0;
  seen = true;
  dpr = 1;
  skip = false;
  pics = new Map<string, HTMLCanvasElement>();
  drops: { x: number; y: number; vx: number; vy: number }[] = [];
  air: { x: number; y: number; r: number }[] = [];
  hand: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    far: number;
    on?: Bit;
  } | null = null;
  touched = 0;
  onTake: (id: string) => void = () => {};
  g: CanvasRenderingContext2D;

  constructor(public cv: HTMLCanvasElement) {
    this.g = cv.getContext("2d")!;
    for (const p of PLANTS) {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = c.height = 132;
        c.getContext("2d")!.drawImage(img, 0, 0, 132, 132);
        this.pics.set(p.id, c);
      };
      img.src = vegSrc(p.id);
    }
  }

  // ── where the walls are ──
  get box() {
    const { w, tall } = this;
    if (this.way === "juice") {
      const half = Math.min(w * 0.34, 120, tall * 0.42),
        low = tall - 18;
      return {
        l: w / 2 - half,
        r: w / 2 + half,
        top: Math.max(26, low - half * 3),
        low,
      };
    }
    const half = Math.min(w / 2 - 24, 190),
      low = tall - 30;
    return {
      l: w / 2 - half,
      r: w / 2 + half,
      top: Math.max(26, tall * 0.19, low - half * 1.75),
      low,
    };
  }
  level() {
    const b = this.box;
    return b.low - 8 - (b.low - b.top - 26) * this.fill;
  }
  surface(x: number) {
    const b = this.box;
    const k = ((x - b.l) / (b.r - b.l)) * (WAVES - 1);
    const i = Math.max(0, Math.min(WAVES - 2, Math.floor(k)));
    return (
      this.level() + this.h[i] + (this.h[i + 1] - this.h[i]) * (k - i || 0)
    );
  }
  knock(x: number, by: number) {
    const b = this.box;
    const i = Math.round(((x - b.l) / (b.r - b.l)) * (WAVES - 1));
    for (let d = -3; d <= 3; d++)
      if (i + d >= 0 && i + d < WAVES)
        this.v[i + d] += by * Math.exp(-d * d * 0.3);
  }

  size() {
    const b = this.box;
    const room = (b.r - b.l) * (b.low - this.level());
    let need = 0;
    for (const o of this.bits) if (!o.out) need += Math.PI * raw(o.id) ** 2;
    return Math.min(
      Math.min(1.15, (b.r - b.l) / 250),
      Math.sqrt((room * 0.62) / Math.max(need, 1)),
    );
  }

  sync(pot: Pot, way: Way, grams: number, first: boolean) {
    const turned = way !== this.way;
    this.way = way;
    this.aim = mix(pot, way);
    this.full =
      way === "soup"
        ? 0.34 + 0.62 * Math.min(1, grams / 2300)
        : 0.06 + 0.9 * Math.min(1, grams / 2600);
    if (way === "juice") {
      for (const o of this.bits) o.out = true;
      if (turned) this.touch();
      return;
    }
    const b = this.box;
    let wait = 0;
    for (const p of PLANTS) {
      const have = this.bits.filter((o) => o.id === p.id && !o.out);
      const want = pot[p.id] || 0;
      for (const o of have.slice(want)) o.out = true;
      for (let n = have.length; n < want; n++) {
        const many = first || turned;
        this.bits.push({
          id: p.id,
          x: b.l + 30 + Math.random() * Math.max(10, b.r - b.l - 60),
          y: -24,
          vx: (Math.random() - 0.5) * 40,
          vy: 120,
          a: (Math.random() - 0.5) * 1.6,
          va: (Math.random() - 0.5) * 5,
          r: raw(p.id) * 0.9,
          deep: Math.min(
            1,
            Math.max(0, (DEEP[p.id] ?? 0.1) + (Math.random() - 0.5) * 0.35),
          ),
          wet: false,
          wait: many ? (wait += 0.05) : 0,
          seed: Math.random() * 9,
          out: false,
        });
      }
    }
    this.touch();
  }

  touch() {
    this.touched = performance.now();
    this.go();
  }

  go = () => {
    if (!this.raf && this.seen && !document.hidden) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    }
  };
  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  fit() {
    const r = this.cv.getBoundingClientRect();
    if (!r.width) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.w = r.width;
    this.tall = r.height;
    this.cv.width = Math.round(r.width * this.dpr);
    this.cv.height = Math.round(r.height * this.dpr);
    const b = this.box;
    for (const o of this.bits)
      o.x = Math.max(b.l + 12, Math.min(b.r - 12, o.x));
    this.draw();
  }

  frame = (now: number) => {
    this.raf = 0;
    if (!this.seen || document.hidden) return;
    this.raf = requestAnimationFrame(this.frame);
    // left alone it simmers at half the speed: kinder to a phone's battery
    const calm = now - this.touched > 5000;
    this.skip = calm && !this.skip;
    if (this.skip) return;
    let dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    while (dt > 0) {
      const d = Math.min(dt, 1 / 60);
      this.step(d);
      dt -= d;
    }
    this.draw();
  };

  step(dt: number) {
    this.t += dt;
    const { h, v, bits } = this;
    const b = this.box;
    const soup = this.way === "soup";
    // the surface is a string of little springs
    for (let i = 0; i < WAVES; i++) {
      const l = h[Math.max(0, i - 1)],
        r = h[Math.min(WAVES - 1, i + 1)];
      v[i] += ((l + r - 2 * h[i]) * 900 - h[i] * 60) * dt;
      v[i] *= Math.exp(-2.4 * dt);
    }
    for (let i = 0; i < WAVES; i++)
      h[i] = Math.max(-26, Math.min(26, h[i] + v[i] * dt));
    const ease = 1 - Math.exp(-4 * dt);
    this.fill += (this.full - this.fill) * ease;
    for (let i = 0; i < 3; i++)
      this.tint[i] += (this.aim[i] - this.tint[i]) * ease;

    const scale = this.size();
    for (const o of bits) {
      if (o.wait > 0) {
        o.wait -= dt;
        continue;
      }
      o.r += (raw(o.id) * scale - o.r) * ease * 2;
      if (o.out) {
        o.vy -= 2600 * dt;
        o.y += o.vy * dt;
        continue;
      }
      const top = this.surface(o.x);
      if (!o.wet && o.y < top - o.r * 0.2) o.vy += 1500 * dt;
      else {
        if (!o.wet) {
          o.wet = true;
          this.knock(o.x, Math.min(420, o.vy * 0.5) * (o.r / 18));
          for (let i = 0; i < 7; i++)
            this.drops.push({
              x: o.x,
              y: top,
              vx: (Math.random() - 0.5) * 190,
              vy: -120 - Math.random() * 190,
            });
          o.vy *= 0.35;
        }
        const ground = b.low - 9 - o.r * 0.9;
        const to = top + o.r * 0.25 + o.deep * (ground - top - o.r * 0.25);
        o.vy += (to - o.y) * 20 * dt;
        o.vx += Math.sin(this.t * 0.8 + o.seed) * 9 * dt;
        o.va += (Math.sin(this.t * 0.6 + o.seed * 2) * 0.35 - o.a * 0.12) * dt;
        const drag = Math.exp(-3 * dt);
        o.vx *= drag;
        o.vy *= drag;
        o.va *= Math.exp(-1.6 * dt);
      }
    }
    for (let i = 0; i < bits.length; i++) {
      const p = bits[i];
      if (p.out || !p.wet) continue;
      for (let j = i + 1; j < bits.length; j++) {
        const q = bits[j];
        if (q.out || !q.wet) continue;
        const dx = q.x - p.x,
          dy = q.y - p.y,
          min = (p.r + q.r) * 0.86,
          d2 = dx * dx + dy * dy;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2) || 0.01,
          k = ((min - d) / d) * 9 * Math.min(dt * 60, 1);
        p.vx -= dx * k;
        p.vy -= dy * k;
        q.vx += dx * k;
        q.vy += dy * k;
      }
    }
    for (const o of bits) {
      if (o.wait > 0 || o.out) continue;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.a += o.va * dt;
      const ground = b.low - 9 - o.r * 0.86;
      if (o.y > ground) {
        o.y = ground;
        o.vy *= -0.2;
      }
      // the corners of the pot are round
      const round = 26,
        into = Math.max(0, o.y + o.r - (b.low - 8 - round)),
        cut =
          round -
          Math.sqrt(Math.max(0, round ** 2 - Math.min(into, round) ** 2));
      const l = b.l + 8 + o.r * 0.84 + cut,
        r = b.r - 8 - o.r * 0.84 - cut;
      if (o.x < l) {
        o.x = l;
        o.vx = Math.abs(o.vx) * 0.3;
      } else if (o.x > r) {
        o.x = r;
        o.vx = -Math.abs(o.vx) * 0.3;
      }
    }
    this.bits = bits.filter((o) => !(o.out && o.y < -50));
    for (const d of this.drops) {
      d.vy += 900 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
    }
    this.drops = this.drops.filter((d) => d.y < this.level() + 4);
    if (soup && this.air.length < 9 && Math.random() < dt * 3.2)
      this.air.push({
        x: b.l + 24 + Math.random() * (b.r - b.l - 48),
        y: b.low - 12,
        r: 1.6 + Math.random() * 2.6,
      });
    for (const a of this.air) {
      a.y -= (34 + a.r * 9) * dt;
      a.x += Math.sin(this.t * 5 + a.r * 9) * 9 * dt;
    }
    this.air = this.air.filter((a) => {
      if (a.y > this.surface(a.x) + 2 && soup) return true;
      if (soup) this.knock(a.x, -a.r * 5);
      return false;
    });
  }

  vessel(g: CanvasRenderingContext2D, inset: number) {
    const b = this.box;
    g.beginPath();
    if (this.way === "juice") {
      const lean = (b.r - b.l) * 0.11;
      g.moveTo(b.l + inset, b.top);
      g.lineTo(b.l + lean + inset, b.low - inset - 8);
      g.quadraticCurveTo(
        b.l + lean + inset + 1,
        b.low - inset,
        b.l + lean + inset + 9,
        b.low - inset,
      );
      g.lineTo(b.r - lean - inset - 9, b.low - inset);
      g.quadraticCurveTo(
        b.r - lean - inset - 1,
        b.low - inset,
        b.r - lean - inset,
        b.low - inset - 8,
      );
      g.lineTo(b.r - inset, b.top);
    } else {
      const c = 30 - inset;
      g.moveTo(b.l + inset, b.top);
      g.lineTo(b.l + inset, b.low - inset - c);
      g.quadraticCurveTo(
        b.l + inset,
        b.low - inset,
        b.l + inset + c,
        b.low - inset,
      );
      g.lineTo(b.r - inset - c, b.low - inset);
      g.quadraticCurveTo(
        b.r - inset,
        b.low - inset,
        b.r - inset,
        b.low - inset - c,
      );
      g.lineTo(b.r - inset, b.top);
    }
    g.closePath();
  }

  draw() {
    const { g, w, tall, dpr } = this;
    if (!w) return;
    const b = this.box,
      soup = this.way === "soup",
      t = this.t;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, tall);
    g.lineJoin = g.lineCap = "round";
    g.strokeStyle = INK;

    if (soup) {
      // the fire
      const n = Math.round((b.r - b.l - 70) / 26);
      for (let i = 0; i <= n; i++) {
        const x = b.l + 35 + ((b.r - b.l - 70) * i) / n,
          f = 15 + Math.sin(t * 9 + i * 2.1) * 3 + Math.sin(t * 17 + i) * 1.5;
        g.beginPath();
        g.moveTo(x - 7, tall - 4);
        g.quadraticCurveTo(
          x - 7,
          tall - 4 - f * 0.6,
          x + Math.sin(t * 7 + i) * 2,
          tall - 6 - f,
        );
        g.quadraticCurveTo(x + 7, tall - 4 - f * 0.6, x + 7, tall - 4);
        g.closePath();
        g.fillStyle = i % 2 ? "#ff5e4d" : "#ffa02e";
        g.lineWidth = 2.4;
        g.fill();
        g.stroke();
      }
      // hard shadow and handles
      g.save();
      g.translate(6, 6);
      this.vessel(g, 0);
      g.fillStyle = INK;
      g.fill();
      g.restore();
      for (const s of [-1, 1]) {
        const x = s < 0 ? b.l : b.r;
        g.beginPath();
        g.moveTo(x, b.top + 20);
        g.bezierCurveTo(
          x + s * 23,
          b.top + 16,
          x + s * 23,
          b.top + 48,
          x,
          b.top + 44,
        );
        g.lineWidth = 11;
        g.strokeStyle = INK;
        g.stroke();
        g.lineWidth = 5;
        g.strokeStyle = "#ff5e4d";
        g.stroke();
      }
      g.strokeStyle = INK;
    }
    this.vessel(g, 0);
    g.fillStyle = soup ? "#fff6e6" : "rgba(255,255,255,.55)";
    g.fill();

    // inside
    g.save();
    this.vessel(g, soup ? 8 : 6);
    g.fillStyle = soup ? "#d8c8aa" : "rgba(255,255,255,.35)";
    g.fill();
    g.clip();
    const body = () => {
      g.beginPath();
      g.moveTo(b.l, tall);
      for (let i = 0; i < WAVES; i++)
        g.lineTo(
          b.l + ((b.r - b.l) * i) / (WAVES - 1),
          this.level() + this.h[i],
        );
      g.lineTo(b.r, tall);
      g.closePath();
    };
    body();
    g.fillStyle = css(this.tint);
    g.fill();
    g.fillStyle = "rgba(255,255,255,.55)";
    for (const a of this.air) {
      g.beginPath();
      g.arc(a.x, a.y, a.r, 0, 7);
      g.fill();
    }
    for (const o of this.bits) if (!o.out && o.wait <= 0) this.bit(g, o);
    // what is under water takes on the colour of the water
    body();
    g.fillStyle = css(this.tint, 0.3);
    g.fill();
    g.beginPath();
    for (let i = 0; i < WAVES; i++) {
      const x = b.l + ((b.r - b.l) * i) / (WAVES - 1),
        y = this.level() + this.h[i];
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.lineWidth = 7;
    g.strokeStyle = css(this.tint, 1, 1.22);
    g.stroke();
    g.lineWidth = 2.6;
    g.translate(0, -3.5);
    g.strokeStyle = INK;
    g.stroke();
    g.restore();

    // what falls in, or is taken out, passes in front of the rim
    for (const o of this.bits)
      if (o.wait <= 0 && (o.out || !o.wet)) this.bit(g, o);

    g.strokeStyle = INK;
    this.vessel(g, 0);
    g.lineWidth = 3.6;
    g.stroke();
    if (soup) {
      g.beginPath();
      g.roundRect(b.l - 9, b.top - 7, b.r - b.l + 18, 13, 6.5);
      g.fillStyle = "#ff5e4d";
      g.fill();
      g.lineWidth = 3.2;
      g.stroke();
      g.beginPath();
      g.moveTo(b.l + 3, b.top - 2.5);
      g.lineTo(b.l + 40, b.top - 2.5);
      g.lineWidth = 2.4;
      g.strokeStyle = "rgba(255,255,255,.65)";
      g.stroke();
      // steam
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.28 + i / 3) % 1,
          x = w / 2 + (i - 1) * 46,
          y = b.top - 12 - k * 20;
        g.beginPath();
        for (let j = 0; j <= 10; j++) {
          const yy = y - j * 2.2,
            xx = x + Math.sin(j * 0.75 + t * 2 + i) * 4;
          if (j) g.lineTo(xx, yy);
          else g.moveTo(xx, yy);
        }
        g.lineWidth = 3.4;
        g.strokeStyle = `rgba(24,20,16,${0.5 * Math.sin(Math.PI * k)})`;
        g.stroke();
      }
    } else {
      // a straw
      const x = w / 2 + (b.r - b.l) * 0.16;
      g.beginPath();
      g.moveTo(x - 10, this.level() + 20);
      g.lineTo(x + 12, 12);
      g.lineTo(x + 34, 5);
      g.lineWidth = 10;
      g.strokeStyle = INK;
      g.stroke();
      g.lineWidth = 5;
      g.strokeStyle = "#ff90bd";
      g.stroke();
      g.beginPath();
      g.moveTo(b.l + 16, b.top + 16);
      g.lineTo(b.l + 24, b.low - 40);
      g.lineWidth = 5;
      g.strokeStyle = "rgba(255,255,255,.7)";
      g.stroke();
    }
    g.fillStyle = css(this.tint);
    g.strokeStyle = INK;
    g.lineWidth = 2;
    for (const d of this.drops) {
      g.beginPath();
      g.arc(d.x, d.y, 3.4, 0, 7);
      g.fill();
      g.stroke();
    }
  }

  bit(g: CanvasRenderingContext2D, o: Bit) {
    const pic = this.pics.get(o.id);
    if (!pic) return;
    g.save();
    g.translate(o.x, o.y);
    g.rotate(o.a);
    const s = o.r * 2.24;
    g.drawImage(pic, -s / 2, -s / 2, s, s);
    g.restore();
  }

  // ── the hand ──
  down(x: number, y: number) {
    let on: Bit | undefined,
      near = 1e9;
    for (const o of this.bits) {
      if (o.out || o.wait > 0) continue;
      const d = Math.hypot(o.x - x, o.y - y) - o.r;
      if (d < 8 && d < near) {
        near = d;
        on = o;
      }
    }
    this.hand = { x, y, vx: 0, vy: 0, far: 0, on };
    this.touch();
  }
  move(x: number, y: number) {
    const m = this.hand;
    if (!m) return;
    const dx = x - m.x,
      dy = y - m.y;
    m.far += Math.hypot(dx, dy);
    m.x = x;
    m.y = y;
    for (const o of this.bits) {
      if (!o.wet || o.out) continue;
      const k = Math.exp(-((o.x - x) ** 2 + (o.y - y) ** 2) / 2600);
      o.vx += dx * 9 * k;
      o.vy += dy * 9 * k;
      o.va += (dx * (y - o.y) - dy * (x - o.x)) * -0.006 * k;
    }
    if (Math.abs(y - this.surface(x)) < 46) this.knock(x, dy * 3.2);
    this.touch();
  }
  up() {
    const m = this.hand;
    this.hand = null;
    if (m && m.far < 7 && m.on) this.onTake(m.on.id);
  }
}

const raw = (id: string) => 12.5 + Math.sqrt(plant(id).g) * 0.95;

export function PotView({
  pot,
  way,
  grams,
  onTake,
  className,
  label,
}: {
  pot: Pot;
  way: Way;
  grams: number;
  onTake: (id: string) => void;
  className?: string;
  label: string;
}) {
  const cv = useRef<HTMLCanvasElement>(null);
  const brew = useRef<Brew>();
  const first = useRef(true);

  useEffect(() => {
    const el = cv.current!;
    const b = (brew.current = new Brew(el));
    b.fit();
    const ro = new ResizeObserver(() => b.fit());
    ro.observe(el);
    const io = new IntersectionObserver((all) => {
      b.seen = all[all.length - 1].isIntersecting;
      if (b.seen) b.go();
      else b.stop();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", b.go);
    return () => {
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", b.go);
      b.stop();
      first.current = true;
    };
  }, []);

  useEffect(() => {
    brew.current!.onTake = onTake;
  }, [onTake]);

  useEffect(() => {
    brew.current!.sync(pot, way, grams, first.current);
    first.current = false;
  }, [pot, way, grams]);

  const at = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  return (
    <canvas
      ref={cv}
      className={className}
      role="img"
      aria-label={label}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        brew.current!.down(...at(e));
      }}
      onPointerMove={(e) => brew.current!.move(...at(e))}
      onPointerUp={() => brew.current!.up()}
      onPointerCancel={() => (brew.current!.hand = null)}
    />
  );
}
