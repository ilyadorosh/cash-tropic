"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import MobileControls from "../game/MobileControls";
import {
  createKaivosEngine,
  type KaivosEngine,
  type KaivosStats,
} from "../game/KaivosEngine";
import {
  getStoredUsername,
  loadCompleted,
  loadLastLevel,
  pushCompletion,
  saveCompleted,
  saveLastLevel,
  sanitizeUsername,
  setStoredUsername,
  syncCompleted,
  type SyncState,
} from "../game/CourseSync";
import {
  LEVELS,
  levelById,
  recommendedLevel,
  type LevelDef,
} from "../game/Progression4D";
import {
  DEFAULT_STYLE_ID,
  getStyle,
  isStyleId,
  STYLE_STORAGE_KEY,
} from "../game/Styles";
import { randomSeedString } from "../game/WorldSeed";
import KaivosHud from "./KaivosHud";
import KaivosMenu from "./KaivosMenu";

const SEED_KEY = "kaivos-seed";

const initialStats = (): KaivosStats => ({
  levelId: LEVELS[0].id,
  levelName: LEVELS[0].name,
  objective: LEVELS[0].objective,
  mechanics: LEVELS[0].mechanics,
  money: 0,
  rings: 0,
  w: 0,
  speed: 0,
  grounded: false,
  buildMode: false,
  tier: 0,
  blocks: 0,
  blueprintBlocks: 0,
  guide: null,
  paused: false,
});

interface Toast {
  id: number;
  text: string;
}

export default function KaivosGame({
  embedded = false,
}: {
  embedded?: boolean;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const wCanvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<KaivosEngine | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const styleRef = useRef(DEFAULT_STYLE_ID);
  const levelRef = useRef(LEVELS[0].id);
  const completedRef = useRef<string[]>([]);
  const usernameRef = useRef("");

  const [seed, setSeed] = useState("");
  const [styleId, setStyleId] = useState(DEFAULT_STYLE_ID);
  const [activeLevel, setActiveLevel] = useState(LEVELS[0].id);
  const [stats, setStats] = useState<KaivosStats>(initialStats);
  const [completed, setCompleted] = useState<string[]>([]);
  const [username, setUsername] = useState("");
  const [syncState, setSyncState] = useState<SyncState>("off");
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [isTouch, setIsTouch] = useState(false);

  const showToast = useCallback((text: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), text });
    toastTimerRef.current = setTimeout(() => setToast(null), 10000);
  }, []);

  const updateUrl = useCallback(
    (patch: Partial<{ seed: string; style: string; level: string }>) => {
      const url = new URL(window.location.href);
      for (const [key, value] of Object.entries(patch)) {
        if (value) url.searchParams.set(key, value);
      }
      window.history.replaceState(null, "", url);
    },
    [],
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const savedCompleted = loadCompleted();
    const savedName = getStoredUsername();
    const storedSeed = window.localStorage.getItem(SEED_KEY);
    const nextSeed = (
      params.get("seed") ||
      storedSeed ||
      randomSeedString()
    ).slice(0, 100);
    const requestedStyle = params.get("style");
    const storedStyle = window.localStorage.getItem(STYLE_STORAGE_KEY);
    const nextStyle = isStyleId(requestedStyle)
      ? requestedStyle
      : isStyleId(storedStyle)
        ? storedStyle
        : DEFAULT_STYLE_ID;
    const requestedLevel =
      levelById(params.get("level")) ??
      levelById(loadLastLevel()) ??
      recommendedLevel(savedCompleted);

    styleRef.current = nextStyle;
    levelRef.current = requestedLevel.id;
    completedRef.current = savedCompleted;
    usernameRef.current = savedName;
    window.localStorage.setItem(SEED_KEY, nextSeed);
    window.localStorage.setItem(STYLE_STORAGE_KEY, nextStyle);
    setSeed(nextSeed);
    setStyleId(nextStyle);
    setActiveLevel(requestedLevel.id);
    setCompleted(savedCompleted);
    setUsername(savedName);
    setIsTouch(
      "ontouchstart" in window ||
        navigator.maxTouchPoints > 0 ||
        window.innerWidth < 900,
    );

    let live = true;
    if (savedName) {
      setSyncState("syncing");
      syncCompleted(savedName, savedCompleted).then((result) => {
        if (!live) return;
        if (!result) {
          setSyncState("offline");
          return;
        }
        completedRef.current = result.merged;
        saveCompleted(result.merged);
        setCompleted(result.merged);
        setSyncState(result.pushedAll ? "synced" : "offline");
      });
    }
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!seed || !mountRef.current) return;
    const engine = createKaivosEngine({
      container: mountRef.current,
      seed,
      styleId: styleRef.current,
      levelId: levelRef.current,
      debug: new URLSearchParams(window.location.search).get("debug") === "1",
      onStats: setStats,
      onToast: showToast,
      onLevelStart(level) {
        levelRef.current = level.id;
        setActiveLevel(level.id);
        saveLastLevel(level.id);
        updateUrl({ level: level.id });
      },
      onLevelComplete(level) {
        const nextCompleted = Array.from(
          new Set([...completedRef.current, level.id]),
        );
        completedRef.current = nextCompleted;
        saveCompleted(nextCompleted);
        setCompleted(nextCompleted);
        const pilot = usernameRef.current;
        if (pilot) {
          setSyncState("syncing");
          pushCompletion(pilot, level.id).then((ok) =>
            setSyncState(ok ? "synced" : "offline"),
          );
        }
      },
    });
    engineRef.current = engine;
    engine.setWCanvas(wCanvasRef.current);
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [seed, showToast, updateUrl]);

  useEffect(() => {
    engineRef.current?.setPaused(menuOpen);
  }, [menuOpen]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setMenuOpen((open) => !open);
      } else if (event.key === "Tab") {
        event.preventDefault();
        setMenuOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(
    () => () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    },
    [],
  );

  const chooseLevel = (id: string) => {
    if (engineRef.current?.startLevel(id, { reset: true })) {
      setMenuOpen(false);
    }
  };

  const chooseStyle = (id: string) => {
    styleRef.current = id;
    setStyleId(id);
    window.localStorage.setItem(STYLE_STORAGE_KEY, id);
    engineRef.current?.setStyle(id);
    updateUrl({ style: id });
  };

  const savePilot = (rawName: string) => {
    const name = setStoredUsername(sanitizeUsername(rawName));
    usernameRef.current = name;
    setUsername(name);
    if (!name) {
      setSyncState("off");
      return;
    }
    setSyncState("syncing");
    syncCompleted(name, completedRef.current).then((result) => {
      if (!result) {
        setSyncState("offline");
        return;
      }
      completedRef.current = result.merged;
      saveCompleted(result.merged);
      setCompleted(result.merged);
      setSyncState(result.pushedAll ? "synced" : "offline");
    });
  };

  const share = () => {
    const url = new URL("/game", window.location.origin);
    url.searchParams.set("mode", "kaivos");
    url.searchParams.set("seed", seed);
    url.searchParams.set("style", styleRef.current);
    url.searchParams.set("level", activeLevel);
    if (!navigator.clipboard) {
      showToast(`Share this seed: ${url.toString()}`);
      return;
    }
    navigator.clipboard.writeText(url.toString()).then(
      () => showToast("World link copied."),
      () => showToast(`Copy failed. Seed: ${seed}`),
    );
  };

  const newWorld = () => {
    const nextSeed = randomSeedString();
    window.localStorage.setItem(SEED_KEY, nextSeed);
    window.location.assign(
      `/game?mode=kaivos&seed=${encodeURIComponent(nextSeed)}&style=${styleId}&level=${activeLevel}`,
    );
  };

  const selectTier = (tier: number) => {
    const key = String(tier + 1);
    engineRef.current?.setKey(key, true);
    engineRef.current?.setKey(key, false);
  };

  const style = getStyle(styleId);
  const guide = stats.guide;

  return (
    <main
      style={{
        position: embedded ? "absolute" : "fixed",
        inset: 0,
        overflow: "hidden",
        background: "#040818",
        color: "#dbe8f8",
      }}
    >
      <div ref={mountRef} style={{ position: "absolute", inset: 0 }} />

      <KaivosHud
        embedded={embedded}
        seed={seed}
        stats={stats}
        style={style}
        isTouch={isTouch}
        guide={guide}
        toast={toast}
        wCanvasRef={wCanvasRef}
        onOpenMenu={() => setMenuOpen(true)}
        onRecall={() => engineRef.current?.recall()}
        onSelectTier={selectTier}
        onCopyBlueprint={() => engineRef.current?.copyBlueprint()}
        onPasteBlueprint={() => engineRef.current?.pasteBlueprint()}
      />

      <MobileControls
        showMissionButton={stats.mechanics.build}
        show4DButtons={stats.mechanics.wSteering}
        onMove={({ x, y }) => {
          const engine = engineRef.current;
          engine?.setKey("w", y < -0.25);
          engine?.setKey("s", y > 0.25);
          engine?.setKey("a", x < -0.25);
          engine?.setKey("d", x > 0.25);
        }}
        onAction={(action) => {
          if (action === "brake") engineRef.current?.setKey(" ", true);
          if (action === "mission") engineRef.current?.toggleBuild();
          if (action === "interact") engineRef.current?.place();
          if (action === "attack") engineRef.current?.removeNearest();
        }}
        onActionEnd={(action) => {
          if (action === "brake") engineRef.current?.setKey(" ", false);
        }}
        onAction4D={(action) => {
          if (action === "steerWIn") engineRef.current?.setKey("q", true);
          if (action === "steerWOut") engineRef.current?.setKey("e", true);
        }}
        onAction4DEnd={(action) => {
          if (action === "steerWIn") engineRef.current?.setKey("q", false);
          if (action === "steerWOut") engineRef.current?.setKey("e", false);
        }}
      />

      <KaivosMenu
        open={menuOpen}
        activeLevel={activeLevel}
        completed={completed}
        style={style}
        seed={seed}
        username={username}
        syncState={syncState}
        onClose={() => setMenuOpen(false)}
        onLevel={chooseLevel}
        onStyle={chooseStyle}
        onPilot={savePilot}
        onShare={share}
        onNewWorld={newWorld}
      />
    </main>
  );
}
