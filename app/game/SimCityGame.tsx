"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import {
  mergeWorldPacket,
  parseWorldPacket,
  simCityToWorld,
  WORLD_PACKET_KEY,
} from "./cityWorld";
import { COST, GH, GW, LABELS, Logistics, type Tool } from "./Logistics";

const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";
const TOP = 104; // mode switcher + HUD
const BOTTOM = 84; // toolbar
const BASE_MS = 160;

const TOOLS: Array<{ id: Tool; label: string; color: string }> = [
  { id: "road", label: "ROAD", color: "#8a93a3" },
  { id: "R", label: "HOMES", color: "#4cc38a" },
  { id: "C", label: "SHOPS", color: "#4aa3ff" },
  { id: "I", label: "FACTORY", color: "#f5c542" },
  { id: "bulldoze", label: "DOZE", color: "#ff6b6b" },
];
const ZONE: Record<number, string> = {
  2: "#4cc38a",
  3: "#4aa3ff",
  4: "#f5c542",
};

const heatColor = (h: number) =>
  h < 0.03
    ? "#5b6370"
    : `hsl(${Math.round(130 * (1 - Math.min(1, h * 1.6)))},70%,45%)`;

const pill = (on: boolean) => ({
  border: 0,
  borderRadius: 6,
  padding: "7px 10px",
  background: on ? "#76b900" : "rgba(255,255,255,.08)",
  color: on ? "#fff" : "#b9d889",
  font: `700 11px ${MONO}`,
  cursor: "pointer",
});

export default function LogisticsGame() {
  const simRef = useRef<Logistics | null>(null);
  if (!simRef.current) simRef.current = new Logistics();
  const sim = simRef.current;

  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const geo = useRef({ ts: 10, ox: 0, oy: 0, dpr: 1 });
  const lastTick = useRef(0);
  const tickMs = useRef(BASE_MS);
  const lastCell = useRef(-1);

  const [tool, setTool] = useState<Tool>("road");
  const [speed, setSpeed] = useState(1);
  const [heat, setHeat] = useState(true);
  const [msg, setMsg] = useState("");
  const [hud, setHud] = useState({
    cash: 0,
    delivered: 0,
    rate: 0,
    lost: 0,
    trucks: 0,
    R: 0,
    C: 0,
    I: 0,
  });
  const heatRef = useRef(heat);
  heatRef.current = heat;

  useEffect(() => {
    if (!speed) return;
    tickMs.current = BASE_MS / speed;
    lastTick.current = performance.now();
    const id = window.setInterval(() => {
      sim.step();
      lastTick.current = performance.now();
    }, tickMs.current);
    return () => window.clearInterval(id);
  }, [speed, sim]);

  useEffect(() => {
    const read = () =>
      setHud({
        cash: Math.round(sim.cash),
        delivered: sim.delivered,
        rate: sim.rate,
        lost: sim.lost,
        trucks: sim.trucks.length,
        R: sim.demand.R,
        C: sim.demand.C,
        I: sim.demand.I,
      });
    read();
    const id = window.setInterval(read, 250);
    return () => window.clearInterval(id);
  }, [sim]);

  useEffect(() => {
    const c = cv.current;
    const w = wrap.current;
    if (!c || !w) return;
    let raf = 0;

    const fit = () => {
      const r = w.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      c.width = Math.floor(r.width * dpr);
      c.height = Math.floor(r.height * dpr);
      c.style.width = `${r.width}px`;
      c.style.height = `${r.height}px`;
      const ts = Math.max(
        6,
        Math.floor(Math.min(r.width / GW, (r.height - TOP - BOTTOM) / GH)),
      );
      geo.current = {
        ts,
        ox: Math.floor((r.width - GW * ts) / 2),
        oy: TOP + Math.floor((r.height - TOP - BOTTOM - GH * ts) / 2),
        dpr,
      };
    };

    const draw = () => {
      const ctx = c.getContext("2d");
      if (ctx) {
        const { ts, ox, oy, dpr } = geo.current;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = "#0b1220";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = "#101a2c";
        ctx.fillRect(ox, oy, GW * ts, GH * ts);

        for (let i = 0; i < GW * GH; i++) {
          const k = sim.tiles[i];
          if (!k) continue;
          const x = ox + (i % GW) * ts;
          const y = oy + Math.floor(i / GW) * ts;
          if (k === 1) {
            ctx.fillStyle = heatRef.current
              ? heatColor(sim.heat[i])
              : "#5b6370";
            ctx.fillRect(x + 1, y + 1, ts - 2, ts - 2);
            continue;
          }
          const L = sim.level[i];
          ctx.globalAlpha = L ? 0.3 + 0.2 * L : 0.15;
          ctx.fillStyle = ZONE[k];
          ctx.fillRect(x, y, ts, ts);
          ctx.globalAlpha = 1;
          if (L) {
            const bh = Math.max(2, ts * 0.28 * L);
            ctx.fillRect(x + ts * 0.2, y + ts - bh - 1, ts * 0.6, bh);
          }
          const cap = (k === 3 ? 5 : 6) * Math.max(1, L);
          const fill = k >= 3 ? sim.stock[i] / cap : 0;
          if (fill > 0) {
            ctx.fillStyle = k === 3 ? "#ff6b6b" : "#ffd966";
            ctx.fillRect(x, y, ts * Math.min(1, fill), 2);
          }
        }

        const a = Math.min(
          1,
          (performance.now() - lastTick.current) / tickMs.current,
        );
        ctx.fillStyle = "#fff";
        for (const tr of sim.trucks) {
          const cur = tr.path[tr.i];
          const prev = tr.i > 0 ? tr.path[tr.i - 1] : cur;
          const cx = cur % GW;
          const cy = Math.floor(cur / GW);
          const px = prev % GW;
          const py = Math.floor(prev / GW);
          const x = ox + (px + (cx - px) * a + 0.5) * ts;
          const y = oy + (py + (cy - py) * a + 0.5) * ts;
          ctx.fillRect(x - ts * 0.18, y - ts * 0.18, ts * 0.36, ts * 0.36);
        }

        ctx.fillStyle = "rgba(255,255,255,.7)";
        ctx.font = `700 ${Math.max(8, Math.floor(ts * 0.8))}px ${MONO}`;
        for (const l of LABELS) ctx.fillText(l.t, ox + l.x * ts, oy + l.y * ts);
      }
      raf = requestAnimationFrame(draw);
    };

    fit();
    window.addEventListener("resize", fit);
    raf = requestAnimationFrame(draw);
    return () => {
      window.removeEventListener("resize", fit);
      cancelAnimationFrame(raf);
    };
  }, [sim]);

  const flash = (m: string) => {
    setMsg(m);
    window.setTimeout(() => setMsg(""), 1500);
  };

  const cellAt = (e: ReactPointerEvent) => {
    const r = cv.current?.getBoundingClientRect();
    if (!r) return -1;
    const { ts, ox, oy } = geo.current;
    const x = Math.floor((e.clientX - r.left - ox) / ts);
    const y = Math.floor((e.clientY - r.top - oy) / ts);
    return x < 0 || y < 0 || x >= GW || y >= GH ? -1 : y * GW + x;
  };

  // Walk a straight line from the last cell so fast drags don't leave road gaps.
  const paint = (e: ReactPointerEvent) => {
    const i = cellAt(e);
    if (i < 0 || i === lastCell.current) return;
    const from = lastCell.current < 0 ? i : lastCell.current;
    lastCell.current = i;
    const x0 = from % GW;
    const y0 = Math.floor(from / GW);
    const x1 = i % GW;
    const y1 = Math.floor(i / GW);
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let s = 0; s <= n; s++) {
      const err = sim.build(
        tool,
        Math.round(x0 + ((x1 - x0) * s) / n),
        Math.round(y0 + ((y1 - y0) * s) / n),
      );
      if (err) {
        flash(err);
        break;
      }
    }
  };

  const saveWorld = () => {
    try {
      const current = parseWorldPacket(
        window.localStorage.getItem(WORLD_PACKET_KEY),
      );
      const packet = mergeWorldPacket(current, { city: simCityToWorld(sim) });
      window.localStorage.setItem(WORLD_PACKET_KEY, JSON.stringify(packet));
    } catch {
      flash("Could not save the local world packet");
    }
  };

  const bar = (v: number, color: string, label: string) => (
    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
      <span style={{ color, font: `700 10px ${MONO}` }}>{label}</span>
      <div
        style={{
          width: 38,
          height: 6,
          background: "rgba(255,255,255,.12)",
          borderRadius: 3,
        }}
      >
        <div
          style={{
            width: `${((v + 1) / 2) * 100}%`,
            height: "100%",
            background: color,
            borderRadius: 3,
          }}
        />
      </div>
    </div>
  );

  return (
    <div
      ref={wrap}
      style={{ position: "absolute", inset: 0, background: "#0b1220" }}
    >
      <canvas
        ref={cv}
        style={{ display: "block", touchAction: "none" }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          lastCell.current = -1;
          paint(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons & 1) paint(e);
        }}
        onPointerUp={() => {
          lastCell.current = -1;
        }}
      />

      <div
        style={{
          position: "absolute",
          top: 58,
          left: 14,
          right: 14,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 10,
          color: "#e8f2d4",
          font: `700 12px ${MONO}`,
          pointerEvents: "none",
        }}
      >
        <span
          style={{ color: hud.cash < 0 ? "#ff6b6b" : "#76b900", fontSize: 15 }}
        >
          €{hud.cash.toLocaleString("en-US")}
        </span>
        <span>{hud.delivered} delivered</span>
        <span>{hud.rate}/100t</span>
        <span>{hud.trucks} trucks</span>
        {hud.lost > 0 && (
          <span style={{ color: "#ff6b6b" }}>{hud.lost} lost</span>
        )}
        <div style={{ display: "flex", gap: 8 }}>
          {bar(hud.R, "#4cc38a", "R")}
          {bar(hud.C, "#4aa3ff", "C")}
          {bar(hud.I, "#f5c542", "I")}
        </div>
        <div style={{ display: "flex", gap: 5, pointerEvents: "auto" }}>
          <button
            type="button"
            style={pill(speed === 0)}
            onClick={() => setSpeed(0)}
          >
            ⏸
          </button>
          <button
            type="button"
            style={pill(speed === 1)}
            onClick={() => setSpeed(1)}
          >
            ▶
          </button>
          <button
            type="button"
            style={pill(speed === 3)}
            onClick={() => setSpeed(3)}
          >
            ⏩
          </button>
          <button
            type="button"
            style={pill(heat)}
            onClick={() => setHeat(!heat)}
          >
            JAM MAP
          </button>
          <Link
            href="/game?mode=3d"
            onClick={saveWorld}
            title="Save this city locally and drive its roads in Engine3D"
            style={{
              ...pill(true),
              background: "#46e0ff",
              color: "#06121e",
              pointerEvents: "auto",
              textDecoration: "none",
            }}
          >
            PLAY IN 3D →
          </Link>
        </div>
      </div>

      {(msg || hud.delivered === 0) && (
        <div
          style={{
            position: "absolute",
            left: 14,
            right: 14,
            bottom: BOTTOM + 8,
            textAlign: "center",
            color: msg ? "#ff6b6b" : "#b9d889",
            font: `700 12px ${MONO}`,
            pointerEvents: "none",
          }}
        >
          {msg ||
            "Link HAFEN (amber) to ALTSTADT (blue) with roads. Crates in, cash out — then PLAY IN 3D to drive your city."}
        </div>
      )}

      <div
        style={{
          position: "absolute",
          left: 14,
          right: 14,
          bottom: 14,
          display: "flex",
          gap: 6,
          padding: 6,
          border: "1px solid rgba(118,185,0,.4)",
          borderRadius: 9,
          background: "rgba(5,9,16,.88)",
        }}
      >
        {TOOLS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={tool === t.id}
            onClick={() => setTool(t.id)}
            style={{
              flex: 1,
              border: 0,
              borderRadius: 6,
              padding: "9px 2px",
              background: tool === t.id ? t.color : "transparent",
              color: tool === t.id ? "#0b1220" : t.color,
              font: `700 10px ${MONO}`,
              cursor: "pointer",
            }}
          >
            {t.label}
            <br />€{COST[t.id]}
          </button>
        ))}
      </div>
    </div>
  );
}
