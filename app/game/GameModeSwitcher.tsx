"use client";

import { useEffect, useRef, useState } from "react";
import { Looks } from "@/app/looks/Looks";
import styles from "./switcher.module.scss";

export type GameMode =
  | "loop"
  | "2d"
  | "3d"
  | "cave"
  | "cosmos"
  | "ukraine"
  | "sort"
  | "earth"
  | "kaivos"
  | "logistics"
  | "simcity"
  | "field"
  | "vice"
  | "bloom";

interface GameModeSwitcherProps {
  mode: GameMode;
  onChange(mode: GameMode): void;
  /** Inside of a game's own menu, instead of on top of everything. */
  inline?: boolean;
}

const modes: Array<{ id: GameMode; label: string; what: string }> = [
  { id: "3d", label: "3D City", what: "Drive, and talk to the city" },
  {
    id: "earth",
    label: "Earthworks",
    what: "An old town, a museum, a campus, friends",
  },
  { id: "cave", label: "Undercity", what: "Dig down through falling sand" },
  {
    id: "ukraine",
    label: "Under Ukraine",
    what: "Five towns, from below",
  },
  {
    id: "cosmos",
    label: "Slingshot Cosmos",
    what: "Be a planet, throw black holes",
  },
  { id: "sort", label: "Sand Sort", what: "Race six ways to make order" },
  { id: "vice", label: "Vice Mitte", what: "Neon night in Nürnberg" },
  { id: "simcity", label: "Sim City", what: "Build it, then drive it" },
  { id: "field", label: "Dig Lab", what: "Dig into an energy field" },
  { id: "logistics", label: "Overclock", what: "Keep the heat balanced" },
  { id: "bloom", label: "0D → 5D", what: "Grow from a single point" },
  { id: "loop", label: "Play Loop", what: "Four tiny games in a row" },
  { id: "kaivos", label: "Kaivos", what: "Slide between stacked worlds" },
  { id: "2d", label: "2D", what: "The city from above" },
];

/** One small button. The other games wait behind it. */
export default function GameModeSwitcher({
  mode,
  onChange,
  inline,
}: GameModeSwitcherProps) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    // Before the game hears it: Escape also opens its map.
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      box.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", out);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <nav
      aria-label="Games"
      className={`ui ${styles.bar} ${inline ? styles.inline : ""}`}
    >
      <div ref={box}>
        <button
          type="button"
          className="ui-btn"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {modes.find((m) => m.id === mode)?.label ?? "Games"}
          <span aria-hidden="true">▾</span>
        </button>
        {open && (
          <ul>
            {modes.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  aria-current={mode === item.id}
                  onClick={() => {
                    setOpen(false);
                    onChange(item.id);
                  }}
                >
                  <b>{item.label}</b>
                  <span>{item.what}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Looks />
    </nav>
  );
}
