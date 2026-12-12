"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import styles from "./DimensionalBloom.module.scss";
import {
  ANCHOR_COST,
  DIMENSION_INFO,
  FUTURE_GATES,
  createDimensionalState,
  currentRadius,
  loadBloomProgress,
  nearestGate,
  saveBloomProgress,
  tickDimensionalBloom,
  type BloomInput,
  type DimensionalState,
} from "./DimensionalBloom";

const FONT =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", Arial, sans-serif';

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA");
}

export default function DimensionalBloom() {
  const [state] = useState(() => createDimensionalState("illia"));
  const stateRef = useRef<DimensionalState>(state);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const queuedRef = useRef({
    pulse: false,
    build: false,
    timeWarp: false,
    enter: false,
  });
  const [, forceHud] = useState(0);

  useEffect(() => {
    loadBloomProgress(state, window.localStorage);
    forceHud((n) => n + 1);
  }, [state]);

  const queue = useCallback((action: keyof typeof queuedRef.current) => {
    queuedRef.current[action] = true;
    forceHud((n) => n + 1);
  }, []);

  useEffect(() => {
    const keys = keysRef.current;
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
      "b",
      "t",
      "enter",
    ]);
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      const key = event.key.toLowerCase();
      if (!handled.has(key)) return;
      event.preventDefault();
      event.stopPropagation();
      if (key === " ") queuedRef.current.pulse = true;
      if (key === "b") queuedRef.current.build = true;
      if (key === "t") queuedRef.current.timeWarp = true;
      if (key === "enter") queuedRef.current.enter = true;
      keys.add(key);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (!handled.has(key)) return;
      event.preventDefault();
      keys.delete(key);
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      keys.clear();
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const toWorld = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      const size = canvas.width;
      const scale = (size / 2) * 0.94;
      return {
        x: ((clientX - rect.left) * (size / rect.width) - size / 2) / scale,
        y: ((clientY - rect.top) * (size / rect.height) - size / 2) / scale,
      };
    };
    const onPointerDown = (event: PointerEvent) => {
      canvas.setPointerCapture(event.pointerId);
      pointerRef.current = {
        ...toWorld(event.clientX, event.clientY),
        active: true,
      };
      queuedRef.current.pulse = true;
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!pointerRef.current.active) return;
      pointerRef.current = {
        ...toWorld(event.clientX, event.clientY),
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
      if (pointerRef.current.active) {
        const tx = pointerRef.current.x - state.pos.x;
        const ty = pointerRef.current.y - state.pos.y;
        const d = Math.hypot(tx, ty);
        if (d > 0.025) {
          dx += tx / d;
          dy += ty / d;
        }
      }
      const input: BloomInput = {
        dx,
        dy,
        pulse: queuedRef.current.pulse,
        build: queuedRef.current.build,
        timeWarp: queuedRef.current.timeWarp,
        enter: queuedRef.current.enter,
      };
      queuedRef.current.pulse = false;
      queuedRef.current.build = false;
      queuedRef.current.timeWarp = false;
      queuedRef.current.enter = false;
      tickDimensionalBloom(state, input, dt);
      draw(canvas, state);
      if (++hudFrame % 8 === 0) forceHud((n) => n + 1);
      if (now - lastSave > 4000) {
        lastSave = now;
        saveBloomProgress(state, window.localStorage);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      saveBloomProgress(state, window.localStorage);
    };
  }, [state]);

  const info = DIMENSION_INFO[state.dimension];
  const gate = nearestGate(state);
  const gateNear =
    !!gate &&
    Math.hypot(gate.pos.x - state.pos.x, gate.pos.y - state.pos.y) < 0.09;

  return (
    <section
      className={styles.root}
      aria-label="0D to 5D reverse battle royale"
    >
      <div className={styles.header}>
        <div>
          <div className={styles.eyebrow}>Reverse battle royale</div>
          <h1 className={styles.title}>0D → 5D</h1>
        </div>
        <div className={styles.subtitle}>
          The circle does not shrink. Your value makes reality expand.
        </div>
      </div>

      <div className={styles.stage}>
        <canvas
          ref={canvasRef}
          width={900}
          height={900}
          className={styles.canvas}
          aria-label="Dimensional Bloom field"
        />
        <div className={styles.dimensionCard}>
          <div className={styles.dimensionName} style={{ color: info.color }}>
            {info.name}
          </div>
          <div className={styles.dimensionAction}>{info.action}</div>
        </div>
      </div>

      <div className={styles.hud} aria-live="polite">
        <Stat label="Value" value={`${Math.floor(state.value)}`} />
        <Stat label="Lifetime" value={`${Math.floor(state.lifetimeValue)}`} />
        <Stat
          label="Coherence"
          value={`${Math.max(0, Math.round(state.coherence))}%`}
        />
        <Stat
          label="Zone"
          value={`${Math.round(currentRadius(state) * 100)}%`}
        />
      </div>

      <div className={styles.actions}>
        <button
          className={styles.action}
          onClick={() => queue("pulse")}
          disabled={state.pulseCooldown > 0}
        >
          ✦ Pulse
        </button>
        <button
          className={styles.action}
          onClick={() => queue("build")}
          disabled={state.dimension < 3 || state.value < ANCHOR_COST}
        >
          🔺 Anchor
        </button>
        <button
          className={styles.action}
          onClick={() => queue("timeWarp")}
          disabled={state.dimension < 4 || state.timeWarpCooldown > 0}
        >
          ⏳ Bend time
        </button>
        <button
          className={styles.action}
          onClick={() => queue("enter")}
          disabled={state.dimension < 5 || !gateNear}
        >
          ◆ Enter future
        </button>
      </div>

      <div className={styles.message}>
        {state.messageT > 0
          ? state.message
          : state.won
            ? "5D is alive. Keep compounding value."
            : "Space/click pulses · WASD or drag moves · B builds · T bends time"}
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.stat}>
      <div className={styles.statLabel}>{label}</div>
      <div className={styles.statValue}>{value}</div>
    </div>
  );
}

function draw(canvas: HTMLCanvasElement, state: DimensionalState): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const size = canvas.width;
  const center = size / 2;
  const scale = center * 0.94;
  const px = (x: number) => center + x * scale;
  const py = (y: number) => center + y * scale;
  const radius = state.radius * scale;

  ctx.clearRect(0, 0, size, size);
  const outer = ctx.createRadialGradient(
    center,
    center,
    0,
    center,
    center,
    center,
  );
  outer.addColorStop(0, "#10251f");
  outer.addColorStop(1, "#030605");
  ctx.fillStyle = outer;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.beginPath();
  ctx.arc(center, center, radius, 0, Math.PI * 2);
  ctx.clip();
  const inner = ctx.createRadialGradient(
    center,
    center,
    0,
    center,
    center,
    radius,
  );
  inner.addColorStop(0, "rgba(145,224,175,0.25)");
  inner.addColorStop(0.7, "rgba(38,91,67,0.32)");
  inner.addColorStop(1, "rgba(10,29,23,0.9)");
  ctx.fillStyle = inner;
  ctx.fillRect(center - radius, center - radius, radius * 2, radius * 2);

  ctx.strokeStyle = "rgba(209,255,219,0.08)";
  ctx.lineWidth = 1;
  const step = size / 18;
  ctx.beginPath();
  for (let g = step; g < size; g += step) {
    ctx.moveTo(g, center - radius);
    ctx.lineTo(g, center + radius);
    ctx.moveTo(center - radius, g);
    ctx.lineTo(center + radius, g);
  }
  ctx.stroke();

  if (state.dimension === 1) {
    ctx.strokeStyle = "rgba(255,214,10,0.75)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(center - radius * 0.85, center);
    ctx.lineTo(center + radius * 0.85, center);
    ctx.stroke();
  }
  if (state.dimension >= 4) {
    ctx.strokeStyle = "rgba(191,90,242,0.22)";
    for (let ring = 0.25; ring <= 0.8; ring += 0.275) {
      ctx.beginPath();
      ctx.arc(center, center, radius * ring, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();

  ctx.beginPath();
  ctx.rect(0, 0, size, size);
  ctx.arc(center, center, radius, 0, Math.PI * 2, true);
  ctx.fillStyle = "rgba(60, 5, 18, 0.34)";
  ctx.fill("evenodd");

  ctx.strokeStyle = state.timeWarp > 0 ? "#bf5af2" : "#91e0af";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(center, center, radius, 0, Math.PI * 2);
  ctx.stroke();

  for (const anchor of state.anchors) {
    const x = px(anchor.pos.x);
    const y = py(anchor.pos.y);
    const pulse = 1 - anchor.pulseIn / 2.2;
    ctx.strokeStyle = `rgba(100,210,255,${0.35 * (1 - pulse)})`;
    ctx.beginPath();
    ctx.arc(x, y, 18 + pulse * 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y - 12);
    ctx.lineTo(x + 11, y + 9);
    ctx.lineTo(x - 11, y + 9);
    ctx.closePath();
    ctx.fillStyle = "#64d2ff";
    ctx.fill();
  }

  for (const gate of state.gates) {
    const gateInfo = FUTURE_GATES.find((item) => item.kind === gate.kind)!;
    const x = px(gate.pos.x);
    const y = py(gate.pos.y);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4 + state.time * 0.7);
    ctx.fillStyle = `${gateInfo.color}33`;
    ctx.strokeStyle = gateInfo.color;
    ctx.lineWidth = 2;
    ctx.fillRect(-13, -13, 26, 26);
    ctx.strokeRect(-13, -13, 26, 26);
    ctx.restore();
    ctx.fillStyle = gateInfo.color;
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText(gateInfo.label, x, y + 34);
  }

  for (const quantum of state.quanta) {
    const x = px(quantum.pos.x);
    const y = py(quantum.pos.y);
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 16);
    glow.addColorStop(0, "rgba(255,214,10,0.75)");
    glow.addColorStop(1, "rgba(255,214,10,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffe88a";
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const entropy of state.entropy) {
    const x = px(entropy.pos.x);
    const y = py(entropy.pos.y);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(state.time * 2 + entropy.id);
    ctx.fillStyle = "rgba(255,69,58,0.88)";
    ctx.fillRect(-6, -6, 12, 12);
    ctx.restore();
  }

  if (state.pulseRadius > 0) {
    ctx.strokeStyle = "rgba(255,232,138,0.72)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(
      px(state.pos.x),
      py(state.pos.y),
      state.pulseRadius * scale,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
  }

  const x = px(state.pos.x);
  const y = py(state.pos.y);
  const playerGlow = ctx.createRadialGradient(x, y, 0, x, y, 28);
  playerGlow.addColorStop(0, "rgba(255,255,255,0.9)");
  playerGlow.addColorStop(0.25, "rgba(145,224,175,0.55)");
  playerGlow.addColorStop(1, "rgba(145,224,175,0)");
  ctx.fillStyle = playerGlow;
  ctx.beginPath();
  ctx.arc(x, y, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f8fff8";
  ctx.beginPath();
  ctx.arc(x, y, 7, 0, Math.PI * 2);
  ctx.fill();
}
