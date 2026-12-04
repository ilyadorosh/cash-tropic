"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CHAPTERS, LEVELS, levelsInChapter } from "../game/Progression4D";
import { STYLES, type StyleDef } from "../game/Styles";
import type { SyncState } from "../game/CourseSync";

interface KaivosMenuProps {
  open: boolean;
  activeLevel: string;
  completed: readonly string[];
  style: StyleDef;
  seed: string;
  username: string;
  syncState: SyncState;
  onClose(): void;
  onLevel(id: string): void;
  onStyle(id: string): void;
  onPilot(name: string): void;
  onShare(): void;
  onNewWorld(): void;
}

const panel: React.CSSProperties = {
  background: "rgba(5,10,28,.92)",
  border: "1px solid rgba(130,165,220,.25)",
  borderRadius: 10,
};

export default function KaivosMenu({
  open,
  activeLevel,
  completed,
  style,
  seed,
  username,
  syncState,
  onClose,
  onLevel,
  onStyle,
  onPilot,
  onShare,
  onNewWorld,
}: KaivosMenuProps) {
  const [pilot, setPilot] = useState(username);
  useEffect(() => setPilot(username), [username]);
  const percent = Math.round((completed.length / LEVELS.length) * 100);
  const recommended =
    LEVELS.find((level) => !completed.includes(level.id)) ?? LEVELS.at(-1);

  if (!open) return null;

  return (
    <div
      aria-label="Kaivos menu"
      role="dialog"
      aria-modal="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 2000,
        display: "flex",
        justifyContent: "flex-end",
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
      }}
    >
      <button
        aria-label="Close Kaivos menu"
        onClick={onClose}
        style={{
          position: "absolute",
          inset: 0,
          border: 0,
          background: "rgba(0,0,0,.28)",
          cursor: "default",
        }}
      />
      <aside
        style={{
          position: "relative",
          width: "min(390px, 94vw)",
          height: "100%",
          overflowY: "auto",
          boxSizing: "border-box",
          padding: "18px 18px 28px",
          background:
            "linear-gradient(180deg, rgba(5,10,28,.98), rgba(2,6,18,.98))",
          borderLeft: "1px solid rgba(140,180,240,.3)",
          boxShadow: "-20px 0 50px rgba(0,0,0,.4)",
          color: "#cbd9ec",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div>
            <div
              style={{ color: style.accent, fontSize: 11, letterSpacing: 2 }}
            >
              KAIVOS COURSE
            </div>
            <h2 style={{ color: "#fff", margin: "4px 0 2px", fontSize: 19 }}>
              Learn by bending space
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            style={{
              width: 34,
              height: 34,
              borderRadius: 7,
              border: "1px solid #30415f",
              background: "#0b1730",
              color: "#fff",
              cursor: "pointer",
            }}
          >
            ×
          </button>
        </div>

        <div style={{ margin: "12px 0 18px" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 11,
              color: "#8093ad",
            }}
          >
            <span>
              {completed.length}/{LEVELS.length} levels
            </span>
            <span>{percent}%</span>
          </div>
          <div
            style={{
              height: 6,
              marginTop: 6,
              borderRadius: 4,
              background: "#17233a",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                height: "100%",
                width: `${percent}%`,
                background: style.accent,
                transition: "width .2s ease",
              }}
            />
          </div>
        </div>

        {CHAPTERS.map((chapter) => (
          <section key={chapter.id} style={{ marginBottom: 16 }}>
            <div
              style={{
                fontSize: 11,
                color: style.accent,
                letterSpacing: 1.2,
                textTransform: "uppercase",
                marginBottom: 6,
              }}
            >
              {chapter.name}
            </div>
            <div style={{ fontSize: 10, color: "#6f829d", marginBottom: 8 }}>
              {chapter.blurb}
            </div>
            <div style={{ display: "grid", gap: 6 }}>
              {levelsInChapter(chapter.id).map((level) => {
                const done = completed.includes(level.id);
                const active = activeLevel === level.id;
                const next = recommended?.id === level.id;
                return (
                  <button
                    key={level.id}
                    onClick={() => onLevel(level.id)}
                    aria-current={active ? "step" : undefined}
                    style={{
                      ...panel,
                      width: "100%",
                      padding: "9px 10px",
                      textAlign: "left",
                      cursor: "pointer",
                      color: active ? "#fff" : "#cbd9ec",
                      borderColor: active
                        ? style.accent
                        : "rgba(130,165,220,.18)",
                      boxShadow: active
                        ? `0 0 18px ${style.accent}22`
                        : undefined,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        gap: 8,
                        alignItems: "center",
                      }}
                    >
                      <span
                        style={{ width: 16, color: done ? "#66ffbb" : "#fff" }}
                      >
                        {done ? "✓" : active ? "▶" : next ? "→" : "○"}
                      </span>
                      <span style={{ flex: 1, fontWeight: active ? 700 : 500 }}>
                        {level.name}
                      </span>
                      <span style={{ color: "#60738d", fontSize: 9 }}>
                        {level.minutes}m
                      </span>
                    </div>
                    <div
                      style={{
                        margin: "5px 0 0 24px",
                        fontSize: 10,
                        lineHeight: 1.45,
                        color: "#8395ad",
                      }}
                    >
                      {level.concept}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ))}

        <Link
          href="/courses/kaivos-4d"
          style={{
            display: "block",
            margin: "4px 0 18px",
            padding: "10px 12px",
            borderRadius: 8,
            border: "1px solid #31527a",
            background: "rgba(15,38,70,.75)",
            color: "#9ed5ff",
            textDecoration: "none",
            textAlign: "center",
            fontSize: 12,
          }}
        >
          Open the Kaivos course ↗
        </Link>

        <section style={{ ...panel, padding: 12, marginBottom: 12 }}>
          <div style={{ color: "#fff", fontSize: 12, marginBottom: 9 }}>
            Visual style
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(5, 1fr)",
              gap: 7,
            }}
          >
            {STYLES.map((option) => (
              <button
                key={option.id}
                aria-label={option.name}
                title={`${option.name}: ${option.blurb}`}
                onClick={() => onStyle(option.id)}
                style={{
                  height: 42,
                  borderRadius: 7,
                  border:
                    option.id === style.id
                      ? `2px solid ${option.accent}`
                      : "1px solid #44536b",
                  background: `linear-gradient(180deg, #${option.sky.top
                    .toString(16)
                    .padStart(6, "0")}, #${option.sky.bottom
                    .toString(16)
                    .padStart(6, "0")})`,
                  cursor: "pointer",
                  boxShadow:
                    option.id === style.id
                      ? `0 0 12px ${option.accent}55`
                      : undefined,
                }}
              />
            ))}
          </div>
          <div style={{ color: "#94a5ba", fontSize: 11, marginTop: 8 }}>
            {style.name} — {style.blurb}
          </div>
        </section>

        <section style={{ ...panel, padding: 12, marginBottom: 12 }}>
          <div style={{ color: "#fff", fontSize: 12, marginBottom: 8 }}>
            World seed
          </div>
          <div
            style={{
              overflow: "hidden",
              textOverflow: "ellipsis",
              color: "#86a8cf",
              fontSize: 11,
              padding: "7px 9px",
              background: "rgba(0,0,0,.25)",
              borderRadius: 5,
            }}
            title={seed}
          >
            {seed}
          </div>
          <div style={{ display: "flex", gap: 7, marginTop: 8 }}>
            <button onClick={onShare} style={smallButton(style)}>
              Share
            </button>
            <button onClick={onNewWorld} style={smallButton(style)}>
              New world
            </button>
          </div>
        </section>

        <section style={{ ...panel, padding: 12 }}>
          <div style={{ color: "#fff", fontSize: 12 }}>Course sync</div>
          <div
            style={{
              color: "#788ca7",
              fontSize: 10,
              lineHeight: 1.5,
              margin: 6,
            }}
          >
            Local progress always works. Add a pilot name to mirror completions
            into the Kaivos course.
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              onPilot(pilot);
            }}
            style={{ display: "flex", gap: 7 }}
          >
            <input
              aria-label="Pilot name"
              value={pilot}
              maxLength={32}
              onChange={(event) => setPilot(event.target.value)}
              placeholder="pilot name"
              style={{
                minWidth: 0,
                flex: 1,
                borderRadius: 6,
                border: "1px solid #334766",
                background: "#071226",
                color: "#fff",
                padding: "8px 9px",
                font: "inherit",
                fontSize: 11,
              }}
            />
            <button type="submit" style={smallButton(style)}>
              {pilot ? "Sync" : "Local"}
            </button>
          </form>
          <div
            style={{ marginTop: 8, color: syncColor(syncState), fontSize: 10 }}
          >
            {syncLabel(syncState)}
            {username && syncState !== "off" ? ` · ${username}` : ""}
          </div>
        </section>
      </aside>
    </div>
  );
}

function smallButton(style: StyleDef): React.CSSProperties {
  return {
    flex: 1,
    borderRadius: 6,
    border: `1px solid ${style.accent}77`,
    background: "rgba(18,38,68,.72)",
    color: style.accent,
    padding: "7px 10px",
    font: "inherit",
    fontSize: 11,
    cursor: "pointer",
  };
}

function syncLabel(state: SyncState): string {
  switch (state) {
    case "syncing":
      return "Syncing…";
    case "synced":
      return "Course synced";
    case "offline":
      return "Offline — local progress is safe";
    default:
      return "Local-only";
  }
}

function syncColor(state: SyncState): string {
  return state === "synced"
    ? "#66ffbb"
    : state === "offline"
      ? "#ffbb66"
      : "#8195ad";
}
