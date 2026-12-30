"use client";

export type GameMode =
  | "loop"
  | "2d"
  | "3d"
  | "kaivos"
  | "logistics"
  | "simcity"
  | "field"
  | "vice"
  | "bloom";

interface GameModeSwitcherProps {
  mode: GameMode;
  onChange(mode: GameMode): void;
}

const modes: Array<{ id: GameMode; label: string }> = [
  { id: "loop", label: "PLAY LOOP" },
  { id: "3d", label: "3D CITY" },
  { id: "vice", label: "VICE MITTE" },
  { id: "bloom", label: "0D→5D" },
  { id: "field", label: "DIG LAB" },
  { id: "simcity", label: "SIM CITY" },
  { id: "logistics", label: "OVERCLOCK" },
  { id: "2d", label: "2D" },
  { id: "kaivos", label: "KAIVOS 4D" },
];

export default function GameModeSwitcher({
  mode,
  onChange,
}: GameModeSwitcherProps) {
  return (
    <nav
      aria-label="Game mode"
      style={{
        position: "absolute",
        top: 14,
        left: 14,
        zIndex: 100,
        display: "flex",
        gap: 5,
        maxWidth: "calc(100vw - 28px)",
        overflowX: "auto",
        padding: 5,
        border: "1px solid rgba(118,185,0,.4)",
        borderRadius: 9,
        background: "rgba(5,9,16,.88)",
        boxShadow: "0 6px 24px rgba(0,0,0,.35)",
      }}
    >
      {modes.map((item) => {
        const active = mode === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(item.id)}
            style={{
              flex: "0 0 auto",
              border: 0,
              borderRadius: 6,
              padding: "8px 11px",
              background: active ? "#76b900" : "transparent",
              color: active ? "#fff" : "#b9d889",
              font: "700 11px ui-monospace, SFMono-Regular, Menlo, monospace",
              letterSpacing: ".04em",
              cursor: "pointer",
            }}
          >
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}
