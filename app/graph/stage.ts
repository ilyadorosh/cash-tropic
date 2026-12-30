import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type SimulationNodeDatum,
} from "d3-force";
import { nameOf, type Say, scene, type Step, type World } from "./model";

/** Six kinds get a colour, in the order they arrive. The rest are grey. */
const HUES = {
  light: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17"],
  dark: ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23"],
};
const REST = "#8b8f94";

interface Dot extends SimulationNodeDatum {
  id: string;
  x: number;
  y: number;
  /** Where on the shelf, as an angle. */
  angle: number;
  shelved: boolean;
  links: number;
}

export interface Look {
  ink: string;
  soft: string;
  ground: string;
  accent: string;
  font: string;
  dark: boolean;
}
export const hueOf = (kinds: string[], kind: string, dark: boolean) =>
  (dark ? HUES.dark : HUES.light)[kinds.indexOf(kind)] ?? REST;

export interface Hooks {
  onSelect(id: string | null): void;
  onStep(step: Step): void;
  /** A line was pulled from one thing to another, or into the open. */
  onLine(from: string, to: string | null, x: number, y: number): void;
  /** Is this place on the screen the bin? */
  isBin(x: number, y: number): boolean;
  onOverBin(over: boolean): void;
}

export function createStage(canvas: HTMLCanvasElement, hooks: Hooks) {
  const g = canvas.getContext("2d")!;
  const dots = new Map<string, Dot>();
  const pics = new Map<string, HTMLImageElement>();
  const measure = matchMedia("(prefers-reduced-motion: reduce)");
  let world: World | null = null;
  let kinds: string[] = [];
  let links: Say[] = [];
  let look: Look;
  let w = 0;
  let h = 0;
  let rx = 1;
  let ry = 1;
  /** How much room everybody has. */
  let room = 1;
  let selected: string | null = null;
  let hover: string | null = null;
  let drag: { id: string; x: number; y: number; moved: boolean } | null = null;
  let line: { from: string; x: number; y: number } | null = null;
  let frame = 0;
  let last = 0;
  let settle = 0;

  const sim = forceSimulation<Dot>([])
    .stop()
    .alphaDecay(0.045)
    .velocityDecay(0.34);
  const pull = forceLink<Dot, { source: string | Dot; target: string | Dot }>(
    [],
  ).id((d) => d.id);
  const push = forceManyBody<Dot>();
  const apart = forceCollide<Dot>();
  const across = forceX<Dot>(0);
  sim
    .force("pull", pull)
    .force("push", push)
    .force("apart", apart)
    .force("x", across)
    .force("y", forceY<Dot>(0).strength(0.07));

  const size = (d: Dot) => {
    if (world?.things.get(d.id)?.pic) return 20;
    // In a crowd everybody makes themselves smaller.
    const crowd = Math.min(1, room + 0.15);
    if (d.shelved && !(drag?.moved && drag.id === d.id))
      return Math.max(1.5, Math.min(5, space() * 0.4));
    return Math.max(3, Math.min(13, 6 + Math.sqrt(d.links) * 1.8) * crowd);
  };
  /** How far apart the ones on the shelf stand. */
  const space = () =>
    (Math.PI * (rx + ry)) / Math.max(1, dots.size - sim.nodes().length);
  const shelfAt = (angle: number) => ({
    x: Math.cos(angle) * rx,
    y: Math.sin(angle) * ry,
  });
  /** 1 is on the shelf, less is inside. */
  const reach = (x: number, y: number) => Math.hypot(x / rx, y / ry);

  function fit() {
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const wide = w > 640;
    rx = Math.max(60, w / 2 - (wide ? 150 : 18));
    ry = Math.max(60, h / 2 - (wide ? 122 : 22));
    spread();
    wake(0.5);
  }

  /** The more there are, the closer they stand. Nobody ever has to zoom. */
  function spread() {
    const inside = Array.from(dots.values()).filter((d) => !d.shelved);
    room = Math.max(
      0.22,
      Math.min(
        1.35,
        Math.sqrt((rx * ry * 3.1) / (Math.max(3, inside.length) * 9000)),
      ),
    );
    push.strength(-330 * room * room).distanceMax(420 * room);
    // Somebody with four hundred friends needs a longer arm.
    pull
      .distance((l) => {
        const most = Math.max(
          ...[l.source, l.target].map((d) => (d as Dot).links ?? 0),
        );
        return room * (74 + 11 * Math.sqrt(most));
      })
      .strength(0.35);
    // A wide screen gets a wide graph.
    across.strength(0.07 * Math.min(1, (ry / rx) ** 1.6));
    apart.radius((d) => size(d) + 13 * room);
    world?.pins.forEach((at, id) => {
      const d = dots.get(id);
      if (d && !d.shelved) {
        d.fx = at.x * rx;
        d.fy = at.y * ry;
      }
    });
  }

  function show(next: World) {
    world = next;
    const s = scene(next);
    links = s.links;
    kinds = [];
    next.things.forEach((t) => {
      if (!kinds.includes(t.kind)) kinds.push(t.kind);
      if (t.pic && !pics.has(t.pic)) {
        const img = new Image();
        img.onload = () => wake();
        img.src = t.pic;
        pics.set(t.pic, img);
      }
    });
    const here = new Set([...Array.from(s.graphed), ...s.shelf]);
    dots.forEach((_, id) => here.has(id) || dots.delete(id));
    const degree = new Map<string, number>();
    links.forEach((t) =>
      [t.s, t.o].forEach((id) => degree.set(id, (degree.get(id) ?? 0) + 1)),
    );
    const put = (id: string, shelved: boolean, angle: number) => {
      let d = dots.get(id);
      if (!d) {
        // Newcomers start beside somebody they know.
        const friend = links.find((t) => t.s === id || t.o === id);
        const by = friend && dots.get(friend.s === id ? friend.o : friend.s);
        const at = shelved ? shelfAt(angle) : (by ?? { x: 0, y: 0 });
        d = {
          id,
          x: at.x + (shelved ? 0 : Math.random() * 20 - 10),
          y: at.y + (shelved ? 0 : Math.random() * 20 - 10),
          angle,
          shelved,
          links: 0,
        };
        dots.set(id, d);
      }
      Object.assign(d, { angle, shelved, links: degree.get(id) ?? 0 });
      if (!drag?.moved || drag.id !== id) d.fx = d.fy = null;
    };
    s.graphed.forEach((id) => put(id, false, 0));
    s.shelf.forEach((id, i) =>
      put(id, true, -Math.PI / 2 + ((i + 0.5) / s.shelf.length) * Math.PI * 2),
    );
    sim.nodes(Array.from(dots.values()).filter((d) => !d.shelved));
    pull.links(
      links
        .filter((t) => t.s !== t.o)
        .map((t) => ({ source: t.s, target: t.o })),
    );
    if (selected && !dots.has(selected)) selected = null;
    spread();
    wake(0.7);
    if (measure.matches) while (sim.alpha() > 0.02) step(1 / 60);
  }

  function step(dt: number) {
    if (sim.alpha() > 0.01) {
      sim.tick();
      sim.nodes().forEach((d) => {
        // The shelf is a wall, too.
        const r = reach(d.x, d.y);
        if (r > 0.86 && d.fx == null) {
          d.x *= 0.86 / r;
          d.y *= 0.86 / r;
        }
      });
    }
    let moving = false;
    const near = measure.matches ? 1 : 1 - Math.exp(-dt / 0.07);
    dots.forEach((d) => {
      if (!d.shelved || (drag?.moved && drag.id === d.id)) return;
      const to = shelfAt(d.angle);
      d.x += (to.x - d.x) * near;
      d.y += (to.y - d.y) * near;
      if (Math.abs(to.x - d.x) + Math.abs(to.y - d.y) > 0.3) moving = true;
    });
    return moving;
  }

  function wake(alpha = 0) {
    if (alpha) sim.alpha(Math.max(alpha, sim.alpha()));
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(beat);
  }
  function beat(now: number) {
    // The same pace on every screen, and never a jump after a pause.
    settle += Math.min(0.05, (now - last) / 1000);
    last = now;
    let moving = false;
    for (; settle >= 1 / 60; settle -= 1 / 60) moving = step(1 / 60) || moving;
    draw();
    frame = 0;
    if (moving || sim.alpha() > 0.01 || drag || line)
      frame = requestAnimationFrame(beat);
  }

  const short = (s: string, n: number) =>
    s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;

  /** Shortened until it fits, by width and not by letters. */
  function within(label: string, room: number) {
    const wide = g.measureText(label).width;
    if (wide <= room) return label;
    return short(
      label,
      Math.max(2, Math.floor((label.length * (room - 8)) / wide)),
    );
  }

  function draw() {
    if (!world || !look) return;
    g.clearRect(0, 0, w, h);
    g.save();
    g.translate(w / 2, h / 2);
    const focus = drag?.id ?? hover ?? selected;
    const near = new Set<string>();
    if (focus) {
      near.add(focus);
      links.forEach((t) => {
        if (t.s === focus) near.add(t.o);
        if (t.o === focus) near.add(t.s);
      });
    }
    const calm = (id: string) =>
      !focus || dots.get(focus)?.shelved || near.has(id);

    // The shelf.
    g.strokeStyle = look.soft;
    g.globalAlpha = 0.35;
    g.lineWidth = 1;
    g.beginPath();
    g.ellipse(0, 0, rx, ry, 0, 0, 7);
    g.stroke();
    g.globalAlpha = 1;

    g.lineCap = "round";
    const told: Array<[string, number, number]> = [];
    links.forEach((t) => {
      const a = dots.get(t.s);
      const b = dots.get(t.o);
      if (!a || !b || a === b) return;
      const lit = focus && (t.s === focus || t.o === focus);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const ex = b.x - (dx / len) * (size(b) + 4);
      const ey = b.y - (dy / len) * (size(b) + 4);
      g.strokeStyle = g.fillStyle = lit ? look.accent : look.soft;
      g.globalAlpha = lit ? 1 : focus && !dots.get(focus)?.shelved ? 0.16 : 0.5;
      g.lineWidth = lit ? 2 : 1.2;
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(ex, ey);
      g.stroke();
      const turn = Math.atan2(dy, dx);
      g.beginPath();
      g.moveTo(ex, ey);
      g.lineTo(ex - Math.cos(turn - 0.45) * 7, ey - Math.sin(turn - 0.45) * 7);
      g.lineTo(ex - Math.cos(turn + 0.45) * 7, ey - Math.sin(turn + 0.45) * 7);
      g.fill();
      if (lit || links.length <= 9) {
        // Nearer to the far end, where the words don't crowd each other.
        const far = !lit ? 0.5 : t.s === focus ? 0.6 : 0.4;
        told.push([nameOf(t.p), a.x + dx * far, a.y + dy * far]);
      }
    });
    g.globalAlpha = 1;

    if (line) {
      const a = dots.get(line.from);
      if (a) {
        g.strokeStyle = look.accent;
        g.lineWidth = 2;
        g.setLineDash([6, 5]);
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(line.x, line.y);
        g.stroke();
        g.setLineDash([]);
      }
    }

    dots.forEach((d) => {
      const t = world!.things.get(d.id)!;
      const r = size(d) + (d.id === hover ? 2 : 0);
      g.globalAlpha = calm(d.id) ? 1 : 0.28;
      // Not on a full shelf, where it would paint over the neighbours.
      if (!d.shelved || space() > 9) {
        g.fillStyle = look.ground;
        g.beginPath();
        g.arc(d.x, d.y, r + 2, 0, 7);
        g.fill();
      }
      const img = t.pic && pics.get(t.pic);
      g.fillStyle = hueOf(kinds, t.kind, look.dark);
      g.beginPath();
      g.arc(d.x, d.y, r, 0, 7);
      g.fill();
      if (img && img.complete && img.naturalWidth) {
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        g.save();
        g.beginPath();
        g.arc(d.x, d.y, r - 2, 0, 7);
        g.clip();
        g.drawImage(
          img,
          (img.naturalWidth - side) / 2,
          (img.naturalHeight - side) / 2,
          side,
          side,
          d.x - r,
          d.y - r,
          r * 2,
          r * 2,
        );
        g.restore();
      }
      g.strokeStyle = look.ink;
      if (world!.active.has(d.id)) {
        g.lineWidth = 2;
        g.beginPath();
        g.arc(d.x, d.y, r + 3, 0, 7);
        g.stroke();
      }
      if (world!.pins.has(d.id)) {
        g.fillStyle = look.ink;
        g.beginPath();
        g.arc(d.x, d.y, 2.5, 0, 7);
        g.fill();
      }
    });
    g.globalAlpha = 1;
    names(calm, near, focus);

    g.font = `500 13px ${look.font}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    told.forEach(([text, x, y]) => halo(text, x, y, look.accent));

    // The handle to pull a line from.
    const s = selected && dots.get(selected);
    if (s && !s.shelved && !drag?.moved) {
      const at = handle(s);
      g.fillStyle = look.accent;
      g.beginPath();
      g.arc(at.x, at.y, 11, 0, 7);
      g.fill();
      g.strokeStyle = look.ground;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(at.x - 5, at.y);
      g.lineTo(at.x + 5, at.y);
      g.moveTo(at.x, at.y - 5);
      g.lineTo(at.x, at.y + 5);
      g.stroke();
    }
    g.restore();
  }
  const handle = (d: Dot) => ({
    x: d.x + (d.x > rx * 0.7 ? -1 : 1) * (size(d) + 18),
    y: d.y - size(d) - 8,
  });
  /** Words with the ground around them, readable on top of lines. */
  function halo(text: string, x: number, y: number, colour: string) {
    g.strokeStyle = look.ground;
    g.lineWidth = 4;
    g.lineJoin = "round";
    g.strokeText(text, x, y);
    g.fillStyle = colour;
    g.fillText(text, x, y);
  }
  function names(
    calm: (id: string) => boolean,
    near: Set<string>,
    focus: string | null | undefined,
  ) {
    const wide = w > 640;
    // Whoever is active or well connected is named first. A name that would
    // cover another one waits until you point at it.
    const taken: Array<[number, number, number]> = [];
    const free = (x: number, y: number, half: number) =>
      !taken.some(
        ([tx, ty, th]) => Math.abs(tx - x) < th + half && Math.abs(ty - y) < 16,
      );
    const worth = (d: Dot) =>
      (near.has(d.id) ? 1000 : 0) +
      (world!.active.has(d.id) ? 500 : 0) +
      d.links;
    const d = focus ? dots.get(focus) : null;
    if (d) taken.push([d.x, d.y + size(d) + 5, 60]);
    const order = sim
      .nodes()
      .slice()
      .sort((a, b) => worth(b) - worth(a));
    if (wide && space() >= 13) dots.forEach((d) => d.shelved && order.push(d));
    order.forEach((d) => {
      const t = world!.things.get(d.id)!;
      const held = d.id === focus;
      if (d.shelved && !(drag?.moved && drag.id === d.id)) {
        if (held) return;
        g.save();
        g.font = `13px ${look.font}`;
        g.textBaseline = "middle";
        g.fillStyle = look.ink;
        g.globalAlpha = focus && dots.get(focus)?.shelved ? 0.45 : 0.85;
        g.translate(d.x, d.y);
        // As much of the name as there is room before the edge.
        const turn = Math.atan2(d.y * rx, d.x * ry);
        const till = Math.min(
          (w / 2 - Math.abs(d.x)) / Math.max(0.01, Math.abs(Math.cos(turn))),
          (h / 2 - Math.abs(d.y)) / Math.max(0.01, Math.abs(Math.sin(turn))),
        );
        const left = Math.cos(d.angle) < 0;
        g.rotate(turn + (left ? Math.PI : 0));
        g.textAlign = left ? "right" : "left";
        g.fillText(
          within(t.label, Math.min(190, till - 18)),
          left ? -11 : 11,
          0,
        );
        g.restore();
        return;
      }
      if (held) return;
      g.font = `${world!.active.has(d.id) ? 700 : 400} 14px ${look.font}`;
      g.textAlign = "center";
      g.textBaseline = "top";
      g.globalAlpha = calm(d.id) ? 1 : 0.25;
      const label = short(t.label, wide ? 28 : 18);
      const half = g.measureText(label).width / 2 + 3;
      const x = Math.max(half - w / 2, Math.min(w / 2 - half, d.x));
      const y = d.y + size(d) + 5;
      if (!free(x, y, half)) return;
      taken.push([x, y, half]);
      halo(label, x, y, look.ink);
    });
    // The one you point at comes last, on top, and in full.
    if (d) {
      const label = short(world!.things.get(d.id)!.label, 60);
      g.font = `700 16px ${look.font}`;
      const half = g.measureText(label).width / 2 + 8;
      g.textAlign = "center";
      g.textBaseline = "top";
      g.globalAlpha = 1;
      const x = Math.max(half - w / 2, Math.min(w / 2 - half, d.x));
      const below = d.y + size(d) + 24 < h / 2;
      halo(label, x, below ? d.y + size(d) + 5 : d.y - size(d) - 23, look.ink);
    }
  }

  // ── Hands ────────────────────────────────────────────────────────────────
  const point = (e: { clientX: number; clientY: number }) => {
    const box = canvas.getBoundingClientRect();
    return { x: e.clientX - box.left - w / 2, y: e.clientY - box.top - h / 2 };
  };
  function hit(x: number, y: number, far: number, not?: string) {
    let best: string | null = null;
    let least = Infinity;
    dots.forEach((d) => {
      const away = Math.hypot(d.x - x, d.y - y) - size(d);
      if (away < far && away < least && d.id !== not) {
        least = away;
        best = d.id;
      }
    });
    return best;
  }
  const down = (e: PointerEvent) => {
    if (e.button) return;
    const { x, y } = point(e);
    canvas.setPointerCapture(e.pointerId);
    const s = selected && dots.get(selected);
    if (s && !s.shelved) {
      const at = handle(s);
      if (
        Math.hypot(at.x - x, at.y - y) < (e.pointerType === "touch" ? 24 : 14)
      ) {
        line = { from: s.id, x, y };
        return wake();
      }
    }
    const id = hit(x, y, e.pointerType === "touch" ? 24 : 10);
    if (id) drag = { id, x, y, moved: false };
    else pick(null);
    wake();
  };
  const move = (e: PointerEvent) => {
    const { x, y } = point(e);
    if (line) {
      Object.assign(line, { x, y });
      hover = hit(x, y, 18, line.from);
    } else if (drag) {
      const d = dots.get(drag.id);
      if (!d) return void (drag = null);
      if (Math.hypot(x - drag.x, y - drag.y) > 5) drag.moved = true;
      if (drag.moved) {
        d.x = d.fx = x;
        d.y = d.fy = y;
        hooks.onOverBin(hooks.isBin(e.clientX, e.clientY));
        if (!d.shelved) wake(0.25);
      }
    } else {
      const now = e.pointerType === "touch" ? null : hit(x, y, 10);
      if (now === hover) return;
      hover = now;
      canvas.style.cursor = now ? "grab" : "";
    }
    wake();
  };
  const up = (e: PointerEvent) => {
    const { x, y } = point(e);
    if (line) {
      const { from } = line;
      line = null;
      hover = null;
      const to = hit(x, y, 18, from);
      const start = dots.get(from);
      if (start && Math.hypot(start.x - x, start.y - y) > 45)
        hooks.onLine(from, to, e.clientX, e.clientY);
      return wake();
    }
    const held = drag;
    drag = null;
    hooks.onOverBin(false);
    if (!held) return;
    const d = dots.get(held.id);
    if (!held.moved || !d) return pick(held.id);
    d.fx = d.fy = null;
    const { id } = held;
    if (hooks.isBin(e.clientX, e.clientY)) hooks.onStep({ do: "discard", id });
    else if (reach(x, y) > 0.93) {
      if (!d.shelved) hooks.onStep({ do: "shelve", id });
    } else if (d.shelved) hooks.onStep({ do: "activate", id });
    else hooks.onStep({ do: "pin", id, x: x / rx, y: y / ry });
    wake(0.4);
  };
  const cancel = () => {
    const d = drag && dots.get(drag.id);
    if (d) d.fx = d.fy = null;
    drag = line = hover = null;
    hooks.onOverBin(false);
    spread();
    wake(0.2);
  };
  const leave = () => {
    if (drag || line) return;
    hover = null;
    wake();
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", cancel);
  canvas.addEventListener("pointerleave", leave);
  const eye = new ResizeObserver(fit);

  function pick(id: string | null) {
    selected = id;
    hooks.onSelect(id);
    wake();
  }

  return {
    show,
    select(id: string | null) {
      selected = id;
      wake();
    },
    dress(next: Look) {
      look = next;
      if (!w) eye.observe(canvas);
      wake();
    },
    /** A place on the screen, measured like a pin. Null when not inside. */
    place(clientX: number, clientY: number) {
      const { x, y } = point({ clientX, clientY });
      return reach(x, y) < 0.9 ? { x: x / rx, y: y / ry } : null;
    },
    /** Who stands at this place on the screen. */
    at(clientX: number, clientY: number) {
      const { x, y } = point({ clientX, clientY });
      return hit(x, y, 14);
    },
    /** For tests: where somebody stands on the screen. */
    where(id: string) {
      const d = dots.get(id);
      const box = canvas.getBoundingClientRect();
      return d && { x: box.left + w / 2 + d.x, y: box.top + h / 2 + d.y };
    },
    free() {
      cancelAnimationFrame(frame);
      frame = -1;
      sim.stop();
      eye.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", cancel);
      canvas.removeEventListener("pointerleave", leave);
      dots.clear();
      pics.clear();
    },
  };
}
export type Stage = ReturnType<typeof createStage>;
