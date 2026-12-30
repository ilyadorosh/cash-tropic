"use client";

import {
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  cost,
  fewest,
  Lane,
  piles,
  type Shape,
  SHAPES,
  tidy,
  WAYS,
} from "./trace";
import styles from "./sort.module.scss";

const HIGH = 24;
const LEAST = 8;
const MOST = 256;
/** More piles than this are too thin to grab. */
const BY_HAND = 32;
/** Every way gets the same number of steps per second. That is the race. */
const PACE = 120;
const SPEEDS = [0.25, 1, 4, 16];

const INK = "#ececec";
const FAINT = "#3a3a3a";
const FLOOR = "#191919";
/** One colour for each way, the same in its box and on the chart. */
const HUES: Record<string, string> = {
  bubble: "#338ced",
  insertion: "#e76624",
  heap: "#00a888",
  merge: "#d28e05",
  quick: "#e24d8b",
  gravity: "#0aac23",
};
const count = (n: number) => Math.round(n).toLocaleString("en");

/** A canvas as sharp as the screen, and its size in page pixels. */
function sheet(c: HTMLCanvasElement) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const w = c.clientWidth;
  const h = c.clientHeight;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  }
  const g = c.getContext("2d")!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  return { g, w, h };
}

/** Thin dark lines turn the columns into grains, where there is room. */
function grains(g: CanvasRenderingContext2D, w: number, h: number, n: number) {
  const cw = w / n;
  const ch = h / HIGH;
  g.fillStyle = FLOOR;
  if (cw > 5) for (let x = 1; x < n; x++) g.fillRect(x * cw - 0.5, 0, 1, h);
  if (ch > 2.6 && cw > 3)
    for (let y = 1; y < HIGH; y++) g.fillRect(0, y * ch - 0.4, w, 0.8);
}

function drawLane(c: HTMLCanvasElement, lane: Lane) {
  const { g, w, h } = sheet(c);
  const hue = HUES[lane.way.id];
  const n = lane.values.length;
  const cw = w / n;
  const ch = h / HIGH;
  g.fillStyle = hue;
  const sand = lane.cells;
  if (sand) {
    for (let y = 0; y < sand.high; y++)
      for (let x = 0; x < n; x++) {
        const from = x;
        while (x < n && sand.cells[y * n + x]) x++;
        if (x > from)
          g.fillRect(from * cw, h - (y + 1) * ch, (x - from) * cw, ch + 0.3);
      }
  } else {
    const hands = lane.hands();
    lane.values.forEach((v, x) => {
      const held = hands && (hands[1] === x || hands[2] === x);
      g.fillStyle = held ? "#fff" : hue;
      // Too thin to see on its own: the held one gets a little wider.
      const wide = held ? Math.max(cw, 3) : cw + 0.3;
      g.fillRect(x * cw, h - v * ch, wide, v * ch);
    });
  }
  grains(g, w, h, n);
}

/** Your own two hands. */
function Hand({ data, onAgain }: { data: number[]; onAgain(): void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [v, setV] = useState(data);
  const [moves, setMoves] = useState(0);
  const [held, setHeld] = useState<{ i: number; x: number } | null>(null);
  const [at, setAt] = useState(-1);
  const best = useMemo(() => fewest(data), [data]);
  const n = v.length;
  const done = tidy(v);

  const place = (e: PointerEvent) => {
    const box = canvas.current!.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * n;
    return { x, i: Math.max(0, Math.min(n - 1, Math.floor(x))) };
  };
  const swap = (a: number, b: number) => {
    if (a === b) return;
    const next = v.slice();
    [next[a], next[b]] = [next[b], next[a]];
    setV(next);
    setMoves(moves + 1);
  };
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step) setAt(Math.max(0, Math.min(n - 1, at + step)));
    else if (e.key === "Enter" || e.key === " ") {
      if (held) {
        swap(held.i, at);
        setHeld(null);
      } else if (at >= 0) setHeld({ i: at, x: at + 0.5 });
    } else if (e.key === "Escape") setHeld(null);
    else return;
    e.preventDefault();
  };

  useEffect(() => {
    const c = canvas.current!;
    const draw = () => {
      const { g, w, h } = sheet(c);
      const cw = w / n;
      const ch = h / HIGH;
      v.forEach((high, x) => {
        g.globalAlpha = held?.i === x ? 0.25 : 1;
        g.fillStyle = done ? "#fff" : INK;
        g.fillRect(x * cw, h - high * ch, cw + 0.3, high * ch);
      });
      g.globalAlpha = 1;
      grains(g, w, h, n);
      if (at >= 0 && !done) {
        g.strokeStyle = "#338ced";
        g.lineWidth = 2;
        g.strokeRect(at * cw + 1, 1, cw - 2, h - 2);
      }
      if (held) {
        const high = v[held.i];
        g.fillStyle = "#338ced";
        g.fillRect((held.x - 0.5) * cw - 2, h - high * ch, cw + 4, high * ch);
      }
    };
    draw();
    const eye = new ResizeObserver(draw);
    eye.observe(c);
    return () => eye.disconnect();
  }, [v, held, at, n, done]);

  return (
    <section className={styles.hand} aria-label="Sort it yourself">
      <header>
        <h2>You</h2>
        <p role="status">
          {done
            ? moves === 0
              ? "Already tidy."
              : moves <= best
                ? `Sorted in ${moves} moves. Nobody can do it in fewer.`
                : `Sorted in ${moves} moves. ${best} would have been enough.`
            : moves
              ? `${moves} ${moves === 1 ? "move" : "moves"}`
              : "Drag one pile onto another. Small ones go left."}
        </p>
        {moves > 0 && (
          <button type="button" className="ui-link" onClick={onAgain}>
            Again
          </button>
        )}
      </header>
      <canvas
        ref={canvas}
        tabIndex={0}
        role="application"
        aria-label={`${n} piles: ${v.join(", ")}. Arrow keys choose, Enter picks up and swaps.`}
        onKeyDown={keys}
        onBlur={() => setAt(-1)}
        onPointerDown={(e) => {
          if (done) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const p = place(e);
          setHeld(p);
          setAt(p.i);
        }}
        onPointerMove={(e) => {
          if (!held || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const p = place(e);
          setHeld({ i: held.i, x: p.x });
          setAt(p.i);
        }}
        onPointerUp={(e) => {
          if (!held) return;
          swap(held.i, place(e).i);
          setHeld(null);
          setAt(-1);
        }}
        onPointerCancel={() => {
          setHeld(null);
          setAt(-1);
        }}
      />
    </section>
  );
}

const SIZES = Array.from({ length: 32 }, (_, i) => (i + 1) * LEAST);

/** How the work grows. The chart is also the handle for n. */
function Growth({
  shape,
  seed,
  n,
  onSize,
}: {
  shape: Shape;
  seed: number;
  n: number;
  onSize(n: number): void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [top, setTop] = useState(1);
  const lines = useMemo(
    () =>
      WAYS.map((way) => ({
        way,
        // The average of three mixes, so luck doesn't bend the line.
        all: SIZES.map(
          (s) =>
            [1, 2, 3].reduce(
              (sum, seed) => sum + cost(way, piles(shape, s, HIGH, seed)),
              0,
            ) / 3,
        ),
      })),
    [shape],
  );
  const tallest = Math.max(...lines.flatMap((l) => l.all));
  const near = Math.max(0, Math.round(n / LEAST) - 1);
  const twice = useMemo(
    () =>
      WAYS.map((way) => ({
        way,
        a: cost(way, piles(shape, n, HIGH, seed)),
        b: cost(way, piles(shape, n * 2, HIGH, seed)),
      })),
    [shape, n, seed],
  );

  useEffect(() => {
    const c = canvas.current!;
    const draw = () => {
      const { g, w, h } = sheet(c);
      const box = { l: 8, r: w - 92, t: 14, b: h - 26 };
      // Zoomed in, the tall curves simply leave through the roof.
      const roof = tallest / top;
      const X = (s: number) => box.l + (s / MOST) * (box.r - box.l);
      const Y = (v: number) => box.b - (v / roof) * (box.b - box.t);
      g.font = "12px system-ui, sans-serif";
      g.textBaseline = "middle";

      const nice = 10 ** Math.floor(Math.log10(roof));
      const step =
        roof / nice > 5 ? nice * 2 : roof / nice > 2 ? nice : nice / 2;
      g.fillStyle = FAINT;
      for (let v = 0; v <= roof; v += step)
        g.fillRect(box.l, Math.round(Y(v)), box.r - box.l, 1);
      g.fillStyle = "#a8a8a8";
      for (let v = step; v <= roof; v += step)
        g.fillText(count(v), box.l, Y(v) - 9);
      g.textAlign = "center";
      for (const s of [64, 128, 192, 256])
        g.fillText(String(s), X(s), box.b + 14);
      g.textAlign = "left";
      g.fillText("piles", box.l, box.b + 14);

      g.strokeStyle = INK;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(X(n), box.t);
      g.lineTo(X(n), box.b);
      g.stroke();

      g.save();
      g.beginPath();
      g.rect(0, box.t, w, box.b - box.t + 6);
      g.clip();
      g.lineWidth = 2;
      g.lineJoin = "round";
      for (const { way, all } of lines) {
        g.strokeStyle = HUES[way.id];
        g.beginPath();
        g.moveTo(X(0), Y(0));
        all.forEach((v, i) => g.lineTo(X(SIZES[i]), Y(v)));
        g.stroke();
      }
      for (const { way, all } of lines) {
        g.beginPath();
        g.arc(X(SIZES[near]), Y(all[near]), 5, 0, 7);
        g.fillStyle = HUES[way.id];
        g.fill();
        g.strokeStyle = FLOOR;
        g.stroke();
      }
      g.restore();

      // The names, pushed apart where the curves lie close together.
      const names = lines
        .map(({ way, all }) => {
          const out = all.findIndex((v) => v > roof);
          const x = out < 0 ? box.r : X(SIZES[Math.max(0, out - 1)]);
          const y = Math.max(box.t, Y(all[all.length - 1]));
          return { way, x, y, at: y, out: out >= 0 };
        })
        .sort((a, b) => b.y - a.y);
      let floor = box.b + 2;
      for (const name of names) {
        name.at = Math.min(name.at, floor);
        floor = name.at - 15;
      }
      for (const { way, y, at, out } of names) {
        g.strokeStyle = HUES[way.id];
        g.lineWidth = 1;
        g.beginPath();
        if (!out) g.moveTo(box.r + 2, y);
        else g.moveTo(box.r + 10, at);
        g.lineTo(box.r + 16, at);
        g.stroke();
        g.fillStyle = INK;
        g.fillText(out ? `${way.name} ↑` : way.name, box.r + 21, at);
      }
    };
    draw();
    const eye = new ResizeObserver(draw);
    eye.observe(c);
    return () => eye.disconnect();
  }, [lines, n, near, tallest, top]);

  const grab = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.type === "pointerdown")
      e.currentTarget.setPointerCapture(e.pointerId);
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const box = e.currentTarget.getBoundingClientRect();
    const s = ((e.clientX - box.left - 8) / (box.width - 100)) * MOST;
    onSize(Math.max(LEAST, Math.min(MOST, Math.round(s / LEAST) * LEAST)));
  };

  return (
    <section className={styles.growth}>
      <header>
        <h2>What more sand costs</h2>
        <button
          type="button"
          className="ui-link"
          onClick={() => setTop(top === 1 ? 16 : top === 16 ? 160 : 1)}
        >
          {top === 160 ? "See it all" : "Look closer at the floor"}
        </button>
      </header>
      <canvas
        ref={canvas}
        role="img"
        aria-label="Steps needed for up to 256 piles. The numbers are in the table below."
        onPointerDown={grab}
        onPointerMove={grab}
      />
      <table>
        <thead>
          <tr>
            <th scope="col">Steps</th>
            <th scope="col">{n} piles</th>
            <th scope="col">Twice that</th>
            <th scope="col">Work</th>
          </tr>
        </thead>
        <tbody>
          {twice.map(({ way, a, b }) => (
            <tr key={way.id}>
              <th scope="row">
                <i style={{ background: HUES[way.id] }} />
                {way.name}
              </th>
              <td>{count(a)}</td>
              <td>{count(b)}</td>
              <td>×{(b / Math.max(1, a)).toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default function Sort() {
  const [n, setN] = useState(24);
  const [shape, setShape] = useState<Shape>("random");
  const [seed, setSeed] = useState(1);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(true);
  const canvases = useRef<(HTMLCanvasElement | null)[]>([]);
  const counters = useRef<(HTMLElement | null)[]>([]);
  const time = useRef(0);

  const data = useMemo(() => piles(shape, n, HIGH, seed), [shape, n, seed]);
  const lanes = useMemo(() => WAYS.map((way) => new Lane(way, data)), [data]);
  const longest = Math.max(...lanes.map((l) => l.count));

  const show = useCallback(() => {
    lanes.forEach((lane, i) => {
      lane.seek(time.current);
      const c = canvases.current[i];
      if (c) drawLane(c, lane);
      const text = counters.current[i];
      if (text) {
        const done = lane.at >= lane.count;
        text.textContent = `${count(lane.at)} ${lane.cells ? "rounds" : "steps"}`;
        text.dataset.done = String(done);
      }
    });
  }, [lanes]);

  // New sand, new race.
  useEffect(() => {
    time.current = 0;
    setPlaying(!matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, [lanes]);

  useEffect(() => {
    show();
    const eye = new ResizeObserver(show);
    canvases.current.forEach((c) => c && eye.observe(c));
    return () => eye.disconnect();
  }, [show]);

  useEffect(() => {
    if (!playing) return;
    let id = 0;
    let last = performance.now();
    const beat = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      time.current = Math.min(longest, time.current + dt * PACE * speed);
      show();
      if (time.current >= longest) setPlaying(false);
      else id = requestAnimationFrame(beat);
    };
    id = requestAnimationFrame(beat);
    return () => cancelAnimationFrame(id);
  }, [playing, speed, longest, show]);

  const go = () => {
    if (!playing && time.current >= longest) time.current = 0;
    setPlaying(!playing);
  };
  const jump = (to: number) => {
    time.current = Math.max(0, Math.min(longest, to));
    setPlaying(false);
    show();
  };
  const scrub = (e: PointerEvent<HTMLCanvasElement>, lane: Lane) => {
    if (e.type === "pointerdown")
      e.currentTarget.setPointerCapture(e.pointerId);
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const box = e.currentTarget.getBoundingClientRect();
    jump(((e.clientX - box.left) / box.width) * lane.count);
  };

  return (
    <div className={`ui ${styles.root}`}>
      <div className={styles.scroll}>
        <div className={styles.page}>
          <h1>Sand Sort</h1>
          <p className={styles.lead}>
            Put the piles in order, by hand or by idea. Every idea gets the same
            number of steps per second.
          </p>

          <div className={styles.controls}>
            <label className={styles.size}>
              <b>{n}</b> piles
              <input
                type="range"
                min={LEAST}
                max={MOST}
                step={LEAST}
                value={n}
                onChange={(e) => setN(Number(e.target.value))}
              />
            </label>
            <div role="group" aria-label="The sand" className={styles.row}>
              {SHAPES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="ui-btn"
                  aria-pressed={shape === s.id}
                  onClick={() => {
                    setShape(s.id);
                    setSeed(seed + 1);
                  }}
                >
                  {s.name}
                </button>
              ))}
            </div>
          </div>

          {n <= BY_HAND ? (
            <Hand
              key={`${shape} ${n} ${seed}`}
              data={data}
              onAgain={() => setSeed(seed + 1)}
            />
          ) : (
            <p className={styles.many}>
              {n} piles are too many for two hands. This is where ideas begin.
            </p>
          )}

          <div className={styles.race}>
            <button type="button" className="ui-btn ui-go" onClick={go}>
              {playing ? "Pause" : "Play"}
            </button>
            <div role="group" aria-label="Speed" className={styles.row}>
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className="ui-btn"
                  aria-pressed={speed === s}
                  onClick={() => setSpeed(s)}
                >
                  {s === 0.25 ? "¼×" : `${s}×`}
                </button>
              ))}
            </div>
            <p>Drag across a box to move through time.</p>
          </div>

          <ul className={styles.lanes}>
            {lanes.map((lane, i) => (
              <li key={lane.way.id}>
                <header>
                  <h2>{lane.way.name}</h2>
                  <span
                    ref={(el) => {
                      counters.current[i] = el;
                    }}
                  />
                </header>
                <canvas
                  ref={(el) => {
                    canvases.current[i] = el;
                  }}
                  tabIndex={0}
                  role="img"
                  aria-label={`${lane.way.name}: ${count(lane.count)} steps for ${n} piles. Left and right move through time.`}
                  onPointerDown={(e) => scrub(e, lane)}
                  onPointerMove={(e) => scrub(e, lane)}
                  onKeyDown={(e) => {
                    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
                    if (!by) return;
                    e.preventDefault();
                    jump(Math.floor(time.current) + by);
                  }}
                />
                <p>{lane.way.how}</p>
              </li>
            ))}
          </ul>

          <Growth shape={shape} seed={seed} n={n} onSize={setN} />
        </div>
      </div>
    </div>
  );
}
