"use client";

import Link from "next/link";
import type { RefObject } from "react";
import { MATERIAL_TIERS } from "../game/WorldSeed";
import type { KaivosStats } from "../game/KaivosEngine";
import type { StyleDef } from "../game/Styles";

interface Toast {
  id: number;
  text: string;
}

interface KaivosHudProps {
  embedded: boolean;
  seed: string;
  stats: KaivosStats;
  style: StyleDef;
  isTouch: boolean;
  guide: KaivosStats["guide"];
  toast: Toast | null;
  wCanvasRef: RefObject<HTMLCanvasElement>;
  onOpenMenu(): void;
  onRecall(): void;
  onSelectTier(tier: number): void;
  onCopyBlueprint(): void;
  onPasteBlueprint(): void;
}

export default function KaivosHud({
  embedded,
  seed,
  stats,
  style,
  isTouch,
  guide,
  toast,
  wCanvasRef,
  onOpenMenu,
  onRecall,
  onSelectTier,
  onCopyBlueprint,
  onPasteBlueprint,
}: KaivosHudProps) {
  return (
    <>
      <div
        style={{
          position: "absolute",
          top: embedded ? 64 : 15,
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
        {!embedded && (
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
        )}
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
          onClick={onOpenMenu}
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
          {stats.mechanics.build && (
            <div style={{ color: "#ffcaef" }}>
              C copy connected · V Klein-clone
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
                onClick={() => onSelectTier(tier.tier)}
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
          <button
            type="button"
            title="Copy the connected structure nearest the build ghost"
            onClick={onCopyBlueprint}
            style={{
              minWidth: 58,
              padding: "7px 8px",
              borderRadius: 6,
              border: "1px solid #d56fc1",
              background: "rgba(42,14,52,.9)",
              color: "#ffcaef",
              font: "10px ui-monospace, monospace",
              cursor: "pointer",
            }}
          >
            C COPY
          </button>
          <button
            type="button"
            title="Paste the saved blueprint; parts crossing W reflect at the seam"
            disabled={!stats.blueprintBlocks}
            onClick={onPasteBlueprint}
            style={{
              minWidth: 58,
              padding: "7px 8px",
              borderRadius: 6,
              border: "1px solid #7ce7ff",
              background: "rgba(8,40,52,.9)",
              color: stats.blueprintBlocks ? "#b8f5ff" : "#486069",
              font: "10px ui-monospace, monospace",
              cursor: stats.blueprintBlocks ? "pointer" : "not-allowed",
            }}
          >
            V PASTE {stats.blueprintBlocks || ""}
          </button>
        </div>
      )}

      {isTouch && (
        <button
          type="button"
          aria-label="Recall to plaza"
          onClick={onRecall}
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
    </>
  );
}
