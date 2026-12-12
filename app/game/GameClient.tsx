"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import GameModeSwitcher, { type GameMode } from "./GameModeSwitcher";

const MeaningMapOverlay = dynamic(() => import("./MeaningMapOverlay"), {
  ssr: false,
});

const DimensionalBloom = dynamic(() => import("./DimensionalBloomGame"), {
  ssr: false,
  loading: () => <EngineLoading label="0D → 5D" />,
});

const Engine2D = dynamic(() => import("./Engine2D"), {
  ssr: false,
  loading: () => <EngineLoading label="2D Engine" />,
});

const Engine3D = dynamic(() => import("./Engine3D"), {
  ssr: false,
  loading: () => <EngineLoading label="3D Engine" />,
});

const KaivosGame = dynamic(() => import("../kaivos/KaivosGame"), {
  ssr: false,
  loading: () => <EngineLoading label="Kaivos 4D" />,
});

function EngineLoading({ label }: { label: string }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#0a0a0a",
        color: "#76b900",
        fontSize: 24,
      }}
    >
      Loading {label}...
    </div>
  );
}

export default function GameClient({ initialMode }: { initialMode: GameMode }) {
  const [mode, setMode] = useState(initialMode);

  const changeMode = (next: GameMode) => {
    setMode(next);
    const url = new URL(window.location.href);
    if (next === "3d") url.searchParams.delete("mode");
    else url.searchParams.set("mode", next);
    window.history.replaceState(null, "", url);
  };

  return (
    <main
      style={{
        position: "relative",
        width: "100vw",
        height: "100dvh",
        minHeight: "100vh",
        overflow: "hidden",
        background: "#111",
      }}
    >
      <GameModeSwitcher mode={mode} onChange={changeMode} />
      {mode !== "bloom" && <MeaningMapOverlay />}
      <div style={{ position: "absolute", inset: 0 }}>
        {mode === "bloom" ? (
          <DimensionalBloom />
        ) : mode === "kaivos" ? (
          <KaivosGame embedded />
        ) : mode === "2d" ? (
          <Engine2D />
        ) : (
          <Engine3D />
        )}
      </div>
    </main>
  );
}
