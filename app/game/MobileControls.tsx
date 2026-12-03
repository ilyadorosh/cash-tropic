"use client";
import React, { useCallback, useRef, useState, useEffect } from "react";

interface MobileControlsProps {
  onMove: (direction: { x: number; y: number }) => void;
  onAction: (action: "interact" | "brake" | "mission" | "attack") => void;
  showMissionButton?: boolean;
}

export default function MobileControls({
  onMove,
  onAction,
  showMissionButton = true,
}: MobileControlsProps) {
  const joystickRef = useRef<HTMLDivElement | null>(null);
  const [joystick, setJoystick] = useState({ active: false, x: 0, y: 0 });
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () =>
      setIsMobile(
        "ontouchstart" in window ||
          navigator.maxTouchPoints > 0 ||
          window.innerWidth < 900,
      );
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const computeNormalized = (
    clientX: number,
    clientY: number,
    rect: DOMRect,
  ) => {
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const x = (clientX - centerX) / (rect.width / 2);
    const y = (clientY - centerY) / (rect.height / 2);
    const mag = Math.sqrt(x * x + y * y);
    return { x: mag > 1 ? x / mag : x, y: mag > 1 ? y / mag : y };
  };

  const activePtr = useRef<number | null>(null);

  const update = useCallback(
    (clientX: number, clientY: number) => {
      const rect = joystickRef.current?.getBoundingClientRect();
      if (!rect) return;
      const n = computeNormalized(clientX, clientY, rect);
      setJoystick({ active: true, x: n.x, y: n.y });
      onMove({ x: n.x, y: n.y });
    },
    [onMove],
  );

  const handleEnd = useCallback(() => {
    activePtr.current = null;
    setJoystick({ active: false, x: 0, y: 0 });
    onMove({ x: 0, y: 0 });
  }, [onMove]);

  if (!isMobile) return null;

  return (
    <div
      style={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        height: 260,
        pointerEvents: "none",
        zIndex: 1000,
      }}
    >
      <div
        ref={joystickRef}
        onPointerDown={(e) => {
          if (activePtr.current !== null) return;
          activePtr.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          update(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (activePtr.current === e.pointerId) update(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (activePtr.current === e.pointerId) handleEnd();
        }}
        onPointerCancel={(e) => {
          if (activePtr.current === e.pointerId) handleEnd();
        }}
        style={{
          position: "absolute",
          bottom: "max(24px, env(safe-area-inset-bottom))",
          left: 24,
          width: 170,
          height: 170,
          userSelect: "none",
          borderRadius: "50%",
          background: "rgba(100,100,100,0.35)",
          border: "3px solid rgba(255,255,255,0.3)",
          pointerEvents: "auto",
          touchAction: "none",
        }}
      >
        <div
          style={{
            position: "absolute",
            width: 68,
            height: 68,
            borderRadius: "50%",
            background: "rgba(255,255,255,0.9)",
            pointerEvents: "none",
            left: `calc(50% - 34px + ${joystick.x * 51}px)`,
            top: `calc(50% - 34px + ${joystick.y * 51}px)`,
            transition: joystick.active ? "none" : "all 0.15s ease",
          }}
        />
      </div>

      <div
        style={{
          position: "absolute",
          bottom: "max(24px, env(safe-area-inset-bottom))",
          right: 20,
          display: "flex",
          flexDirection: "column",
          gap: 10,
          pointerEvents: "auto",
        }}
      >
        <div style={{ display: "flex", gap: 10 }}>
          <ActionButton label="E" action="interact" onAction={onAction} />
          <ActionButton label="F" action="attack" onAction={onAction} />
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <ActionButton label="SPACE" action="brake" onAction={onAction} wide />
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          {showMissionButton && (
            <ActionButton label="M" action="mission" onAction={onAction} />
          )}
        </div>
      </div>
    </div>
  );
}

function ActionButton({
  label,
  action,
  onAction,
  wide,
}: {
  label: string;
  action: "interact" | "brake" | "mission" | "attack";
  onAction: (a: any) => void;
  wide?: boolean;
}) {
  const [pressed, setPressed] = useState(false);
  return (
    <button
      onPointerDown={(e) => {
        e.preventDefault();
        setPressed(true);
        onAction(action);
      }}
      onPointerUp={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        width: wide ? 130 : 60,
        height: 60,
        touchAction: "none",
        userSelect: "none",
        borderRadius: 10,
        backgroundColor: pressed
          ? "rgba(118,185,0,0.9)"
          : "rgba(100,100,100,0.6)",
        border: "2px solid rgba(255,255,255,0.4)",
        color: "white",
        fontWeight: "bold",
        cursor: "pointer",
      }}
    >
      {label}
    </button>
  );
}
