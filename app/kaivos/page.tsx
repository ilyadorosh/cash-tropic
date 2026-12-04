"use client";

import Link from "next/link";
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
import { MATERIAL_TIERS, randomSeedString } from "../game/WorldSeed";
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
  guide: null,
  paused: false,
});

interface Toast {
  id: number;
  text: string;
}

export default function KaivosPage() {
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
    const url = new URL("/kaivos", window.location.origin);
    url.searchParams.set("seed", seed);
    url.searchParams.set("style", styleRef.current);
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
      `/kaivos?seed=${encodeURIComponent(nextSeed)}&style=${styleId}`,
    );
  };

  const style = getStyle(styleId);
  const guide = stats.guide;

  return (
    <main
      style={{
        position: "fixed",
        inset: 0,
        overflow: "hidden",
        background: "#040818",
        color: "#dbe8f8",
      }}
    >
      <div ref={mountRef} style={{ position: "absolute", inset: 0 }} />

      <div
        style={{
          position: "absolute",
          top: 15,
          left: 16,
          zIndex: 20,
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          pointerEvents: "none",
        }}
      >
        <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: 3 }}>
          KAIVOS
        </div>
        <div
          style={{
            color: "#6385ad",
            fontSize: 10,
            marginTop: 2,
            maxWidth: 220,
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          seed: {seed || "loading…"}
        </div>
        <Link
          href="/"
          style={{
            pointerEvents: "auto",
            color: "#6583a7",
            textDecoration: "none",
            fontSize: 10,
          }}
        >
          ← home
        </Link>
      </div>

      <div
        style={{
          position: "absolute",
          top: 14,
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 20,
          textAlign: "center",
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          pointerEvents: "none",
          maxWidth: "min(46vw, 560px)",
        }}
      >
        <div style={{ color: style.accent, fontWeight: 800, fontSize: 13 }}>
          {stats.levelName}
        </div>
        <div style={{ color: "#88ffcc", fontSize: 11, marginTop: 3 }}>
          {stats.objective}
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          top: 14,
          right: 15,
          display: "flex",
          alignItems: "center",
          gap: 9,
          zIndex: 30,
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        }}
      >
        <div style={{ color: "#ffff83", fontSize: 13 }}>
          ${stats.money} · ◎ {stats.rings}
        </div>
        <button
          type="button"
          aria-label="Open levels and styles"
          onClick={() => setMenuOpen(true)}
          style={{
            width: 38,
            height: 34,
            borderRadius: 8,
            border: `1px solid ${style.accent}99`,
            background: "rgba(5,12,30,.8)",
            color: style.accent,
            fontSize: 19,
            cursor: "pointer",
          }}
        >
          ☰
        </button>
      </div>

      {guide && (
        <div
          style={{
            position: "absolute",
            top: 67,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 20,
            display: "flex",
            alignItems: "center",
            gap: 10,
            maxWidth: "min(92vw, 520px)",
            padding: "7px 12px",
            background: "rgba(4,10,30,.82)",
            border: `1px solid ${style.accent}66`,
            borderRadius: 999,
            color: "#dce9f7",
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            fontSize: 11,
            pointerEvents: "none",
          }}
        >
          <span
            style={{
              display: "inline-block",
              color: style.accent,
              fontSize: 20,
              lineHeight: 1,
              transform:
                guide.arrowDeg === null
                  ? "none"
                  : `rotate(${guide.arrowDeg}deg)`,
            }}
          >
            {guide.arrowDeg === null ? "↻" : "↑"}
          </span>
          <span>
            {guide.label}
            {guide.distance > 0 ? ` · ${Math.round(guide.distance)}m` : ""}
            {guide.wKey
              ? ` · W${guide.wDelta > 0 ? "+" : ""}${guide.wDelta.toFixed(0)} · hold ${guide.wKey}`
              : " · in your slice"}
          </span>
        </div>
      )}

      {toast && (
        <div
          key={toast.id}
          role="status"
          style={{
            position: "absolute",
            top: guide ? 116 : 72,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 25,
            width: "min(88vw, 520px)",
            boxSizing: "border-box",
            padding: "11px 16px",
            border: `1px solid ${style.accent}`,
            borderRadius: 9,
            background: "rgba(4,10,30,.94)",
            boxShadow: "0 8px 35px rgba(0,0,0,.35)",
            color: "#d9e5f2",
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            fontSize: 12,
            lineHeight: 1.55,
            textAlign: "center",
            pointerEvents: "none",
          }}
        >
          {toast.text}
        </div>
      )}

      <div
        style={{
          position: "absolute",
          left: 16,
          bottom: isTouch ? 202 : 16,
          zIndex: 20,
          padding: 7,
          border: "1px solid #344967",
          borderRadius: 10,
          background: "rgba(4,10,30,.8)",
          textAlign: "center",
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        }}
      >
        <canvas
          ref={wCanvasRef}
          width={110}
          height={110}
          aria-label={`W coordinate ${stats.w.toFixed(1)}`}
        />
        <div style={{ color: "#88aacc", fontSize: 10 }}>
          {stats.mechanics.wrap ? "W ring" : "W line"}
        </div>
      </div>

      {!isTouch && (
        <div
          style={{
            position: "absolute",
            right: 16,
            bottom: 16,
            zIndex: 20,
            padding: "8px 11px",
            borderRadius: 7,
            background: "rgba(4,10,30,.72)",
            color: "#71869f",
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            fontSize: 10,
            lineHeight: 1.7,
            textAlign: "right",
            pointerEvents: "none",
          }}
        >
          <div>WASD drive · SPACE jump · R recall</div>
          <div>←→↑↓ look · drag orbit · wheel zoom</div>
          <div
            style={{ color: stats.mechanics.wSteering ? "#ff98f5" : "#46546a" }}
          >
            Q/E 4D slide{stats.mechanics.wSteering ? "" : " — offline"}
          </div>
          {stats.mechanics.build && (
            <div style={{ color: "#78efaa" }}>
              B build · click place · X remove · 1–5 material
            </div>
          )}
        </div>
      )}

      {stats.mechanics.build && stats.buildMode && (
        <div
          style={{
            position: "absolute",
            left: "50%",
            bottom: isTouch ? 208 : 16,
            transform: "translateX(-50%)",
            zIndex: 25,
            display: "flex",
            gap: 6,
          }}
        >
          {MATERIAL_TIERS.slice(0, stats.mechanics.materialTier + 1).map(
            (tier) => (
              <button
                key={tier.tier}
                type="button"
                title={tier.name}
                onClick={() => {
                  const key = String(tier.tier + 1);
                  engineRef.current?.setKey(key, true);
                  engineRef.current?.setKey(key, false);
                }}
                style={{
                  minWidth: 48,
                  padding: "7px 8px",
                  borderRadius: 6,
                  border:
                    stats.tier === tier.tier
                      ? `1px solid ${style.accent}`
                      : "1px solid #3a4962",
                  background:
                    stats.tier === tier.tier
                      ? "rgba(65,76,110,.92)"
                      : "rgba(7,14,32,.84)",
                  color: "#edf4ff",
                  font: "10px ui-monospace, monospace",
                  cursor: "pointer",
                }}
              >
                {tier.tier + 1} {tier.name}
              </button>
            ),
          )}
        </div>
      )}

      {isTouch && (
        <button
          type="button"
          aria-label="Recall to plaza"
          onClick={() => engineRef.current?.recall()}
          style={{
            position: "absolute",
            right: 20,
            top: 58,
            zIndex: 30,
            width: 42,
            height: 34,
            borderRadius: 8,
            border: "1px solid #55759c",
            background: "rgba(5,12,30,.8)",
            color: "#b6d5f4",
            cursor: "pointer",
          }}
        >
          ⟲
        </button>
      )}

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
