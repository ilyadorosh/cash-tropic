"use client";

export type GameMode = "2d" | "3d" | "kaivos" | "bloom";

interface GameModeSwitcherProps {
  mode: GameMode;
  onChange(mode: GameMode): void;
}

const modes: Array<{ id: GameMode; label: string }> = [
  { id: "bloom", label: "0D→5D" },
  { id: "3d", label: "3D City" },
  { id: "2d", label: "2D" },
  { id: "kaivos", label: "Kaivos 4D" },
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
        gap: 2,
        maxWidth: "calc(100vw - 28px)",
        overflowX: "auto",
        padding: 3,
        border: "0.5px solid rgba(255,255,255,0.18)",
        borderRadius: 999,
        background: "rgba(28,28,30,0.72)",
        backdropFilter: "blur(20px) saturate(180%)",
        WebkitBackdropFilter: "blur(20px) saturate(180%)",
        boxShadow: "0 8px 24px rgba(0,0,0,0.35)",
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
              border: 0,
              borderRadius: 999,
              padding: "7px 14px",
              whiteSpace: "nowrap",
              background: active ? "rgba(255,255,255,0.92)" : "transparent",
              color: active ? "#1c1c1e" : "rgba(245,245,247,0.7)",
              font: `500 13px -apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", sans-serif`,
              letterSpacing: "-0.01em",
              cursor: "pointer",
              transition: "background 0.2s, color 0.2s",
            }}
          >
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}
