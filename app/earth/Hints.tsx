import { type CSSProperties, useEffect, useState } from "react";
import type { Skill } from "../engine/fingers";
import type { Kind } from "../engine/machines";
import styles from "./earth.module.scss";

/** One thing at a time, shown by a finger that isn't there. */
const TOUCH: Array<[Skill, string]> = [
  ["walk", "Drag here to walk"],
  ["look", "Drag here to look around"],
  ["pull", "Pull me up, as far as you like"],
  ["tap", "Tap whatever you want to use"],
  ["dig", "Hold still to dig, tap to build"],
];
const KEYS: Array<[Skill, string]> = [
  ["walk", "WASD to walk"],
  ["look", "Click into the picture to look with the mouse"],
  ["pull", "Tab for the map, the levels and everything else"],
  ["tap", "E for whatever is next to you"],
  ["dig", "F to dig, X to build, Space to jump"],
];
const STORE = "earth-can";

export function useSkills() {
  const [can, setCan] = useState<Skill[]>([]);
  useEffect(() => {
    try {
      setCan(JSON.parse(localStorage.getItem(STORE) ?? "[]"));
    } catch {
      // Then they are shown again.
    }
  }, []);
  const learn = (what: Skill) =>
    setCan((old) => {
      if (old.includes(what)) return old;
      const now = [...old, what];
      try {
        localStorage.setItem(STORE, JSON.stringify(now));
      } catch {
        // Private windows forget.
      }
      return now;
    });
  // Nobody has to do them all. Whatever is ignored steps aside for today.
  const [passed, setPassed] = useState<Skill[]>([]);
  const pass = (what: Skill) => setPassed((old) => [...old, what]);
  return { can: [...can, ...passed], learn, pass };
}

export function Hints({
  can,
  pass,
  touch,
  kind,
  spot,
}: {
  can: Skill[];
  pass(what: Skill): void;
  touch: boolean;
  kind: Kind;
  /** Where the button is. */
  spot: number;
}) {
  const next =
    kind === "foot"
      ? (touch ? TOUCH : KEYS).find(([s]) => !can.includes(s))
      : !can.includes("drive")
        ? ([
            "drive",
            touch
              ? "Point where you want to go"
              : "WASD to steer, drag to look",
          ] as [Skill, string])
        : undefined;
  const what = next?.[0];
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!what) return;
    setOn(false);
    const a = setTimeout(() => setOn(true), 900);
    const b = setTimeout(() => pass(what), 14_000);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
    // It starts over with the next one, and with nothing else.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [what]);
  if (!next || !on) return null;
  return (
    <div
      className={styles.hint}
      data-what={what}
      data-touch={touch || undefined}
      style={{ "--spot": spot } as CSSProperties}
    >
      {touch && <i aria-hidden="true" />}
      <p>{next[1]}</p>
    </div>
  );
}
