"use client";

// MeaningMapOverlay.tsx — playable "Map of Meaning" layered over every engine.
//
// Toggle with N or the floating button. Steer with WASD/arrows, or simply
// press-and-hold / touch-drag anywhere on the map — the token glides toward
// your pointer. SPACE = stunt. While open, all game input is captured so the
// city engine does not react to the same keys.
//
// Design language: Apple — frosted glass, SF-style type, hairline borders,
// quiet translucency. One sheet, everything within thumb reach.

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
  LLM_LORE_SYSTEM_PROMPT,
  buildLoreContext,
  type MeaningState,
  type TickInput,
} from "./MeaningMap";

const LLM_ENDPOINT =
  process.env.NEXT_PUBLIC_LLM_ENDPOINT || "/api/characterThink";

const FONT =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Helvetica Neue", "Segoe UI", sans-serif';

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
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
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

  // Game loop: input (keyboard + pointer steering), physics, canvas, HUD.
  useEffect(() => {
    if (!open) return;
    const state = stateRef.current;
    const canvas = canvasRef.current;
    if (!state || !canvas) return;

    // Capture phase + stopPropagation: while the sheet is open these keys
    // belong to meaning-space, not to the car in the city below.
    const handled = new Set([
      "arrowup",
      "arrowdown",
      "arrowleft",
      "arrowright",
      "w",
      "a",
      "s",
      "d",
      " ",
    ]);
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      const k = e.key.toLowerCase();
      if (!handled.has(k)) return;
      e.stopPropagation();
      e.preventDefault();
      if (k === " ") stuntQueuedRef.current = true;
      keysRef.current.add(k);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (!handled.has(k)) return;
      e.stopPropagation();
      keysRef.current.delete(k);
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);

    const toMeaningCoords = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      const S = canvas.width;
      const scale = (S / 2) * 0.94;
      return {
        x: ((clientX - rect.left) * (S / rect.width) - S / 2) / scale,
        y: ((clientY - rect.top) * (S / rect.height) - S / 2) / scale,
      };
    };
    const onPointerDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      pointerRef.current = {
        ...toMeaningCoords(e.clientX, e.clientY),
        active: true,
      };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!pointerRef.current.active) return;
      pointerRef.current = {
        ...toMeaningCoords(e.clientX, e.clientY),
        active: true,
      };
    };
    const onPointerUp = () => {
      pointerRef.current.active = false;
    };
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);

    let raf = 0;
    let last = performance.now();
    let lastSave = performance.now();
    let hudFrame = 0;
    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const keys = keysRef.current;
      let dx =
        (keys.has("arrowright") || keys.has("d") ? 1 : 0) -
        (keys.has("arrowleft") || keys.has("a") ? 1 : 0);
      let dy =
        (keys.has("arrowdown") || keys.has("s") ? 1 : 0) -
        (keys.has("arrowup") || keys.has("w") ? 1 : 0);
      // Pointer steering: glide toward wherever the finger/cursor presses.
      if (pointerRef.current.active) {
        const tx = pointerRef.current.x - state.player.x;
        const ty = pointerRef.current.y - state.player.y;
        const d = Math.hypot(tx, ty);
        if (d > 0.02) {
          dx += tx / d;
          dy += ty / d;
        }
      }
      const input: TickInput = { dx, dy, stunt: stuntQueuedRef.current };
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
      if (++hudFrame % 12 === 0) forceHud((n) => n + 1);
      if (now - lastSave > 5000) {
        lastSave = now;
        saveMeaningProgress(state, window.localStorage);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      keysRef.current.clear();
      pointerRef.current.active = false;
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
      {/* Floating toggle — frosted pill, bottom right */}
      <button
        onClick={() => setOpen((v) => !v)}
        title="Map of Meaning (N)"
        style={{
          position: "absolute",
          bottom: "max(16px, env(safe-area-inset-bottom))",
          right: 16,
          zIndex: 40,
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "10px 18px",
          borderRadius: 999,
          border: "0.5px solid rgba(255,255,255,0.22)",
          background: "rgba(28,28,30,0.72)",
          backdropFilter: "blur(20px) saturate(180%)",
          WebkitBackdropFilter: "blur(20px) saturate(180%)",
          color: "#f5f5f7",
          fontFamily: FONT,
          fontSize: 15,
          fontWeight: 500,
          letterSpacing: "-0.01em",
          cursor: "pointer",
          boxShadow: "0 8px 24px rgba(0,0,0,0.35)",
          touchAction: "manipulation",
        }}
      >
        <span style={{ fontSize: 17 }}>🗺️</span> Meaning
      </button>

      {open && state && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 35,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0,0,0,0.45)",
            backdropFilter: "blur(8px)",
            WebkitBackdropFilter: "blur(8px)",
            padding: 16,
            boxSizing: "border-box",
          }}
        >
          {/* Sheet */}
          <div
            style={{
              display: "flex",
              gap: 24,
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "center",
              maxWidth: "min(96vw, 980px)",
              maxHeight: "94vh",
              overflowY: "auto",
              padding: "24px 28px",
              borderRadius: 28,
              background: "rgba(28,28,30,0.78)",
              backdropFilter: "blur(40px) saturate(180%)",
              WebkitBackdropFilter: "blur(40px) saturate(180%)",
              border: "0.5px solid rgba(255,255,255,0.18)",
              boxShadow: "0 24px 80px rgba(0,0,0,0.5)",
              fontFamily: FONT,
              color: "#f5f5f7",
            }}
          >
            <div style={{ position: "relative" }}>
              <canvas
                ref={canvasRef}
                width={640}
                height={640}
                style={{
                  width: "min(62vh, 88vw, 480px)",
                  height: "min(62vh, 88vw, 480px)",
                  borderRadius: 32,
                  background: "#0b0b0d",
                  cursor: "pointer",
                  touchAction: "none",
                  boxShadow: "inset 0 0 0 0.5px rgba(255,255,255,0.15)",
                }}
              />
              {/* iOS-style home hint */}
              <div
                style={{
                  position: "absolute",
                  bottom: 10,
                  left: "50%",
                  transform: "translateX(-50%)",
                  fontSize: 11,
                  color: "rgba(245,245,247,0.45)",
                  letterSpacing: "0.02em",
                  pointerEvents: "none",
                  whiteSpace: "nowrap",
                }}
              >
                hold to glide
              </div>
            </div>

            <div style={{ width: 264, minWidth: 240 }}>
              <div
                style={{
                  fontSize: 22,
                  fontWeight: 700,
                  letterSpacing: "-0.02em",
                }}
              >
                Map of Meaning
              </div>
              <div
                style={{
                  fontSize: 13,
                  color: "rgba(245,245,247,0.55)",
                  marginTop: 2,
                  marginBottom: 14,
                }}
              >
                {currentZone ? currentZone.name : "Drifting in the void"}
              </div>

              {/* Lawsuit stars — the wanted level of meaning-space */}
              <div
                style={{
                  display: "flex",
                  gap: 6,
                  marginBottom: 14,
                }}
              >
                {Array(MAX_SUIT)
                  .fill(0)
                  .map((_, i) => (
                    <div
                      key={i}
                      style={{
                        flex: 1,
                        height: 26,
                        borderRadius: 8,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 14,
                        background:
                          i < state.suit
                            ? "rgba(255,159,10,0.25)"
                            : "rgba(255,255,255,0.06)",
                        border:
                          i < state.suit
                            ? "0.5px solid rgba(255,159,10,0.6)"
                            : "0.5px solid rgba(255,255,255,0.08)",
                        filter:
                          i < state.suit ? "none" : "grayscale(1) opacity(0.4)",
                        transition: "all 0.3s",
                      }}
                    >
                      ⚖️
                    </div>
                  ))}
              </div>

              <Meter label="Health" value={state.health} tint="#ff453a" />
              <Meter
                label="Reputation"
                value={state.reputation}
                tint="#bf5af2"
              />
              <Meter
                label="Legal heat"
                value={state.heat * 100}
                tint="#ffd60a"
              />

              {/* Temperature — wired to the real model config */}
              <div style={{ marginTop: 16 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: 13,
                    marginBottom: 6,
                  }}
                >
                  <span style={{ color: "rgba(245,245,247,0.7)" }}>
                    Temperature
                  </span>
                  <span style={{ fontWeight: 600, color: "#64d2ff" }}>
                    {state.temperature.toFixed(1)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.1}
                  value={state.temperature}
                  onChange={onTemperatureSlider}
                  aria-label="Model temperature"
                  style={{
                    width: "100%",
                    accentColor: "#0a84ff",
                    height: 24,
                  }}
                />
                <div
                  style={{
                    fontSize: 11,
                    color: "rgba(245,245,247,0.4)",
                    marginTop: 2,
                  }}
                >
                  Hotter model, faster legal heat.
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  gap: 8,
                  marginTop: 16,
                  fontSize: 12,
                }}
              >
                <Chip label={`🛹 ${state.stuntCount} stunts`} />
                <Chip label={`$${Math.floor(state.money)}`} />
                <Chip
                  label={
                    state.stuntCooldown > 0
                      ? `stunt in ${state.stuntCooldown.toFixed(0)}s`
                      : state.engineSpeed >= 40
                        ? "stunt ready"
                        : `${Math.floor(state.engineSpeed)}/40 mph`
                  }
                />
              </div>

              {state.messageT > 0 && (
                <div
                  style={{
                    marginTop: 14,
                    padding: "10px 14px",
                    borderRadius: 14,
                    background: "rgba(255,214,10,0.1)",
                    border: "0.5px solid rgba(255,214,10,0.3)",
                    color: "#ffd60a",
                    fontSize: 13,
                    lineHeight: 1.45,
                  }}
                >
                  {state.message}
                </div>
              )}

              {lore && (
                <div
                  style={{
                    marginTop: 12,
                    padding: "10px 14px",
                    borderRadius: 14,
                    background: "rgba(255,255,255,0.05)",
                    border: "0.5px solid rgba(255,255,255,0.1)",
                    fontSize: 12.5,
                    lineHeight: 1.5,
                    color: "rgba(245,245,247,0.8)",
                  }}
                >
                  <span style={{ fontWeight: 600 }}>{lore.zone}. </span>
                  {lore.text}
                </div>
              )}

              <div
                style={{
                  marginTop: 16,
                  fontSize: 11,
                  color: "rgba(245,245,247,0.35)",
                  lineHeight: 1.6,
                }}
              >
                WASD · arrows · or hold the map to glide. Space to stunt. N or
                Esc to close.
              </div>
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
              }}
            >
              <div
                style={{
                  padding: "18px 44px",
                  borderRadius: 24,
                  background: "rgba(28,28,30,0.85)",
                  backdropFilter: "blur(30px)",
                  WebkitBackdropFilter: "blur(30px)",
                  border: "0.5px solid rgba(255,69,58,0.5)",
                  color: "#ff453a",
                  fontFamily: FONT,
                  fontWeight: 700,
                  fontSize: "min(10vw, 56px)",
                  letterSpacing: "-0.02em",
                  opacity: Math.min(1, state.servedFlash),
                  boxShadow: "0 24px 80px rgba(0,0,0,0.6)",
                }}
              >
                Served.
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}

function Chip({ label }: { label: string }) {
  return (
    <span
      style={{
        padding: "5px 10px",
        borderRadius: 999,
        background: "rgba(255,255,255,0.07)",
        border: "0.5px solid rgba(255,255,255,0.12)",
        color: "rgba(245,245,247,0.75)",
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </span>
  );
}

function Meter({
  label,
  value,
  tint,
}: {
  label: string;
  value: number;
  tint: string;
}) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div style={{ marginTop: 10 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: 13,
          marginBottom: 5,
        }}
      >
        <span style={{ color: "rgba(245,245,247,0.7)" }}>{label}</span>
        <span style={{ fontWeight: 600, color: tint }}>{Math.round(pct)}</span>
      </div>
      <div
        style={{
          height: 5,
          borderRadius: 3,
          background: "rgba(255,255,255,0.1)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: "100%",
            borderRadius: 3,
            background: tint,
            transition: "width 0.25s ease-out",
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

  // torus boundary — the edges connect: cross a rim, re-enter opposite
  const edge = scale;
  const corner = 28;
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(C - edge, C - edge, edge * 2, edge * 2, corner);
  ctx.stroke();
  // wrap hints on the rims
  ctx.fillStyle = "rgba(255,255,255,0.3)";
  ctx.font = `500 11px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillText("↹", C + edge, C + 4);
  ctx.fillText("↹", C - edge, C + 4);
  ctx.fillText("↕", C, C - edge + 4);
  ctx.fillText("↕", C, C + edge + 4);
  ctx.textAlign = "left";
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.beginPath();
  ctx.moveTo(C - scale, C);
  ctx.lineTo(C + scale, C);
  ctx.moveTo(C, C - scale);
  ctx.lineTo(C, C + scale);
  ctx.stroke();

  // axis labels — quiet gray, SF-ish
  ctx.fillStyle = "rgba(245,245,247,0.4)";
  ctx.font = `500 13px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillText("Chaos", C + scale - 34, C - 10);
  ctx.fillText("Order", C - scale + 34, C - 10);
  ctx.fillText("Transcendent", C, C - scale + 20);
  ctx.fillText("Mundane", C, C + scale - 12);
  ctx.textAlign = "left";

  // zones — translucent fills, tint-matched strokes, dark-friendly labels
  for (const zone of MEANING_ZONES) {
    ctx.beginPath();
    ctx.arc(
      px(zone.center.x),
      py(zone.center.y),
      zone.radius * scale,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = zone.color + "26";
    ctx.fill();
    ctx.strokeStyle = zone.color + "99";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "rgba(245,245,247,0.75)";
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText(zone.name, px(zone.center.x), py(zone.center.y));
    ctx.textAlign = "left";
  }

  // pickups: original ideas
  ctx.font = "17px serif";
  for (const pickup of state.pickups) {
    ctx.fillText("💡", px(pickup.pos.x) - 8, py(pickup.pos.y) + 6);
  }

  // lawyers
  ctx.font = "21px serif";
  for (const lawyer of state.lawyers) {
    ctx.fillText("🕴️", px(lawyer.pos.x) - 10, py(lawyer.pos.y) + 7);
  }

  // player — soft glowing dot
  const gx = px(state.player.x);
  const gy = py(state.player.y);
  const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, 18);
  grad.addColorStop(0, "rgba(10,132,255,0.55)");
  grad.addColorStop(1, "rgba(10,132,255,0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(gx, gy, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(gx, gy, 7, 0, Math.PI * 2);
  ctx.fillStyle = "#0a84ff";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 2;
  ctx.stroke();
}
