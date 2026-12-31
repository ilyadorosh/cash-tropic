"use client";

import { useEffect, useRef } from "react";
import { CosmosView } from "./view";
import styles from "./first.module.scss";

/** The first version of the sky, with black holes on loan and inventions. */
export default function First() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!box.current) return;
    const game = CosmosView.mount(box.current);
    return () => {
      game.destroy();
      document.getElementById("cz-css")?.remove();
    };
  }, []);
  return <div ref={box} className={styles.root} />;
}
