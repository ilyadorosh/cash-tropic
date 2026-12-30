"use client";

import { type PointerEvent, useEffect, useRef, useState } from "react";
import { forget, keep, load } from "./keep";
import { RING, ringAt, shape } from "./land";
import { createLight, LENS, type Light, type View } from "./light";
import {
  BORE,
  boxes,
  type Hands,
  type Kind,
  type Machine,
  run,
  spot,
  start,
  wrap,
} from "./machines";
import { CUBIC, Earth, HOLD, type Piece, PIECES, turned } from "./matter";
import styles from "./earth.module.scss";

const MACHINES: Array<{ id: Kind; name: string; far: number }> = [
  { id: "wheel", name: "Excavator", far: 66 },
  { id: "dozer", name: "Dozer", far: 38 },
  { id: "borer", name: "Borer", far: 40 },
  { id: "lifter", name: "Lifter", far: 64 },
];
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
/** How far from behind you look, so the working end is in sight. */
const SIDE: Record<Kind, number> = {
  wheel: 0.55,
  dozer: 0.25,
  borer: 0.95,
  lifter: 0,
};
const STEP = 1 / 60;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const cubic = (n: number) => `${(n * CUBIC).toLocaleString("en")} m³`;

interface Facts {
  load: number;
  parts: number;
  closed: boolean;
  under: boolean;
}

/** Everything that lives outside of React. */
function createSite(
  canvas: HTMLCanvasElement,
  over: HTMLCanvasElement,
  tell: {
    facts(f: Facts): void;
    say(text: string): void;
    broken(why: string): void;
  },
) {
  const e = new Earth();
  let light: Light = createLight(canvas, e);
  const pen = over.getContext("2d")!;
  const held = new Set<string>();
  const stick = { x: 0, y: 0 };
  const look = { yaw: 0, tilt: 0.42, zoom: 1, at: -9 };
  let me: Machine;
  let piece: Piece = PIECES[0].piece;
  let copied: Piece | null = null;
  let parts = 0;
  let closed = false;
  let beam = 0;
  let clock = 0;
  let last = 0;
  let owed = 0;
  let frame = 0;
  let area = 0;
  let slow = 0;
  let count = 0;
  let growAt = 0;
  let savedAt = 0;
  let saved = 0;
  let saving = false;
  let gone = false;
  let seen = { x: 0, y: 0, z: 0 };
  let small = false;
  let fixed = false;
  const touch = matchMedia("(pointer: coarse)").matches;

  const hands = (): Hands => ({
    gas: clamp(
      (held.has("up") ? 1 : 0) - (held.has("down") ? 1 : 0) - stick.y,
      -1,
      1,
    ),
    steer: clamp(
      (held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0) + stick.x,
      -1,
      1,
    ),
    lift: (held.has("rise") ? 1 : 0) - (held.has("sink") ? 1 : 0),
    dig: held.has("dig"),
    dump: held.has("dump"),
  });

  function moment() {
    const h = hands();
    if (me.kind === "lifter") {
      run(me, e, { ...h, dig: false, dump: false }, STEP);
      if (h.dig) {
        const y = e.top(me.x, me.z);
        e.eat(me.x, y - 1, me.z, 5, 60);
      }
    } else run(me, e, h, STEP);
    e.step();
    clock += STEP;
    if (e.load >= HOLD && (h.dig || me.kind === "borer") && count % 60 === 0)
      tell.say("Your load is full. It has to go somewhere.");
  }

  function eyes(dt: number): View & { under: boolean } {
    const { far } = MACHINES.find((k) => k.id === me.kind)!;
    // It swings back behind you, once you drive and stop looking around.
    if (clock - look.at > 1.2 && Math.abs(me.speed) > 3)
      // A little from the side, where the arm and the blade can be seen.
      look.yaw +=
        wrap(me.yaw - SIDE[me.kind] - look.yaw) * (1 - Math.exp(-dt / 0.45));
    const below = me.kind === "lifter" ? e.top(me.x, me.z) : me.y;
    const middle = {
      x: me.x,
      // The lifter shares the picture with the place it hangs over.
      y:
        me.kind === "lifter"
          ? below + (me.y - below) * 0.42
          : me.y + (me.kind === "borer" ? BORE : 7),
      z: me.z,
    };
    const near = 1 - Math.exp(-dt / 0.06);
    seen.x += (middle.x - seen.x) * near;
    seen.y += (middle.y - seen.y) * near;
    seen.z += (middle.z - seen.z) * near;
    // Upright screens need to stand further back.
    const wide = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const d = (far + (me.y - below) * 0.9) * look.zoom * (wide < 1 ? 1.3 : 1);
    const under = e.top(me.x, me.z) > me.y + 13;
    small = under;
    let { tilt } = look;
    const place = (t: number) => [
      seen.x - Math.sin(look.yaw) * Math.cos(t) * d,
      seen.y + Math.sin(t) * d,
      seen.z - Math.cos(look.yaw) * Math.cos(t) * d,
    ];
    let eye = place(tilt);
    if (!under)
      for (
        let i = 0;
        i < 22 &&
        eye[1] < e.top(eye[0], eye[2]) + 3 &&
        e.top(eye[0], eye[2]) < 96;
        i++
      )
        eye = place((tilt = Math.min(1.45, tilt + 0.06)));
    const ahead = [seen.x - eye[0], seen.y - eye[1], seen.z - eye[2]].map(
      (v) => v / d,
    );
    const flat = Math.hypot(ahead[0], ahead[2]) || 1;
    // Right of the view, in a world where x runs left when you look along z.
    const right = [-ahead[2] / flat, 0, ahead[0] / flat];
    const up = [
      right[1] * ahead[2] - right[2] * ahead[1],
      right[2] * ahead[0] - right[0] * ahead[2],
      right[0] * ahead[1] - right[1] * ahead[0],
    ];
    return {
      eye: eye as View["eye"],
      right: right as View["right"],
      up: up as View["up"],
      ahead: ahead as View["ahead"],
      cut: under ? d - 2 : 0,
      time: clock,
      under,
    };
  }

  function sketch(v: View) {
    const w = over.clientWidth;
    const h = over.clientHeight;
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (
      over.width !== Math.round(w * dpr) ||
      over.height !== Math.round(h * dpr)
    ) {
      over.width = Math.round(w * dpr);
      over.height = Math.round(h * dpr);
    }
    pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    pen.clearRect(0, 0, w, h);
    const flat = (x: number, y: number, z: number) => {
      const d = [x - v.eye[0], y - v.eye[1], z - v.eye[2]];
      const on = (a: number[]) => d[0] * a[0] + d[1] * a[1] + d[2] * a[2];
      const far = on(v.ahead);
      if (far < 2) return null;
      const s = (LENS * h) / 2 / far;
      return { x: w / 2 + on(v.right) * s, y: h / 2 - on(v.up) * s, s };
    };
    const line = (points: Array<[number, number, number]>, close = false) => {
      pen.beginPath();
      let on = false;
      points.forEach((p) => {
        const q = flat(...p);
        if (!q) return void (on = false);
        if (on) pen.lineTo(q.x, q.y);
        else pen.moveTo(q.x, q.y);
        on = true;
      });
      if (close) pen.closePath();
      pen.stroke();
    };

    if (me.kind === "borer" && !closed) {
      // The circle to dig, seen through the ground.
      for (let i = 0; i < RING.parts; i++) {
        const p = ringAt(i);
        const q = flat(p.x, p.y, p.z);
        if (!q) continue;
        const done = !e.solid(p.x, p.y, p.z);
        pen.fillStyle = done ? "#7dffb0" : "#ffb25e";
        pen.globalAlpha = done ? 0.95 : 0.8;
        pen.beginPath();
        pen.arc(q.x, q.y, clamp(q.s * 0.7, 1.4, 7), 0, 7);
        pen.fill();
      }
      pen.globalAlpha = 1;
    }
    if (closed) run2(flat, line);
    if (me.kind === "lifter") {
      const s = spot(me, e, piece);
      const top = s.y + piece.h;
      const ok = piece.cost <= e.load;
      pen.strokeStyle = ok ? "#ffffff" : "#ff8a70";
      pen.lineWidth = 1.5;
      const a = [s.x, s.z];
      const b = [s.x + piece.w, s.z + piece.d];
      for (const y of [s.y, top])
        line(
          [
            [a[0], y, a[1]],
            [b[0], y, a[1]],
            [b[0], y, b[1]],
            [a[0], y, b[1]],
          ],
          true,
        );
      for (const [x, z] of [
        [a[0], a[1]],
        [b[0], a[1]],
        [b[0], b[1]],
        [a[0], b[1]],
      ])
        line([
          [x, s.y, z],
          [x, top, z],
        ]);
      pen.setLineDash([5, 5]);
      line([
        [me.x, me.y - 1, me.z],
        [me.x, top, me.z],
      ]);
      pen.setLineDash([]);
    }
  }

  /** Protons, both ways round, and what happens when they meet. */
  function run2(
    flat: (
      x: number,
      y: number,
      z: number,
    ) => { x: number; y: number; s: number } | null,
    line: (p: Array<[number, number, number]>) => void,
  ) {
    const t = beam % 14;
    const angle = 0.5 * t * t;
    pen.globalCompositeOperation = "lighter";
    const on = (a: number, y = 0, r = 0): [number, number, number] => [
      RING.x + Math.cos(a) * (RING.r + r),
      RING.y + y,
      RING.z + Math.sin(a) * (RING.r + r),
    ];
    if (t < 11)
      for (const [way, hue] of [
        [1, "255,150,80"],
        [-1, "90,190,255"],
      ] as const)
        for (let i = 0; i < 26; i++) {
          const q = flat(...on(way * (angle - i * 0.012 * (1 + t))));
          if (!q) continue;
          pen.fillStyle = `rgba(${hue},${0.75 * (1 - i / 26)})`;
          pen.beginPath();
          pen.arc(q.x, q.y, clamp(q.s * (2.4 - i * 0.06), 1.5, 26), 0, 7);
          pen.fill();
        }
    else {
      // Curved tracks out of one point, like a picture from a detector.
      const age = t - 11;
      const [cx, cy, cz] = on(0);
      pen.lineWidth = 1.6;
      for (let i = 0; i < 46; i++) {
        const a = i * 2.39996;
        const y = 1 - (i / 45) * 1.6;
        const r = Math.sqrt(Math.max(0, 1 - y * y));
        const bend = ((i * 37) % 11) / 5 - 1;
        const points: Array<[number, number, number]> = [];
        const long = Math.min(1, age * 1.6) * (30 + ((i * 53) % 40));
        for (let k = 0; k <= 14; k++) {
          const far = (k / 14) * long;
          const b = a + bend * far * 0.03;
          points.push([
            cx + Math.cos(b) * r * far,
            cy + y * far,
            cz + Math.sin(b) * r * far,
          ]);
        }
        pen.strokeStyle = `hsla(${(i * 47) % 360},95%,68%,${clamp(3 - age, 0, 1) * 0.85})`;
        line(points);
      }
    }
    pen.globalCompositeOperation = "source-over";
  }

  function fit() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const most = w * h * Math.min(1.5, devicePixelRatio || 1) ** 2;
    if (!area) area = touch ? 190_000 : 420_000;
    area = clamp(area, 45_000, most);
    const s = Math.sqrt(area / (w * h));
    const nw = Math.max(1, Math.round(w * s));
    const nh = Math.max(1, Math.round(h * s));
    if (nw !== canvas.width || nh !== canvas.height) {
      canvas.width = nw;
      canvas.height = nh;
    }
  }

  function beat(now: number) {
    frame = requestAnimationFrame(beat);
    try {
      if (!light.ready()) return void (last = now);
    } catch (error) {
      cancelAnimationFrame(frame);
      return tell.broken(error instanceof Error ? error.message : "");
    }
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    owed = Math.min(owed + dt, STEP * 4);
    for (; owed >= STEP; owed -= STEP) moment();
    // The screen says how many pixels it can take.
    slow += (dt - slow) * 0.08;
    if (++count % 20 === 0 && !fixed) {
      if (slow > 0.022) {
        area *= 0.8;
        growAt = clock + 6;
      } else if (slow < 0.0178 && clock > growAt) area *= 1.12;
      fit();
    }
    if (closed) beam += dt;
    const v = eyes(dt);
    light.draw(v, boxes(me));
    sketch(v);
    if (count % 12 === 0) survey();
    if (clock - savedAt > 8) void save();
  }

  function survey() {
    parts = 0;
    for (let i = 0; i < RING.parts; i++) {
      const p = ringAt(i);
      if (!e.solid(p.x, p.y, p.z)) parts++;
    }
    if (parts === RING.parts && !closed) {
      closed = true;
      beam = 0;
      saved = -1;
      tell.say("The ring is closed. Protons are on their way.");
    }
    tell.facts({ load: e.load, parts, closed, under: small });
  }

  async function save() {
    savedAt = clock;
    if (saving || gone || saved === e.changes) return;
    saving = true;
    const mark = e.changes;
    try {
      await keep(
        e,
        { kind: me.kind, x: me.x, y: me.y, z: me.z, yaw: me.yaw },
        closed,
      );
      saved = mark;
    } catch {
      tell.say("This browser won't let me save your land.");
      savedAt = Infinity;
    }
    saving = false;
  }

  function begin(kind: Kind = "wheel", x = 176, z = 150) {
    me = start(kind, x, z, e);
    look.yaw = me.yaw - SIDE[kind];
    seen = { x: me.x, y: me.y + 6, z: me.z };
  }

  const hide = () => {
    held.clear();
    stick.x = stick.y = 0;
    if (document.hidden) void save();
  };
  document.addEventListener("visibilitychange", hide);
  window.addEventListener("blur", hide);
  const eye = new ResizeObserver(fit);

  return {
    async open() {
      let kept: Awaited<ReturnType<typeof load>> = null;
      try {
        kept = await load(e);
      } catch {
        // Private browsing, or a damaged save: a new land.
      }
      if (gone) return null;
      if (kept) {
        begin(kept.me.kind, kept.me.x, kept.me.z);
        Object.assign(me, { y: kept.me.y, yaw: kept.me.yaw });
        look.yaw = me.yaw;
        closed = kept.closed;
      } else {
        shape(e);
        begin();
      }
      saved = e.changes;
      eye.observe(canvas);
      fit();
      last = performance.now();
      frame = requestAnimationFrame(beat);
      return me.kind;
    },
    hold(what: string, on: boolean) {
      if (on) held.add(what);
      else held.delete(what);
      if (on && what === "dump" && me?.kind === "lifter") {
        const s = spot(me, e, piece);
        if (piece.cost > e.load)
          tell.say(`That needs ${cubic(piece.cost)}. Dig some first.`);
        else if (!e.build(piece, s.x, s.y, s.z))
          tell.say("It doesn't fit here.");
      }
    },
    stick(x: number, y: number) {
      stick.x = x;
      stick.y = y;
    },
    look(dx: number, dy: number) {
      look.yaw -= dx * 0.006;
      look.tilt = clamp(look.tilt + dy * 0.005, -0.15, 1.45);
      look.at = clock;
    },
    zoom(by: number) {
      look.zoom = clamp(look.zoom * by, 0.4, 4.5);
    },
    use(kind: Kind) {
      const { x, z, yaw } = me;
      const y = me.y;
      me = start(kind, x, z, e);
      me.yaw = yaw;
      if (kind === "lifter") me.y = e.top(x, z) + 24;
      else if (small) me.y = y;
    },
    piece(p: Piece) {
      piece = p;
    },
    turn() {
      piece = turned(piece);
    },
    copy() {
      const y = e.top(me.x, me.z);
      copied = e.copy(Math.round(me.x), y - 4, Math.round(me.z), 18);
      if (copied) piece = copied;
      return copied;
    },
    async again() {
      e.cells.fill(0);
      e.load = 0;
      shape(e);
      closed = false;
      begin();
      await forget().catch(() => {});
    },
    /** For pictures: this many, however long it takes. */
    pixels(n: number) {
      fixed = true;
      area = n;
      fit();
    },
    /** For tests. */
    peek: () => ({ me, e, area, slow, look, closed }),
    free() {
      void save();
      gone = true;
      cancelAnimationFrame(frame);
      eye.disconnect();
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("blur", hide);
      light.free();
      light = null as unknown as Light;
    },
  };
}
type Site = ReturnType<typeof createSite>;

export default function Earthworks() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const site = useRef<Site | null>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const [ready, setReady] = useState(false);
  const [broken, setBroken] = useState("");
  const [kind, setKind] = useState<Kind>("wheel");
  const [chosen, setChosen] = useState("Floor");
  const [mine, setMine] = useState<Piece | null>(null);
  const [said, setSaid] = useState("");
  const [touch, setTouch] = useState(false);
  const [facts, setFacts] = useState<Facts>({
    load: 0,
    parts: 0,
    closed: false,
    under: false,
  });

  useEffect(() => {
    setTouch(matchMedia("(pointer: coarse)").matches);
    let s: Site;
    try {
      s = createSite(canvas.current!, over.current!, {
        facts: (f) =>
          setFacts((old) =>
            old.load === f.load &&
            old.parts === f.parts &&
            old.closed === f.closed &&
            old.under === f.under
              ? old
              : f,
          ),
        say: setSaid,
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
    });
    const typing = (e: KeyboardEvent) =>
      (e.target as HTMLElement).closest?.("input, textarea, select");
    const down = (e: KeyboardEvent) => {
      if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      const what = KEYS[key];
      if (what) {
        // Space would also press the button you clicked last.
        e.preventDefault();
        if (!e.repeat) s.hold(what, true);
      } else if (/^[1-4]$/.test(key)) choose(MACHINES[Number(key) - 1].id);
      else if (key === "q") s.turn();
      else if (key === "c") copy();
    };
    const up = (e: KeyboardEvent) => {
      const what = KEYS[e.key.toLowerCase()];
      if (what) s.hold(what, false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      s.free();
      site.current = null;
    };
    // The handlers only touch refs and setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    choose("lifter");
    const got = s.copy();
    if (!got) return setSaid("There is nothing to copy here.");
    setMine(got);
    setChosen("Your copy");
    setSaid(`Copied ${cubic(got.cost)}. Fly on and place it again.`);
  }
  const take = (name: string, p: Piece) => {
    site.current?.piece(p);
    setChosen(name);
  };

  // One finger looks around, two bring it closer.
  const press = (e: PointerEvent) => {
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

  const lifter = kind === "lifter";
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
  const goal = facts.closed
    ? "The collider runs. The land is yours."
    : kind === "borer"
      ? facts.parts
        ? `Ring ${Math.floor((facts.parts / RING.parts) * 100)}% dug. Hold Dig and drive along the lights.`
        : "Hold Dig and Down to dive to the lights. There it follows them by itself."
      : lifter
        ? "Place floors on floors, or copy what already stands."
        : kind === "dozer"
          ? "Hold Dig and drive. The blade makes everything level."
          : "Hold Dig and drive into a hill. Dump puts it down again.";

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
        setKind("wheel");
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
        onPointerDown={press}
        onPointerMove={slide}
        onPointerUp={lift}
        onPointerCancel={lift}
        onWheel={(e) => site.current?.zoom(Math.exp(e.deltaY * 0.001))}
        aria-label="A valley you can dig and build in"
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
              onClick={() => choose(m.id)}
            >
              {m.name}
              {!touch && <kbd>{i + 1}</kbd>}
            </button>
          ))}
        </div>
        <div className={styles.facts}>
          <span
            className={styles.load}
            data-full={facts.load >= HOLD || undefined}
          >
            <i style={{ width: `${(facts.load / HOLD) * 100}%` }} />
            <b>{cubic(facts.load)}</b> on board
          </span>
          <p>
            {goal} {touch && fresh}
          </p>
        </div>
      </div>
      <p className={styles.said} role="status" data-on={!!said || undefined}>
        {said}
      </p>
      {touch && <Stick move={(x, y) => site.current?.stick(x, y)} />}
      <div className={styles.hands}>
        {lifter && (
          <div className={styles.pieces} role="group" aria-label="Pieces">
            {PIECES.map((p) => (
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
          {kind !== "dozer" && holdable("rise", "Up", "R")}
          {holdable("dig", "Dig", "Space")}
          {kind !== "dozer" && holdable("sink", "Down", "F")}
          {holdable("dump", lifter ? "Place" : "Dump", "X")}
        </div>
      </div>
      {!touch && (
        <p className={styles.help}>
          WASD to drive, drag to look, wheel to zoom. {fresh}
        </p>
      )}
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
