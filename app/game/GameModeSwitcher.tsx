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
  /** Only a small icon, for a world that has its own controls. */
  quiet?: boolean;
}

export const MODES: Array<{
  id: GameMode;
  icon: string;
  label: string;
  what: string;
}> = [
  {
    id: "3d",
    icon: "🏙️",
    label: "3D City",
    what: "Drive, and talk to the city",
  },
  {
    id: "earth",
    icon: "🏰",
    label: "Earthworks",
    what: "An old town, a museum, a campus, friends",
  },
  {
    id: "cave",
    icon: "🕳️",
    label: "Undercity",
    what: "Dig down through falling sand",
  },
  {
    id: "ukraine",
    icon: "🌻",
    label: "Under Ukraine",
    what: "Five towns, from below",
  },
  {
    id: "cosmos",
    icon: "🪐",
    label: "Slingshot Cosmos",
    what: "Bend space, become a star",
  },
  {
    id: "sort",
    icon: "⏳",
    label: "Sand Sort",
    what: "Race six ways to make order",
  },
  {
    id: "vice",
    icon: "🌴",
    label: "Vice Mitte",
    what: "Neon night in Nürnberg",
  },
  {
    id: "simcity",
    icon: "🏘️",
    label: "Sim City",
    what: "Build it, then drive it",
  },
  {
    id: "field",
    icon: "🧲",
    label: "Dig Lab",
    what: "Dig into an energy field",
  },
  {
    id: "logistics",
    icon: "🔥",
    label: "Overclock",
    what: "Keep the heat balanced",
  },
  {
    id: "bloom",
    icon: "🎈",
    label: "0D → 5D",
    what: "Grow from a single point",
  },
  {
    id: "loop",
    icon: "🎠",
    label: "Play Loop",
    what: "Four tiny games in a row",
  },
  {
    id: "kaivos",
    icon: "🧊",
    label: "Kaivos",
    what: "Slide between stacked worlds",
  },
  { id: "2d", icon: "🗺️", label: "2D", what: "The city from above" },
];

/** One small button. The other games wait behind it. */
export default function GameModeSwitcher({
  mode,
  onChange,
  quiet,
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
      className={`ui ${styles.bar} ${quiet ? styles.quiet : ""}`}
    >
      <div ref={box}>
        <button
          type="button"
          className={quiet ? styles.orbit : "ui-btn"}
          aria-label={quiet ? "Other worlds" : undefined}
          title={quiet ? "Other worlds" : undefined}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {quiet ? (
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <ellipse
                cx="12"
                cy="12"
                rx="10"
                ry="4"
                transform="rotate(-28 12 12)"
              />
            </svg>
          ) : (
            <>
              {MODES.find((m) => m.id === mode)?.label ?? "Games"}
              <span aria-hidden="true">▾</span>
            </>
          )}
        </button>
        {open && (
          <ul>
            {MODES.map((item) => (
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
      {quiet ? null : <Looks />}
    </nav>
  );
}
