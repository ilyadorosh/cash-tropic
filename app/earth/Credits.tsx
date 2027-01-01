"use client";

import { useEffect, useRef, useState } from "react";
import { CREDITS } from "../world/thanks";
import styles from "./credits.module.scss";

/** The names roll while the camera flies. You can push them yourself, too. */
export function Credits({ close }: { close(): void }) {
  const box = useRef<HTMLDivElement>(null);
  const [end, setEnd] = useState(false);
  const leave = useRef(close);
  leave.current = close;

  useEffect(() => {
    const el = box.current!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let last = performance.now();
    let way = 0;
    let rest = 0;
    const roll = (now: number) => {
      frame = requestAnimationFrame(roll);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      // Somebody pushed it. It goes on from there.
      if (Math.abs(el.scrollTop - way) > 2) {
        way = el.scrollTop;
        rest = now + 900;
      }
      const room = el.scrollHeight - el.clientHeight;
      setEnd(way > room - 4);
      if (calm || now < rest || way >= room) return;
      way = Math.min(room, way + dt * 46);
      el.scrollTop = way;
    };
    frame = requestAnimationFrame(roll);
    // The game listens to keys as well, and nobody should walk now.
    const key = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === "Escape") leave.current();
    };
    window.addEventListener("keydown", key, true);
    el.focus({ preventScroll: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", key, true);
    };
  }, []);

  return (
    <div className={styles.credits} data-end={end || undefined}>
      <div
        ref={box}
        className={styles.roll}
        tabIndex={0}
        role="region"
        aria-label="Credits"
      >
        <h1>Action in Love</h1>
        {CREDITS.map((part) => (
          <section key={part.title}>
            <h2>{part.title}</h2>
            <dl>
              {part.who.map((c) => (
                <div key={c.name}>
                  <dt>{c.gave}</dt>
                  <dd>
                    {c.url ? (
                      <a href={c.url} target="_blank" rel="noreferrer">
                        {c.name}
                      </a>
                    ) : (
                      c.name
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <p className={styles.last}>Thank you.</p>
      </div>
      <button type="button" className={styles.close} onClick={close}>
        {end ? "Back to the city" : "Close"}
      </button>
    </div>
  );
}
