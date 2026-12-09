"use client";

// MeaningMapOverlay.tsx — playable "Map of Meaning" layered over every engine.
//
// Toggle with N or the 🗺️ button. Steer with WASD/arrows, SPACE = stunt.
// Lawsuit stars (⚖️) are the wanted level of meaning-space: enter the Matrix
// District or DMCA Desert and legal heat builds; lawyers spawn and chase.
// The temperature slider is wired to the real model config — hotter model,
// faster heat. First visit to a zone asks the LLM for flavor text.

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useAppConfig } from "@/app/store/config";
import {
  createMeaningState,
  loadMeaningProgress,
  saveMeaningProgress,
  setTemperature,
  syncFromEngine,
  tickMeaning,
  zoneAt,
  MEANING_ZONES,
  MAX_SUIT,
  STUNT_COOLDOWN_SEC,
  LLM_LORE_SYSTEM_PROMPT,
  buildLoreContext,
  type MeaningState,
  type TickInput,
} from "./MeaningMap";

const LLM_ENDPOINT =
  process.env.NEXT_PUBLIC_LLM_ENDPOINT || "/api/characterThink";

async function fetchZoneLore(
  zoneName: string,
  temperature: number,
): Promise<string> {
  try {
    const res = await fetch(LLM_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        character: "CARTOGRAPHER",
        context: buildLoreContext(zoneName, temperature),
        systemPrompt: LLM_LORE_SYSTEM_PROMPT,
      }),
    });
    if (!res.ok) throw new Error(`lore endpoint ${res.status}`);
    const data = await res.json();
    return data.response || data.text || "";
  } catch {
    return "";
  }
}

export default function MeaningMapOverlay() {
  const [open, setOpen] = useState(false);
  const [lore, setLore] = useState<{ zone: string; text: string } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<MeaningState | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const stuntQueuedRef = useRef(false);
  const loreInFlightRef = useRef<string | null>(null);
  const [, forceHud] = useState(0);

  if (!stateRef.current && typeof window !== "undefined") {
    stateRef.current = loadMeaningProgress(
      createMeaningState(),
      window.localStorage,
    );
  }

  // Live stats bridge from Engine3D + real model temperature.
  useEffect(() => {
    const state = stateRef.current;
    if (!state) return;
    setTemperature(state, readModelTemperature());

    const onStats = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!detail || !stateRef.current) return;
      syncFromEngine(stateRef.current, {
        health: Number(detail.health) || 0,
        wanted: Number(detail.wanted) || 0,
        speed: Number(detail.speed) || 0,
        money: Number(detail.money) || 0,
      });
    };
    const onConfig = (config: { modelConfig: { temperature?: number } }) => {
      if (
        stateRef.current &&
        typeof config.modelConfig.temperature === "number"
      ) {
        setTemperature(stateRef.current, config.modelConfig.temperature);
      }
    };
    window.addEventListener("meaningmap:stats", onStats);
    const unsub = useAppConfig.subscribe(onConfig);
    return () => {
      window.removeEventListener("meaningmap:stats", onStats);
      unsub();
    };
  }, []);

  // Global toggle (N) — active even while the overlay is closed.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "n" && !isTypingTarget(e.target)) {
        setOpen((v) => !v);
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Game loop: input, physics, canvas, HUD refresh.
  useEffect(() => {
    if (!open) return;
    const state = stateRef.current;
    const canvas = canvasRef.current;
    if (!state || !canvas) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      const k = e.key.toLowerCase();
      if (k === " ") {
        stuntQueuedRef.current = true;
        e.preventDefault();
      }
      keysRef.current.add(k);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    let raf = 0;
    let last = performance.now();
    let lastSave = performance.now();
    let hudFrame = 0;
    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const keys = keysRef.current;
      const input: TickInput = {
        dx:
          (keys.has("arrowright") || keys.has("d") ? 1 : 0) -
          (keys.has("arrowleft") || keys.has("a") ? 1 : 0),
        dy:
          (keys.has("arrowdown") || keys.has("s") ? 1 : 0) -
          (keys.has("arrowup") || keys.has("w") ? 1 : 0),
        stunt: stuntQueuedRef.current,
      };
      stuntQueuedRef.current = false;
      tickMeaning(state, input, dt);

      if (state.pendingLoreZone) {
        const zoneId = state.pendingLoreZone;
        state.pendingLoreZone = null;
        if (loreInFlightRef.current !== zoneId) {
          loreInFlightRef.current = zoneId;
          const zoneName =
            MEANING_ZONES.find((z) => z.id === zoneId)?.name ?? zoneId;
          void fetchZoneLore(zoneName, state.temperature).then((text) => {
            loreInFlightRef.current = null;
            if (text) setLore({ zone: zoneName, text });
          });
        }
      }

      draw(canvas, state);
      if (++hudFrame % 15 === 0) forceHud((n) => n + 1);
      if (now - lastSave > 5000) {
        lastSave = now;
        saveMeaningProgress(state, window.localStorage);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      saveMeaningProgress(state, window.localStorage);
    };
  }, [open]);

  const onTemperatureSlider = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const t = Number(e.target.value);
      if (stateRef.current) setTemperature(stateRef.current, t);
      // Same write path the 3D engine's model zones use.
      useAppConfig.getState().update((config) => {
        config.modelConfig.temperature = t;
      });
    },
    [],
  );

  const state = stateRef.current;
  const currentZone = state ? zoneAt(state.player) : null;

  return (
    <>
      {/* Floating toggle — bottom right, clear of the 3D HUD */}
      <button
        onClick={() => setOpen((v) => !v)}
        title="Map of Meaning (N)"
        style={{
          position: "absolute",
          bottom: "max(16px, env(safe-area-inset-bottom))",
          right: 16,
          zIndex: 40,
          width: 56,
          height: 56,
          borderRadius: 28,
          border: "2px solid rgba(0,255,65,0.6)",
          background: "rgba(0,0,0,0.7)",
          color: "#fff",
          fontSize: 26,
          cursor: "pointer",
          touchAction: "manipulation",
        }}
      >
        🗺️
      </button>

      {open && state && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 35,
            background: "rgba(2,6,10,0.92)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <canvas
            ref={canvasRef}
            width={640}
            height={640}
            style={{
              width: "min(80vh, 92vw)",
              height: "min(80vh, 92vw)",
              border: "2px solid rgba(0,255,65,0.45)",
              borderRadius: "50%",
              background: "#04140a",
            }}
          />

          <div
            style={{
              width: 300,
              fontFamily: "monospace",
              color: "#dff7ff",
              textShadow: "1px 1px 0 #000",
            }}
          >
            <div
              style={{
                fontSize: 15,
                letterSpacing: 2,
                color: "#00ff41",
                marginBottom: 6,
              }}
            >
              MAP OF MEANING
            </div>

            {/* Lawsuit stars — the wanted level of meaning-space */}
            <div style={{ fontSize: 26, color: "#ffd54f" }}>
              {Array(MAX_SUIT)
                .fill(0)
                .map((_, i) => (
                  <span key={i} style={{ opacity: i < state.suit ? 1 : 0.2 }}>
                    ⚖️
                  </span>
                ))}
            </div>

            <Meter label="HEALTH" value={state.health} color="#e53935" />
            <Meter label="REP" value={state.reputation} color="#8e24aa" />
            <Meter label="HEAT" value={state.heat * 100} color="#ffb300" />

            <div style={{ marginTop: 10, fontSize: 12 }}>
              🌡️ TEMPERATURE{" "}
              <b style={{ color: "#7de7ff" }}>{state.temperature.toFixed(1)}</b>
              <input
                type="range"
                min={0}
                max={2}
                step={0.1}
                value={state.temperature}
                onChange={onTemperatureSlider}
                style={{ width: "100%", accentColor: "#00ff41" }}
              />
              <div style={{ opacity: 0.75 }}>
                hotter model = faster legal heat
              </div>
            </div>

            <div style={{ marginTop: 10, fontSize: 12, lineHeight: 1.7 }}>
              <div>zone: {currentZone ? currentZone.name : "the void"}</div>
              <div>
                stunts: {state.stuntCount}{" "}
                {state.stuntCooldown > 0 &&
                  `(ready in ${state.stuntCooldown.toFixed(0)}s / ${STUNT_COOLDOWN_SEC}s)`}
              </div>
              <div>money: ${Math.floor(state.money)}</div>
            </div>

            {state.messageT > 0 && (
              <div
                style={{
                  marginTop: 10,
                  padding: "8px 10px",
                  border: "1px solid rgba(255,213,79,0.5)",
                  borderRadius: 6,
                  background: "rgba(30,20,0,0.7)",
                  color: "#ffe082",
                  fontSize: 12,
                }}
              >
                {state.message}
              </div>
            )}

            {lore && (
              <div
                style={{
                  marginTop: 10,
                  padding: "8px 10px",
                  borderLeft: "4px solid #00ff41",
                  background: "rgba(0,20,8,0.8)",
                  fontSize: 12,
                  fontStyle: "italic",
                }}
              >
                <b style={{ fontStyle: "normal", color: "#00ff41" }}>
                  {lore.zone}:
                </b>{" "}
                {lore.text}
              </div>
            )}

            <div style={{ marginTop: 12, fontSize: 11, opacity: 0.7 }}>
              WASD/arrows move · SPACE stunt · N/ESC close · drive 40+ MPH in
              the city to unlock stunts
            </div>
          </div>

          {state.servedFlash > 0 && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                pointerEvents: "none",
                color: "#ff5252",
                fontFamily: "Impact, sans-serif",
                fontSize: "min(14vw, 96px)",
                textShadow: "0 0 24px #000",
                opacity: Math.min(1, state.servedFlash),
              }}
            >
              SERVED!
            </div>
          )}
        </div>
      )}
    </>
  );
}

function Meter({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div style={{ marginTop: 6 }}>
      <div style={{ fontSize: 10, letterSpacing: 1, opacity: 0.8 }}>
        {label}
      </div>
      <div
        style={{
          height: 10,
          background: "#111",
          border: "1px solid #444",
          borderRadius: 3,
        }}
      >
        <div
          style={{
            width: `${Math.max(0, Math.min(100, value))}%`,
            height: "100%",
            background: color,
            transition: "width 0.2s",
          }}
        />
      </div>
    </div>
  );
}

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA");
}

function readModelTemperature(): number {
  const t = useAppConfig.getState().modelConfig.temperature;
  return typeof t === "number" ? t : 0.7;
}

function draw(canvas: HTMLCanvasElement, state: MeaningState): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const S = canvas.width;
  const C = S / 2;
  const scale = C * 0.94;
  const px = (x: number) => C + x * scale;
  const py = (y: number) => C + y * scale;

  ctx.clearRect(0, 0, S, S);

  // disc + axes
  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(C, C, scale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(C - scale, C);
  ctx.lineTo(C + scale, C);
  ctx.moveTo(C, C - scale);
  ctx.lineTo(C, C + scale);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.font = "13px monospace";
  ctx.fillText("CHAOS →", C + scale - 70, C - 8);
  ctx.fillText("← ORDER", C - scale + 8, C - 8);
  ctx.fillText("TRANSCENDENT", C + 6, C - scale + 16);
  ctx.fillText("MUNDANE", C + 6, C + scale - 8);

  // zones
  for (const zone of MEANING_ZONES) {
    ctx.beginPath();
    ctx.arc(
      px(zone.center.x),
      py(zone.center.y),
      zone.radius * scale,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = zone.color + "33";
    ctx.fill();
    ctx.strokeStyle = zone.color;
    ctx.stroke();
    ctx.fillStyle = zone.color;
    ctx.font = "bold 12px monospace";
    ctx.textAlign = "center";
    ctx.fillText(zone.name, px(zone.center.x), py(zone.center.y));
    ctx.textAlign = "left";
  }

  // pickups: original ideas
  ctx.font = "16px serif";
  for (const pickup of state.pickups) {
    ctx.fillText("💡", px(pickup.pos.x) - 8, py(pickup.pos.y) + 6);
  }

  // lawyers
  for (const lawyer of state.lawyers) {
    ctx.font = "20px serif";
    ctx.fillText("🕴️", px(lawyer.pos.x) - 10, py(lawyer.pos.y) + 7);
  }

  // player
  ctx.beginPath();
  ctx.arc(px(state.player.x), py(state.player.y), 8, 0, Math.PI * 2);
  ctx.fillStyle = "#ffd54f";
  ctx.fill();
  ctx.strokeStyle = "#000";
  ctx.stroke();
}
