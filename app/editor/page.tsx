"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { overview } from "../earth/city";
import { iconOf, KINDS, type Place, SCALE } from "../earth/houses";
import { between, type Change, flat, push } from "../earth/ours";
import type { GameMap, NPC, Position } from "../game/types";
import { adminFetch, askAdminCode, hasAdminCode } from "../lib/admin-fetch";
import styles from "./editor.module.scss";

/** Everybody's city, or the map that lies below it. */
type Whose = "ours" | "base";
type Mode = "select" | "building" | "npc";
interface Plan {
  map: GameMap;
  buildings: Place[];
  npcs: NPC[];
}
interface Finger {
  x: number;
  y: number;
}
const WHOSE = {
  ours: "🌍 Everybody's city",
  base: "🗺️ Original map",
};

/** How large it is on the map. What was built by hand has its own size. */
function sizeOf(b: Place) {
  const [w, h] = b.size
    ? [b.size[0] / SCALE, b.size[2] / SCALE]
    : [b.width, b.height];
  return (b.turn ?? 0) % 2 ? { w: h, h: w } : { w, h };
}
const post = (url: string, what: unknown) =>
  fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(what),
  }).then((res) => {
    if (!res.ok) throw new Error(String(res.status));
  });
const get = (url: string) =>
  fetch(url, { cache: "no-store" }).then((res) => {
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  });

export default function MapEditorPage() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [whose, setWhose] = useState<Whose>("ours");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [past, setPast] = useState<Plan[]>([]);
  const [mode, setMode] = useState<Mode>("select");
  const [kind, setKind] = useState("house");
  const [picked, setPicked] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("Loading…");
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState({ x: 0, y: 0, zoom: 0 });
  /** What the database has: to see what is new, and what to send. */
  const kept = useRef<{ plan: Plan; rev: number } | null>(null);

  const load = useCallback(async (from: Whose) => {
    setPlan(null);
    setPicked(null);
    setPast([]);
    setStatus("Loading…");
    try {
      let next: Plan;
      let rev = 0;
      if (from === "ours") {
        const all = await overview();
        rev = all.rev;
        next = {
          map: all.city.map,
          buildings: all.city.buildings,
          npcs: all.city.npcs,
        };
      } else {
        const [map, buildings, npcs] = await Promise.all([
          get("/api/game/map"),
          get("/api/game/buildings"),
          get("/api/game/npcs"),
        ]);
        next = { map, buildings, npcs };
      }
      kept.current = { plan: next, rev };
      setPlan(next);
      setStatus(
        from === "ours"
          ? "This is what everybody sees in the game."
          : "The map below everybody's city. What you save here changes it for everybody.",
      );
    } catch (error) {
      console.error("Error loading data:", error);
      setStatus("The database doesn't answer. Try again.");
    }
  }, []);
  useEffect(() => void load(whose), [load, whose]);

  const news = useMemo(() => {
    const old = kept.current?.plan;
    if (!plan || !old) return { things: [] as Change[], people: false };
    return {
      things:
        plan.buildings === old.buildings
          ? []
          : between(
              flat(old.buildings, old.map.roads),
              flat(plan.buildings, plan.map.roads),
            ),
      people: JSON.stringify(plan.npcs) !== JSON.stringify(old.npcs),
    };
    // status: after saving, the same plan is nothing new any more.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, status]);
  const texts =
    whose === "base" &&
    !!plan &&
    JSON.stringify(plan.buildings) !==
      JSON.stringify(kept.current?.plan.buildings);
  const open = news.things.length + Number(news.people) || Number(texts);

  // Nobody loses an evening's work to a wrong tap on "back".
  useEffect(() => {
    if (!open) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stay);
    return () => window.removeEventListener("beforeunload", stay);
  }, [open]);

  // ── The picture ───────────────────────────────────────────────────────────

  useEffect(() => {
    const box = canvas.current?.parentElement;
    if (!box) return;
    const eye = new ResizeObserver(() =>
      setSize({ w: box.clientWidth, h: box.clientHeight }),
    );
    eye.observe(box);
    return () => eye.disconnect();
  }, []);
  const map = plan?.map;
  /** All of the map, as large as it goes. */
  const whole = useCallback(() => {
    if (!map || !size.w) return;
    const zoom = Math.min(size.w / map.width, size.h / map.height) * 0.96;
    setView({
      zoom,
      x: (size.w - map.width * zoom) / 2,
      y: (size.h - map.height * zoom) / 2,
    });
  }, [map, size]);
  const placed = useRef("");
  useEffect(() => {
    if (!map || !size.w) return;
    const now = `${map.width} ${size.w > size.h}`;
    if (placed.current !== now) whole();
    placed.current = now;
  }, [map, size, whole]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size.w) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    el.width = Math.round(size.w * dpr);
    el.height = Math.round(size.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#14161c";
    ctx.fillRect(0, 0, size.w, size.h);
    if (!plan || !view.zoom) return;
    const { map, buildings, npcs } = plan;
    ctx.translate(view.x, view.y);
    ctx.scale(view.zoom, view.zoom);
    /** So many units of the map are one pixel. */
    const px = 1 / view.zoom;
    const label = (text: string, x: number, y: number) => {
      ctx.font = `600 ${11 * px}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.lineWidth = 3 * px;
      ctx.strokeStyle = "rgba(10, 14, 12, 0.75)";
      ctx.strokeText(text, x, y);
      ctx.fillStyle = "#fff";
      ctx.fillText(text, x, y);
    };

    ctx.fillStyle = "#23462f";
    ctx.fillRect(0, 0, map.width, map.height);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
    ctx.lineWidth = px;
    ctx.beginPath();
    for (let x = 0; x <= map.width; x += 100) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, map.height);
    }
    for (let y = 0; y <= map.height; y += 100) {
      ctx.moveTo(0, y);
      ctx.lineTo(map.width, y);
    }
    ctx.stroke();

    map.zones?.forEach(({ bounds: b, color, name }) => {
      ctx.fillStyle = `${color}33`;
      ctx.fillRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
      ctx.strokeStyle = `${color}aa`;
      ctx.lineWidth = 1.5 * px;
      ctx.strokeRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
      ctx.globalAlpha = 0.7;
      label(name, (b.minX + b.maxX) / 2, b.minY + 18 * px);
      ctx.globalAlpha = 1;
    });
    map.roads?.forEach((road) => {
      if (!road.points.length) return;
      ctx.strokeStyle = road.type === "autobahn" ? "#4b515c" : "#6d7480";
      ctx.lineWidth = road.width;
      ctx.lineCap = ctx.lineJoin = "round";
      ctx.beginPath();
      road.points.forEach((p, i) =>
        i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y),
      );
      ctx.stroke();
    });
    const frame = (x: number, y: number, w: number, h: number) => {
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2.5 * px;
      ctx.strokeRect(x - 3 * px, y - 3 * px, w + 6 * px, h + 6 * px);
    };
    buildings.forEach((b) => {
      const { w, h } = sizeOf(b);
      const [x, y] = [b.position.x - w / 2, b.position.y - h / 2];
      ctx.fillStyle = b.color || "#4a5568";
      ctx.beginPath();
      if (b.type === "tree") ctx.arc(x + w / 2, y + h / 2, w / 2, 0, 7);
      else ctx.roundRect(x, y, w, h, 4);
      ctx.fill();
      if (picked === b.id) frame(x, y, w, h);
      const icon = Math.min(w, h) * 0.6;
      if (icon * view.zoom > 9 && b.type !== "tree") {
        ctx.font = `${icon}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(iconOf(b), b.position.x, b.position.y);
        ctx.textBaseline = "alphabetic";
      }
      if (b.name && (picked === b.id || view.zoom > 0.3))
        label(b.name, b.position.x, y - 5 * px);
    });
    npcs.forEach((n) => {
      const { x, y } = n.position;
      const r = Math.max(12, 7 * px);
      ctx.fillStyle = n.color || "#f6e05e";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fill();
      if (picked === n.id) frame(x - r, y - r, r * 2, r * 2);
      if (picked === n.id || view.zoom > 0.45) label(n.name, x, y - r - 4 * px);
    });
    const { x, y } = map.spawnPosition;
    ctx.fillStyle = "#4cd07d";
    ctx.beginPath();
    ctx.arc(x, y, Math.max(14, 8 * px), 0, 7);
    ctx.fill();
    label("Start", x, y + 4 * px);
  }, [plan, picked, view, size]);

  // ── Fingers, and the mouse ────────────────────────────────────────────────

  const fingers = useRef(new Map<number, Finger>());
  const doing = useRef<{
    what: "tap" | "move" | "pan";
    x: number;
    y: number;
    id: string | null;
    /** From where you took hold to the middle of it. */
    grip: Position;
  } | null>(null);

  const at = (e: { clientX: number; clientY: number }) => {
    const box = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const onMap = (p: Finger): Position => ({
    x: (p.x - view.x) / view.zoom,
    y: (p.y - view.y) / view.zoom,
  });
  /** What lies under your finger. A finger is thicker than a small house. */
  function find(p: Position, thick: number) {
    if (!plan) return null;
    let best: { id: string; far: number; position: Position } | null = null;
    const near = thick / view.zoom;
    const look = (id: string, position: Position, w: number, h: number) => {
      const dx = Math.max(0, Math.abs(p.x - position.x) - w / 2);
      const dy = Math.max(0, Math.abs(p.y - position.y) - h / 2);
      const far = Math.hypot(dx, dy);
      if (far <= near && (!best || far < best.far))
        best = { id, far, position };
    };
    plan.npcs.forEach((n) => look(n.id, n.position, 24, 24));
    plan.buildings.forEach((b) => {
      const { w, h } = sizeOf(b);
      look(b.id, b.position, w, h);
    });
    return best as { id: string; far: number; position: Position } | null;
  }
  const remember = () => plan && setPast((old) => [...old.slice(-40), plan]);
  const change = (f: (old: Plan) => Partial<Plan>) =>
    setPlan((old) => old && { ...old, ...f(old) });
  const alter = (id: string, by: Partial<Place>) =>
    change((old) => ({
      buildings: old.buildings.map((b) => (b.id === id ? { ...b, ...by } : b)),
    }));

  function down(e: React.PointerEvent) {
    canvas.current!.setPointerCapture(e.pointerId);
    const p = at(e);
    fingers.current.set(e.pointerId, p);
    if (fingers.current.size > 1) {
      doing.current = null;
      return;
    }
    const spot = onMap(p);
    const hit = find(spot, e.pointerType === "mouse" ? 2 : 14);
    doing.current = {
      what: "tap",
      ...p,
      id: hit?.id ?? null,
      grip: hit
        ? { x: hit.position.x - spot.x, y: hit.position.y - spot.y }
        : { x: 0, y: 0 },
    };
  }
  function move(e: React.PointerEvent) {
    const was = fingers.current.get(e.pointerId);
    if (!was) return;
    const p = at(e);
    const other = Array.from(fingers.current).find(
      ([id]) => id !== e.pointerId,
    )?.[1];
    fingers.current.set(e.pointerId, p);
    if (other) {
      // Two fingers: closer, further, and along with both of them.
      const by =
        Math.hypot(p.x - other.x, p.y - other.y) /
        Math.max(1, Math.hypot(was.x - other.x, was.y - other.y));
      return nearer(by, (p.x + other.x) / 2, (p.y + other.y) / 2, {
        x: (p.x - was.x) / 2,
        y: (p.y - was.y) / 2,
      });
    }
    const d = doing.current;
    if (!d) return;
    if (d.what === "tap") {
      if (Math.hypot(p.x - d.x, p.y - d.y) < 7) return;
      d.what = d.id ? "move" : "pan";
      if (d.id) {
        remember();
        setPicked(d.id);
      }
    }
    if (d.what === "pan")
      return setView((v) => ({
        ...v,
        x: v.x + p.x - was.x,
        y: v.y + p.y - was.y,
      }));
    const spot = onMap(p);
    const position = {
      x: Math.round(spot.x + d.grip.x),
      y: Math.round(spot.y + d.grip.y),
    };
    change((old) => ({
      buildings: old.buildings.map((b) =>
        b.id === d.id ? { ...b, position } : b,
      ),
      npcs: old.npcs.map((n) => (n.id === d.id ? { ...n, position } : n)),
    }));
  }
  function up(e: React.PointerEvent) {
    fingers.current.delete(e.pointerId);
    const d = doing.current;
    doing.current = null;
    if (!d || d.what !== "tap" || e.type !== "pointerup" || !plan) return;
    if (d.id || mode === "select") return setPicked(d.id);
    const { x, y } = onMap(d);
    const position = { x: Math.round(x), y: Math.round(y) };
    const id = `${mode}-${Date.now()}`;
    remember();
    setPicked(id);
    if (mode === "npc") {
      change((old) => ({
        npcs: [
          ...old.npcs,
          {
            id,
            name: "New person",
            position,
            color: "#f6e05e",
            dialogues: [{ id: "intro", text: "Hello, traveler!" }],
          },
        ],
      }));
      return setStatus("👤 New person. Give them a name below.");
    }
    const k = KINDS.find((o) => o.id === kind)!;
    change((old) => ({
      buildings: [
        ...old.buildings,
        {
          id,
          type: k.type,
          name: k.name,
          description: k.description,
          position,
          width: k.width,
          height: k.height,
          color: k.color,
          interactable: true,
        },
      ],
    }));
    setStatus(`${k.icon} ${k.name} added. Drag it wherever you like.`);
  }
  const nearer = (by: number, x: number, y: number, along = { x: 0, y: 0 }) =>
    setView((v) => {
      const zoom = Math.max(0.05, Math.min(4, v.zoom * by));
      const k = zoom / v.zoom;
      return {
        zoom,
        x: x - (x - v.x) * k + along.x,
        y: y - (y - v.y) * k + along.y,
      };
    });
  // By hand, because the page must not zoom or scroll at the same time.
  useEffect(() => {
    const el = canvas.current;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const box = el!.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey)
        nearer(
          Math.exp(-e.deltaY * 0.004),
          e.clientX - box.left,
          e.clientY - box.top,
        );
      else setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
    };
    el?.addEventListener("wheel", wheel, { passive: false });
    return () => el?.removeEventListener("wheel", wheel);
  }, []);

  // ── Keeping it ────────────────────────────────────────────────────────────

  async function save() {
    const old = kept.current;
    if (!plan || !old || saving) return;
    setSaving(true);
    setStatus("Saving…");
    try {
      let next = plan;
      let { rev } = old;
      if (whose === "ours") {
        for (let i = 0; i < news.things.length; i += 40)
          await push(rev, news.things.slice(i, i + 40));
        if (news.people) await post("/api/game/npcs", plan.npcs);
        // Read it back, so what you see is what is really there.
        const all = await overview();
        rev = all.rev;
        next = { ...plan, map: all.city.map, buildings: all.city.buildings };
      } else {
        await Promise.all([
          post("/api/game/map", plan.map),
          post("/api/game/buildings", plan.buildings),
          post("/api/game/npcs", plan.npcs),
        ]);
      }
      kept.current = { plan: next, rev };
      setPlan(next);
      setStatus(
        `✓ Saved at ${new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })}. ${next.buildings.length} buildings are in the database.`,
      );
    } catch (error) {
      console.error("Error saving:", error);
      setStatus("Not saved. The database didn't answer, try again.");
    }
    setSaving(false);
  }
  async function back(day: string) {
    const what = day
      ? `Everybody's city as it was on the morning of ${day}?`
      : "Everything that players changed is taken off the map. Really?";
    if (!window.confirm(what)) return;
    if (!hasAdminCode() && !askAdminCode()) return;
    const res = await adminFetch("/api/earth/ours", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ day }),
    });
    if (res.ok) return void load("ours");
    setStatus(
      res.status === 401
        ? "That isn't the admin code."
        : res.status === 404
          ? "Nobody changed anything on that day, so there is no copy."
          : "The database didn't answer.",
    );
  }
  const undo = () => {
    const last = past[past.length - 1];
    if (!last) return;
    setPlan(last);
    setPast(past.slice(0, -1));
    setPicked(null);
  };
  const remove = () => {
    if (!picked) return;
    remember();
    change((old) => ({
      buildings: old.buildings.filter((b) => b.id !== picked),
      npcs: old.npcs.filter((n) => n.id !== picked),
    }));
    setPicked(null);
    setStatus("Removed. Undo brings it back.");
  };

  const house = plan?.buildings.find((b) => b.id === picked);
  const person = plan?.npcs.find((n) => n.id === picked);
  const mornings = Array.from({ length: 7 }, (_, i) =>
    new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10),
  );
  const large = (name: "width" | "height", text: string) => (
    <label>
      {text}
      <input
        type="number"
        inputMode="numeric"
        min={20}
        max={600}
        step={5}
        value={Math.round(sizeOf(house!)[name === "width" ? "w" : "h"])}
        disabled={house!.type === "piece" || house!.type === "tree"}
        onChange={(e) => {
          const n = parseInt(e.target.value);
          if (!n) return;
          const now = sizeOf(house!);
          // A new size means a new house. The old one lost its shape anyway.
          alter(house!.id, {
            width: Math.round(now.w),
            height: Math.round(now.h),
            size: undefined,
            cells: undefined,
            turn: undefined,
            [name]: n,
          });
        }}
      />
    </label>
  );

  return (
    <main className={styles.editor}>
      <div className={styles.map}>
        <canvas
          ref={canvas}
          data-adds={mode !== "select" || undefined}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          aria-label="The map. Drag things to move them, drag the ground to move the map."
        />
        <div className={styles.zoom} role="group" aria-label="Zoom">
          <button
            type="button"
            aria-label="Closer"
            onClick={() => nearer(1.4, size.w / 2, size.h / 2)}
          >
            ＋
          </button>
          <button
            type="button"
            aria-label="Further away"
            onClick={() => nearer(1 / 1.4, size.w / 2, size.h / 2)}
          >
            －
          </button>
          <button type="button" aria-label="The whole map" onClick={whole}>
            ⛶
          </button>
        </div>
        {plan && (
          <p className={styles.stats}>
            🏠 {plan.buildings.length} 👤 {plan.npcs.length} 🛣️{" "}
            {plan.map.roads?.length ?? 0}
          </p>
        )}
      </div>

      <div className={styles.tools}>
        <header>
          <h1>Map Editor</h1>
          <a href="/game?mode=earth&at=city">▶ See it in 3D</a>
        </header>
        <div className={styles.pick} role="group" aria-label="Which map">
          {(["ours", "base"] as const).map((w) => (
            <button
              key={w}
              type="button"
              aria-pressed={whose === w}
              onClick={() => {
                if (whose === w) return;
                if (open && !window.confirm("Leave without saving?")) return;
                setWhose(w);
              }}
            >
              {WHOSE[w]}
            </button>
          ))}
        </div>

        <div className={styles.keep}>
          <button
            type="button"
            className={styles.save}
            onClick={() => void save()}
            disabled={saving || !open}
          >
            {saving
              ? "Saving…"
              : open
                ? `Save ${open === 1 ? "1 change" : `${open} changes`}`
                : "Everything is saved"}
          </button>
          <button type="button" onClick={undo} disabled={!past.length}>
            ↩ Undo
          </button>
        </div>
        <p className={styles.status} role="status">
          {status}
        </p>

        <div className={styles.pick} role="group" aria-label="What to do">
          {(
            [
              ["select", "👆 Move"],
              ["building", "🏢 Add building"],
              ["npc", "👤 Add person"],
            ] as const
          ).map(([m, name]) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
            >
              {name}
            </button>
          ))}
        </div>
        {mode === "building" && (
          <div className={styles.kinds} role="group" aria-label="Building type">
            {KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                aria-pressed={kind === k.id}
                onClick={() => setKind(k.id)}
              >
                <span aria-hidden="true">{k.icon}</span>
                {k.name.replace(" Transformer Factory", "")}
              </button>
            ))}
          </div>
        )}

        {(house || person) && (
          <section className={styles.thing}>
            <label data-wide="">
              Name
              <input
                type="text"
                value={house?.name ?? person?.name ?? ""}
                disabled={!!house && whose === "ours"}
                onChange={(e) => {
                  const name = e.target.value;
                  if (house) alter(house.id, { name });
                  else
                    change((old) => ({
                      npcs: old.npcs.map((n) =>
                        n.id === picked ? { ...n, name } : n,
                      ),
                    }));
                }}
              />
            </label>
            {house && (
              <>
                {whose === "base" && (
                  <label data-wide="">
                    Description
                    <textarea
                      value={house.description || ""}
                      onChange={(e) =>
                        alter(house.id, { description: e.target.value })
                      }
                    />
                  </label>
                )}
                {large("width", "Width")}
                {large("height", "Depth")}
                <label>
                  Colour
                  <input
                    type="color"
                    value={house.color || "#718096"}
                    onChange={(e) => alter(house.id, { color: e.target.value })}
                  />
                </label>
              </>
            )}
            <button type="button" className={styles.remove} onClick={remove}>
              🗑️ Remove
            </button>
            {house && whose === "ours" && (
              <small>
                Names are written in the original map, so strangers can&apos;t
                write on the walls.
              </small>
            )}
          </section>
        )}

        <details>
          <summary>How it works</summary>
          <ul>
            <li>Drag a building or a person to move it.</li>
            <li>Drag the ground to move the map, two fingers to zoom.</li>
            <li>With “Add”, tap where it should stand.</li>
            <li>With a mouse: scroll to move, Ctrl and scroll to zoom.</li>
          </ul>
        </details>
        {whose === "ours" && (
          <details>
            <summary>If somebody breaks it</summary>
            <p>
              The original map stays as it is. Every morning a copy of
              everybody&apos;s city is kept for a month. Going back needs the
              admin code.
            </p>
            <div className={styles.days}>
              {mornings.map((day) => (
                <button key={day} type="button" onClick={() => void back(day)}>
                  {day.slice(5)}
                </button>
              ))}
              <button type="button" onClick={() => void back("")}>
                Only the original
              </button>
            </div>
          </details>
        )}
      </div>
    </main>
  );
}
