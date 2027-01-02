"use client";

import Link from "next/link";
import {
  type KeyboardEvent,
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
import { Figures, Formula, keysFor, useLook, Wheel } from "./Wheels";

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
  const { figure, values } = p;
  const looks = useLook(stage);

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
    if (keysFor(p, e)) e.preventDefault();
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
          <Formula p={p} />
        </p>
      </div>
      {broken && (
        <p className={styles.sorry}>This browser can&apos;t draw in 3D.</p>
      )}
      <div ref={foot} className={styles.foot}>
        <p className={styles.says} aria-live="polite">
          {p.says}
        </p>
        <Figures p={p} />
        <Wheel p={p} />
      </div>
    </main>
  );
}
