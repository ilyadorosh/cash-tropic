"use client";
import React, { useCallback, useRef, useState, useEffect } from "react";

type Action = "interact" | "brake" | "mission" | "attack";
type Action4D = "steerWIn" | "steerWOut" | "toggle4DLook";

interface MobileControlsProps {
  onMove: (direction: { x: number; y: number }) => void;
  onAction: (action: Action) => void;
  showMissionButton?: boolean;
  /** Fired when an action button is released (for hold-to-press actions). */
  onActionEnd?: (action: Action) => void;
  /** Show 4D steering buttons (Q/E hypersphere wheels + 3D/4D look toggle). */
  show4DButtons?: boolean;
  onAction4D?: (action: Action4D) => void;
  onAction4DEnd?: (action: Exclude<Action4D, "toggle4DLook">) => void;
  onRadio?: () => void;
}

export default function MobileControls({
  onMove,
  onAction,
  showMissionButton = true,
  onActionEnd,
  show4DButtons = false,
  onAction4D,
  onAction4DEnd,
  onRadio,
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
          width: 138,
          height: 138,
          userSelect: "none",
          borderRadius: "50%",
          background: "rgba(28,28,30,0.42)",
          backdropFilter: "blur(18px) saturate(160%)",
          WebkitBackdropFilter: "blur(18px) saturate(160%)",
          border: "0.5px solid rgba(255,255,255,0.25)",
          boxShadow: "0 12px 36px rgba(0,0,0,0.28)",
          pointerEvents: "auto",
          touchAction: "none",
        }}
      >
        <div
          style={{
            position: "absolute",
            width: 54,
            height: 54,
            borderRadius: "50%",
            background: "rgba(245,245,247,0.82)",
            boxShadow: "0 4px 18px rgba(0,0,0,0.28)",
            pointerEvents: "none",
            left: `calc(50% - 27px + ${joystick.x * 39}px)`,
            top: `calc(50% - 27px + ${joystick.y * 39}px)`,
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
          <ActionButton
            label="E"
            action="interact"
            onAction={onAction}
            onRelease={onActionEnd}
          />
          <ActionButton
            label="F"
            action="attack"
            onAction={onAction}
            onRelease={onActionEnd}
          />
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <ActionButton
            label="SPACE"
            action="brake"
            onAction={onAction}
            onRelease={onActionEnd}
            wide
          />
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          {showMissionButton && (
            <ActionButton label="M" action="mission" onAction={onAction} />
          )}
          {onRadio && (
            <button
              type="button"
              onPointerDown={(event) => {
                event.preventDefault();
                onRadio();
              }}
              onContextMenu={(event) => event.preventDefault()}
              style={{
                width: 52,
                height: 52,
                touchAction: "none",
                userSelect: "none",
                borderRadius: "50%",
                background: "rgba(28,28,30,0.58)",
                backdropFilter: "blur(18px) saturate(160%)",
                WebkitBackdropFilter: "blur(18px) saturate(160%)",
                border: "0.5px solid rgba(255,255,255,0.25)",
                color: "white",
                font: '600 15px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif',
              }}
            >
              R
            </button>
          )}
        </div>
        {show4DButtons && onAction4D && (
          <div style={{ display: "flex", gap: 10 }}>
            <ActionButton
              label="Q +W"
              action="steerWIn"
              onAction={onAction4D}
              onRelease={onAction4DEnd}
            />
            <ActionButton
              label="E -W"
              action="steerWOut"
              onAction={onAction4D}
              onRelease={onAction4DEnd}
            />
            <ActionButton
              label="3D/4D"
              action="toggle4DLook"
              onAction={onAction4D}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function ActionButton({
  label,
  action,
  onAction,
  onRelease,
  wide,
}: {
  label: string;
  action: Action | Action4D;
  onAction: (a: any) => void;
  onRelease?: (a: any) => void;
  wide?: boolean;
}) {
  const [pressed, setPressed] = useState(false);
  const release = () => {
    setPressed(false);
    onRelease?.(action);
  };
  return (
    <button
      onPointerDown={(e) => {
        e.preventDefault();
        setPressed(true);
        onAction(action);
      }}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        width: wide ? 112 : 52,
        height: 52,
        touchAction: "none",
        userSelect: "none",
        borderRadius: wide ? 999 : "50%",
        background: pressed ? "rgba(10,132,255,0.88)" : "rgba(28,28,30,0.58)",
        backdropFilter: "blur(18px) saturate(160%)",
        WebkitBackdropFilter: "blur(18px) saturate(160%)",
        border: "0.5px solid rgba(255,255,255,0.25)",
        color: "#f5f5f7",
        font: '600 14px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif',
        boxShadow: "0 8px 24px rgba(0,0,0,0.26)",
        cursor: "pointer",
      }}
    >
      {label}
    </button>
  );
}
