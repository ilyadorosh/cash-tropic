"use client";

import {
  type KeyboardEvent,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import { tick } from "../engine/bell";
import { buzz } from "../engine/fingers";
import { createPlay, type Play } from "../t/play";
import { Figures, Formula, keysFor, useLook, Wheel } from "../t/Wheels";
import styles from "./quarter.module.scss";
import type { Site } from "./site";
import { type Turn, TURNS } from "./turns";

/** As you left it. */
const LEFT = "earth-quarter";
interface Left {
  at: number;
  values: number[];
  houses: boolean;
}
function left(): Left {
  const first = { at: 0, values: [360, 1], houses: true };
  try {
    const was: Left = JSON.parse(localStorage.getItem(LEFT) ?? "null");
    const { knobs } = TURNS[was.at];
    const fits = knobs.every(
      (k, i) => was.values[i] >= k.from && was.values[i] <= k.to,
    );
    return fits ? was : first;
  } catch {
    return first;
  }
}

/**
 * The wheel by the station. One number in your hand, and with it a whole quarter
 * of the town: as houses, or as hills with flowers on them.
 */
export default function Quarter({
  site,
  push,
  back,
}: {
  site: Site;
  /** The picture makes room: so far to the left, and so far up. */
  push(x: number, y: number): void;
  back(): void;
}) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [was] = useState(left);
  const [houses, setHouses] = useState(was.houses);
  const built = useRef(houses);
  const foot = useRef<HTMLDivElement>(null);
  const stage = useRef<ReturnType<Site["wheel"]>>(null);
  const play = useRef<Play>();
  play.current ??= createPlay(
    {
      change: redraw,
      click(high) {
        tick(0.8 + high * 0.7);
        buzz(3);
      },
      stop() {
        tick(1.9);
        buzz(12);
      },
    },
    TURNS,
    was,
  );
  const p = play.current;
  const looks = useLook(stage);

  const grow = () =>
    stage.current?.ask(
      (to, wish) => (p.figure as Turn).grow(p.values, to, wish),
      built.current,
    );
  useEffect(() => {
    const s = (stage.current = site.wheel((dt) => void p.step(dt)));
    if (!s) return back();
    p.on({
      show() {
        s.mark(p.mark);
        grow();
      },
      tilt: s.tilt,
      wake() {},
      get tilted() {
        return s.tilted;
      },
    });
    if (process.env.NODE_ENV !== "production") (window as any).__one = p;
    return () => {
      s.leave();
      const { at, values } = p;
      try {
        localStorage.setItem(
          LEFT,
          JSON.stringify({ at, values, houses: built.current }),
        );
      } catch {
        // Then it starts with the heart again.
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    const room = () => {
      const { left, width, height } = foot.current!.getBoundingClientRect();
      // On a wide screen the wheel stands next to it, and not below it.
      if (left > innerWidth / 2) push(width / 2, 0);
      else push(0, height / 2 - 20);
    };
    const look = new ResizeObserver(room);
    look.observe(foot.current!);
    return () => {
      look.disconnect();
      push(0, 0);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const out = useRef(back);
  out.current = back;
  useEffect(() => {
    const down = (e: globalThis.KeyboardEvent) => {
      const mine =
        e.key === "Escape"
          ? (out.current(), true)
          : keysFor(p, e as unknown as KeyboardEvent);
      if (!mine) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", down, true);
    return () => window.removeEventListener("keydown", down, true);
  }, [p]);

  const become = (next: boolean) => {
    buzz(6);
    built.current = next;
    setHouses(next);
    grow();
  };
  return (
    <section
      className={styles.quarter}
      aria-label="One number"
      onWheel={(e) => {
        if (e.ctrlKey) return stage.current?.zoom(Math.exp(-e.deltaY / 200));
        p.hold(true);
        p.turn(e.deltaY / 900, 0.2);
        p.hold(false);
      }}
    >
      <div className={styles.look} {...looks} />
      <header>
        <h2>{p.figure.name(p.values)}</h2>
        <output>{p.figure.comes(p.values)}</output>
        <p>
          <Formula p={p} />
        </p>
      </header>
      <div ref={foot} className={styles.foot}>
        <p aria-live="polite">{p.says}</p>
        <Figures p={p} />
        <div className={styles.row}>
          <button
            type="button"
            aria-label={houses ? "Make hills of it" : "Make houses of it"}
            onClick={() => become(!houses)}
          >
            <b>{houses ? "🏘️" : "⛰️"}</b>
            {houses ? "Houses" : "Hills"}
          </button>
          <Wheel p={p} />
          <button type="button" onClick={back}>
            <b>✓</b>
            Leave it so
          </button>
        </div>
      </div>
    </section>
  );
}
