"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import type { DriveInput, ViceMap } from "./model";
import { ViceRadio, type ViceRadioSnapshot } from "./radio";
import { ViceWorld, type ViceHud } from "./world";

const INITIAL_HUD: ViceHud = {
  speed: 0,
  cash: 0,
  missionIndex: 1,
  missionCount: 4,
  missionTitle: "Neon tape delivery",
  missionTarget: "Frauenkirche",
  missionDescription: "Deliver the demo tapes beside the Frauenkirche.",
  distance: 0,
  completed: false,
  notice: "",
};

const INITIAL_RADIO: ViceRadioSnapshot = {
  station: "NEON 86",
  frequency: "88.6",
  playing: false,
};

function readInput(keys: Record<string, boolean>): DriveInput {
  return {
    throttle: keys.KeyW || keys.ArrowUp ? 1 : 0,
    brake: keys.KeyS || keys.ArrowDown ? 1 : 0,
    steering:
      (keys.KeyD || keys.ArrowRight ? 1 : 0) -
      (keys.KeyA || keys.ArrowLeft ? 1 : 0),
    handbrake: Boolean(keys.Space),
  };
}

function formatDistance(distance: number): string {
  return distance >= 1000
    ? `${(distance / 1000).toFixed(1)} km`
    : `${distance} m`;
}

export default function ViceCityEngine() {
  const mountRef = useRef<HTMLDivElement>(null);
  const minimapRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<ViceWorld | null>(null);
  const radioRef = useRef<ViceRadio | null>(null);
  const keysRef = useRef<Record<string, boolean>>({});
  const startedRef = useRef(false);
  const [started, setStarted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [hud, setHud] = useState<ViceHud>(INITIAL_HUD);
  const [radio, setRadio] = useState<ViceRadioSnapshot>(INITIAL_RADIO);

  const showRadioError = useCallback(() => {
    setRadio({
      station: "AUDIO UNAVAILABLE",
      frequency: "--.-",
      playing: false,
    });
  }, []);

  const start = useCallback(() => {
    if (!worldRef.current || startedRef.current) return;
    startedRef.current = true;
    setStarted(true);
    worldRef.current.setDriving(true);
    void radioRef.current?.start().catch(showRadioError);
  }, [showRadioError]);

  const cycleRadio = useCallback(() => {
    void radioRef.current?.cycle().catch(showRadioError);
  }, [showRadioError]);

  useEffect(() => {
    let cancelled = false;
    let world: ViceWorld | null = null;
    let viceRadio: ViceRadio | null = null;

    async function setup() {
      try {
        const response = await fetch("/maps/nuernberg-mitte.json");
        if (!response.ok) {
          throw new Error(`Mitte map request failed (${response.status})`);
        }
        const map = (await response.json()) as ViceMap;
        if (!map.streets?.length || !map.buildings?.length) {
          throw new Error("The Mitte map is empty or invalid.");
        }
        if (cancelled || !mountRef.current || !minimapRef.current) {
          return;
        }

        viceRadio = new ViceRadio((snapshot) => {
          if (!cancelled) setRadio(snapshot);
        });
        radioRef.current = viceRadio;
        world = new ViceWorld({
          container: mountRef.current,
          minimap: minimapRef.current,
          map,
          getInput: () => readInput(keysRef.current),
          onHud: (snapshot) => {
            if (!cancelled) setHud(snapshot);
          },
        });
        worldRef.current = world;
        setLoading(false);
      } catch (cause) {
        if (cancelled) return;
        setError(
          cause instanceof Error
            ? cause.message
            : "The 3D engine could not be started.",
        );
        setLoading(false);
      }
    }

    void setup();
    return () => {
      cancelled = true;
      keysRef.current = {};
      world?.dispose();
      void viceRadio?.dispose();
      worldRef.current = null;
      radioRef.current = null;
    };
  }, []);

  useEffect(() => {
    const gameKeys = new Set([
      "KeyW",
      "KeyA",
      "KeyS",
      "KeyD",
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "Space",
    ]);
    const keyDown = (event: KeyboardEvent) => {
      if (gameKeys.has(event.code)) event.preventDefault();
      keysRef.current[event.code] = true;
      if (event.repeat) return;
      if (event.code === "Enter" && !startedRef.current) start();
      if (event.code === "KeyM") cycleRadio();
      if (event.code === "KeyR") worldRef.current?.reset();
    };
    const keyUp = (event: KeyboardEvent) => {
      keysRef.current[event.code] = false;
    };
    const blur = () => {
      keysRef.current = {};
    };
    window.addEventListener("keydown", keyDown, { passive: false });
    window.addEventListener("keyup", keyUp);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("blur", blur);
    };
  }, [cycleRadio, start]);

  const setVirtualKey = useCallback((code: string, pressed: boolean) => {
    keysRef.current[code] = pressed;
  }, []);

  const controlProps = (code: string) => ({
    onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      setVirtualKey(code, true);
    },
    onPointerUp: () => setVirtualKey(code, false),
    onPointerCancel: () => setVirtualKey(code, false),
    onLostPointerCapture: () => setVirtualKey(code, false),
    onContextMenu: (event: React.MouseEvent<HTMLButtonElement>) =>
      event.preventDefault(),
  });

  const panel: React.CSSProperties = {
    border: "1px solid rgba(77,239,255,.38)",
    borderRadius: 10,
    background: "rgba(7,3,20,.82)",
    boxShadow: "0 0 24px rgba(255,63,164,.14)",
    color: "#fff",
    backdropFilter: "blur(8px)",
  };

  const mobileButton: React.CSSProperties = {
    width: 62,
    height: 62,
    border: "1px solid rgba(77,239,255,.65)",
    borderRadius: "50%",
    background: "rgba(20,8,45,.72)",
    color: "#8bf3ff",
    font: "800 11px ui-monospace, monospace",
    touchAction: "none",
    userSelect: "none",
    pointerEvents: "auto",
  };

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        background: "#070314",
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
      }}
    >
      <style>{`
        .vice-minimap { width: 180px; height: 180px; }
        .vice-mobile-controls { display: none; }
        @media (max-width: 700px) {
          .vice-minimap { width: 126px !important; height: 126px !important; }
          .vice-mobile-controls { display: flex; }
          .vice-desktop-hint { display: none; }
          .vice-mission-panel { max-width: calc(100vw - 28px); }
          .vice-speed-panel { top: 72px !important; }
        }
      `}</style>
      <div ref={mountRef} style={{ position: "absolute", inset: 0 }} />

      <section
        className="vice-speed-panel"
        aria-label="Vehicle status"
        style={{
          ...panel,
          position: "absolute",
          top: 14,
          right: 14,
          zIndex: 8,
          padding: "12px 16px",
          textAlign: "right",
        }}
      >
        <div style={{ color: "#8bf3ff", fontSize: 11, letterSpacing: ".16em" }}>
          SPEED
        </div>
        <div
          style={{
            fontSize: 34,
            fontWeight: 900,
            lineHeight: 1,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {hud.speed}
          <span style={{ fontSize: 12, color: "#ff8bd8" }}> KM/H</span>
        </div>
        <div style={{ marginTop: 7, color: "#ffe66d", fontSize: 13 }}>
          €{hud.cash.toLocaleString("de-DE")}
        </div>
      </section>

      <section
        className="vice-mission-panel"
        aria-label="Current mission"
        style={{
          ...panel,
          position: "absolute",
          top: 76,
          left: 14,
          zIndex: 8,
          width: 350,
          maxWidth: "calc(100vw - 28px)",
          padding: "13px 15px",
        }}
      >
        <div
          style={{
            color: "#ff8bd8",
            fontSize: 10,
            fontWeight: 800,
            letterSpacing: ".14em",
          }}
        >
          {hud.completed
            ? "NIGHT COMPLETE"
            : `MISSION ${hud.missionIndex}/${hud.missionCount}`}
        </div>
        <div style={{ marginTop: 5, fontSize: 16, fontWeight: 800 }}>
          {hud.missionTitle}
        </div>
        <div
          style={{
            marginTop: 5,
            color: "#b9aed6",
            fontSize: 11,
            lineHeight: 1.45,
          }}
        >
          {hud.missionDescription}
        </div>
        <div
          style={{
            marginTop: 8,
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            color: "#8bf3ff",
            fontSize: 11,
          }}
        >
          <span>{hud.missionTarget}</span>
          {!hud.completed && <span>{formatDistance(hud.distance)}</span>}
        </div>
      </section>

      <div
        aria-live="polite"
        style={{
          position: "absolute",
          top: "28%",
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 9,
          width: "max-content",
          maxWidth: "90vw",
          color: "#fff27a",
          fontSize: 18,
          fontWeight: 900,
          textAlign: "center",
          textShadow: "0 0 16px #ff3fa4",
          pointerEvents: "none",
        }}
      >
        {hud.notice}
      </div>

      <canvas
        ref={minimapRef}
        className="vice-minimap"
        width={180}
        height={180}
        aria-label="Nürnberg Mitte minimap"
        style={{
          ...panel,
          position: "absolute",
          right: 14,
          bottom: 14,
          zIndex: 8,
          padding: 5,
        }}
      />

      <button
        type="button"
        onClick={cycleRadio}
        aria-label="Change radio station"
        style={{
          ...panel,
          position: "absolute",
          left: 14,
          bottom: 14,
          zIndex: 8,
          padding: "11px 14px",
          color: "#8bf3ff",
          textAlign: "left",
          cursor: "pointer",
        }}
      >
        <div style={{ color: "#ff8bd8", fontSize: 9, letterSpacing: ".14em" }}>
          RADIO · M
        </div>
        <div style={{ marginTop: 4, fontSize: 12, fontWeight: 800 }}>
          {radio.station}
        </div>
        <div style={{ marginTop: 3, fontSize: 10, color: "#b9aed6" }}>
          {radio.frequency} FM {radio.playing ? "· ON AIR" : ""}
        </div>
      </button>

      <div
        className="vice-desktop-hint"
        style={{
          position: "absolute",
          left: "50%",
          bottom: 32,
          transform: "translateX(-50%)",
          zIndex: 7,
          color: "rgba(255,255,255,.68)",
          fontSize: 10,
          whiteSpace: "nowrap",
          pointerEvents: "none",
        }}
      >
        WASD / ARROWS · DRIVE&nbsp;&nbsp; SPACE · HANDBRAKE&nbsp;&nbsp; R ·
        RESET
      </div>

      <div
        className="vice-mobile-controls"
        style={{
          position: "absolute",
          left: 14,
          right: 14,
          bottom: 158,
          zIndex: 12,
          justifyContent: "space-between",
          alignItems: "flex-end",
          pointerEvents: "none",
        }}
      >
        <div style={{ display: "flex", gap: 10 }}>
          <button
            type="button"
            aria-label="Steer left"
            style={mobileButton}
            {...controlProps("ArrowLeft")}
          >
            ◀
          </button>
          <button
            type="button"
            aria-label="Steer right"
            style={mobileButton}
            {...controlProps("ArrowRight")}
          >
            ▶
          </button>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
          <button
            type="button"
            aria-label="Handbrake"
            style={{ ...mobileButton, width: 54, height: 54, color: "#ff8bd8" }}
            {...controlProps("Space")}
          >
            DRIFT
          </button>
          <button
            type="button"
            aria-label="Brake or reverse"
            style={mobileButton}
            {...controlProps("ArrowDown")}
          >
            BRAKE
          </button>
          <button
            type="button"
            aria-label="Accelerate"
            style={{ ...mobileButton, width: 70, height: 70, color: "#fff27a" }}
            {...controlProps("ArrowUp")}
          >
            GAS
          </button>
        </div>
      </div>

      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
        style={{
          position: "absolute",
          left: "50%",
          bottom: 7,
          transform: "translateX(-50%)",
          zIndex: 8,
          color: "rgba(255,255,255,.55)",
          fontSize: 9,
          whiteSpace: "nowrap",
        }}
      >
        Map data © OpenStreetMap contributors (ODbL)
      </a>

      {loading && !error && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 40,
            display: "grid",
            placeItems: "center",
            background: "#070314",
            color: "#8bf3ff",
            fontSize: 14,
            letterSpacing: ".12em",
          }}
        >
          LOADING NÜRNBERG MITTE…
        </div>
      )}

      {error && (
        <div
          role="alert"
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 50,
            display: "grid",
            placeItems: "center",
            padding: 24,
            background: "rgba(7,3,20,.96)",
            color: "#ff8bd8",
            textAlign: "center",
            lineHeight: 1.6,
          }}
        >
          <div>
            <strong>VICE MITTE COULD NOT START</strong>
            <br />
            {error}
          </div>
        </div>
      )}

      {!loading && !error && !started && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 30,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
            background: "rgba(5,2,18,.64)",
            backdropFilter: "blur(5px)",
            textAlign: "center",
            color: "#fff",
          }}
        >
          <div
            style={{
              color: "#8bf3ff",
              fontSize: 12,
              fontWeight: 800,
              letterSpacing: ".34em",
            }}
          >
            NÜRNBERG · 1986
          </div>
          <h1
            style={{
              margin: "12px 0 0",
              color: "#ff4fc8",
              fontSize: "clamp(50px, 10vw, 104px)",
              fontStyle: "italic",
              fontWeight: 900,
              lineHeight: 0.9,
              letterSpacing: "-.06em",
              textShadow: "4px 4px 0 #4defff, 0 0 34px rgba(255,63,164,.65)",
            }}
          >
            VICE MITTE
          </h1>
          <p
            style={{
              maxWidth: 520,
              margin: "24px 0",
              color: "#d8cdef",
              fontSize: 13,
              lineHeight: 1.7,
            }}
          >
            An original synthwave driving story through real Nürnberg Mitte
            streets. Deliver tapes, chase the neon, and own the night.
          </p>
          <button
            type="button"
            onClick={start}
            style={{
              border: "2px solid #8bf3ff",
              borderRadius: 4,
              padding: "15px 32px",
              background: "#ff3fa4",
              boxShadow: "5px 5px 0 #4defff",
              color: "#fff",
              font: "900 15px ui-monospace, monospace",
              letterSpacing: ".12em",
              cursor: "pointer",
            }}
          >
            START ENGINE
          </button>
          <div
            style={{
              marginTop: 24,
              color: "#a99cc7",
              fontSize: 10,
              lineHeight: 1.8,
            }}
          >
            WASD / ARROWS TO DRIVE · SPACE FOR HANDBRAKE · M FOR RADIO
            <br />
            Original geometric assets and procedural music
          </div>
        </div>
      )}
    </div>
  );
}
