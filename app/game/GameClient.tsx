"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { TRAVEL } from "../cave/found";
import GameModeSwitcher, { type GameMode, MODES } from "./GameModeSwitcher";

const PlayLoop = dynamic(() => import("./PlayLoop"), {
  ssr: false,
  loading: () => <EngineLoading label="Play Loop" />,
});

const DimensionalBloom = dynamic(() => import("./DimensionalBloomGame"), {
  ssr: false,
  loading: () => <EngineLoading label="0D → 5D" />,
});

const MeaningMapOverlay = dynamic(() => import("./MeaningMapOverlay"), {
  ssr: false,
});

const Engine2D = dynamic(() => import("./Engine2D"), {
  ssr: false,
  loading: () => <EngineLoading label="2D Engine" />,
});

const Engine3D = dynamic(() => import("./Engine3D"), {
  ssr: false,
  loading: () => <EngineLoading label="3D Engine" />,
});

const ViceCityEngine = dynamic(() => import("./vice/ViceCityEngine"), {
  ssr: false,
  loading: () => <EngineLoading label="Vice Mitte" />,
});

const KaivosGame = dynamic(() => import("../kaivos/KaivosGame"), {
  ssr: false,
  loading: () => <EngineLoading label="Kaivos" />,
});

const Cave = dynamic(() => import("../cave/Cave"), {
  ssr: false,
  loading: () => <EngineLoading label="Undercity" />,
});
const Ukraine = dynamic(() => import("../cave/Ukraine"), {
  ssr: false,
  loading: () => <EngineLoading label="Under Ukraine" />,
});
const Cosmos = dynamic(() => import("../cosmos/Cosmos"), {
  ssr: false,
  loading: () => <EngineLoading label="Slingshot Cosmos" />,
});

const Earthworks = dynamic(() => import("../earth/Earthworks"), {
  ssr: false,
  loading: () => <EngineLoading label="Earthworks" />,
});

const Sort = dynamic(() => import("../sort/Sort"), {
  ssr: false,
  loading: () => <EngineLoading label="Sand Sort" />,
});

const LogisticsGame = dynamic(() => import("./LogisticsGame"), {
  ssr: false,
  loading: () => <EngineLoading label="Overclocked City" />,
});

const SimCityGame = dynamic(() => import("./SimCityGame"), {
  ssr: false,
  loading: () => <EngineLoading label="SimCity Logistics" />,
});

const FieldLabGame = dynamic(() => import("./FieldLabGame"), {
  ssr: false,
  loading: () => <EngineLoading label="Dig Lab" />,
});

const CoreSamplePanel = dynamic(() => import("./CoreSamplePanel"), {
  ssr: false,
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

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const changeMode = (next: GameMode) => {
    setMode(next);
    const url = new URL(window.location.href);
    if (next === "loop") url.searchParams.delete("mode");
    else url.searchParams.set("mode", next);
    window.history.replaceState(null, "", url);
  };

  // The well in the city is a door, and the engine can't open it by itself.
  useEffect(() => {
    const go = (e: Event) => changeMode((e as CustomEvent<GameMode>).detail);
    window.addEventListener(TRAVEL, go);
    return () => window.removeEventListener(TRAVEL, go);
  }, []);

  // These have their own controls, and nothing lies on top of them.
  const own = mode === "earth" || mode === "cosmos";
  const games = (
    <GameModeSwitcher
      mode={mode}
      onChange={changeMode}
      quiet={mode === "cosmos"}
    />
  );
  const worlds = MODES.filter((m) => m.id !== "earth").map((m) => ({
    icon: m.icon,
    name: m.label,
    what: m.what,
    go: () => changeMode(m.id),
  }));
  const renderMode = () => {
    switch (mode) {
      case "loop":
        return <PlayLoop />;
      case "cave":
        return <Cave onLeave={() => changeMode("3d")} />;
      case "ukraine":
        return <Ukraine onLeave={() => changeMode("3d")} />;
      case "cosmos":
        return <Cosmos games={games} />;
      case "earth":
        return <Earthworks worlds={worlds} />;
      case "sort":
        return <Sort />;
      case "kaivos":
        return <KaivosGame embedded />;
      case "logistics":
        return <LogisticsGame />;
      case "simcity":
        return <SimCityGame />;
      case "field":
        return <FieldLabGame />;
      case "vice":
        return <ViceCityEngine />;
      case "bloom":
        return <DimensionalBloom />;
      case "2d":
        return <Engine2D />;
      default:
        return <Engine3D />;
    }
  };

  return (
    <main
      style={{
        // Fixed, so there is nothing to scroll away by accident.
        position: "fixed",
        inset: 0,
        // As high as what you can see, also while the browser shows its bars.
        height: "100dvh",
        overflow: "hidden",
        background: "#111",
      }}
    >
      {own ? null : games}
      <div style={{ position: "absolute", inset: 0 }}>{renderMode()}</div>
      {mode === "3d" ? <CoreSamplePanel /> : null}
      {mode === "3d" ? <MeaningMapOverlay /> : null}
    </main>
  );
}
