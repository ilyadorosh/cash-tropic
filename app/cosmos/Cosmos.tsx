"use client";

import { useEffect, useRef } from "react";
import { CosmosView } from "./view";
import styles from "./cosmos.module.scss";

/** The sky above the city. Leaving it frees everything it used. */
export default function Cosmos() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!box.current) return;
    const game = CosmosView.mount(box.current);
    return () => game.destroy();
  }, []);
  return <div ref={box} className={styles.root} />;
}
