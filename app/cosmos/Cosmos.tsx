"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { CosmosView } from "./view";
import styles from "./cosmos.module.scss";

const KEY = "slingshot-cosmos-2";

/** What you carry from one lap into the next. It stays on this device. */
const storage = {
  get() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || "null");
    } catch {
      return null;
    }
  },
  set(lap: unknown) {
    try {
      localStorage.setItem(KEY, JSON.stringify(lap));
    } catch {
      // Without storage you simply start in the first lap again.
    }
  },
};

/** The sky above the city. Leaving it frees everything it used. */
export default function Cosmos({ games }: { games?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!box.current) return;
    const seed = Number(
      new URLSearchParams(window.location.search).get("seed"),
    );
    const game = CosmosView.mount(box.current, {
      seed: seed || undefined,
      storage,
    });
    return () => {
      game.destroy();
      document.getElementById("cz-css")?.remove();
    };
  }, []);
  return (
    <div className={styles.root}>
      <div ref={box} className={styles.sky} />
      {games}
    </div>
  );
}
