/** Whatever has these can be touched. */
export interface Touched {
  /** Where the thumb pushes, from -1 to 1. */
  stick(x: number, y: number): void;
  look(dx: number, dy: number): void;
  /** Closer, below 1, or further away. */
  zoom(by: number): void;
  /** A finger is here, or gone. */
  point(at: { x: number; y: number } | null): void;
  hold(what: "dig", on: boolean): void;
  /** Says what it was. "you" is you. */
  tap(x: number, y: number): string | null;
  /** Whom or what you steer. Only on foot does holding still dig. */
  mode(): string | undefined;
  /** A table to build on. While it is on, all fingers are for it. */
  build: {
    readonly on: boolean;
    down(id: number, x: number, y: number, mouse: boolean): void;
    move(id: number, x: number, y: number): void;
    up(id: number, x: number, y: number, tapped: boolean): void;
  };
}

/** What somebody has found out already. The hints leave them out. */
export type Skill = "walk" | "look" | "tap" | "dig" | "pull" | "drive";
interface Finger {
  /** Where the stick has its middle. */
  x0: number;
  y0: number;
  x: number;
  y: number;
  role: "" | "stick" | "look" | "pinch" | "dig";
  legs: boolean;
  /** It closed something. It can still walk or look, but it isn't a tap. */
  spent: boolean;
  /** It no longer waits for the finger to hold still. */
  stop(): void;
  /** When it came down. */
  at: number;
}
const NOT = () => {};
/**
 * Calls when a finger has held still for so long. On a busy phone, moves can be
 * late. They come with the next picture, so that one comes first. Gives back how
 * to stop it.
 */
export function still(ms: number, go: () => void) {
  let frame = 0;
  const timer = window.setTimeout(() => {
    frame = requestAnimationFrame(go);
  }, ms);
  return () => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
  };
}
/** How far the thumb goes for full speed. */
const REACH = 54;
/** Two fingers that land together, and neither walks, want to come closer. */
const TOGETHER = 200;
/**
 * Where a thumb walks: on the left, and low enough to rest there. Above it you
 * look around. A phone that lies on its side is not high, so there it is more.
 */
export const walks = (x: number, y: number, wide: number, high: number) =>
  x < wide * 0.45 && y > Math.min(high * 0.5, high - 260);
export const buzz = (how: number | number[]) => {
  try {
    navigator.vibrate?.(how);
  } catch {
    // Some phones say no.
  }
};

/**
 * What your thumbs mean. Nothing is drawn on the picture until one is there:
 * low on the left it walks, from wherever it lands, and everywhere else it looks
 * around. A tap is for whatever you tap on, and holding still digs right there.
 * Two fingers that land together there come closer, or go further away.
 */
export function createFingers(
  world: HTMLElement,
  ring: HTMLElement,
  site: () => Touched | null,
  tell: {
    /** Closes whatever is open, and says if there was something. */
    away(): boolean;
    you(): void;
    can(what: Skill): void;
  },
) {
  const all = new Map<number, Finger>();
  const has = (role: Finger["role"]) =>
    Array.from(all.values()).some((f) => f.role === role);
  const place = (e: PointerEvent) => {
    const box = world.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const knob = ring.firstElementChild as HTMLElement;
  function stick(f: Finger) {
    let [dx, dy] = [f.x - f.x0, f.y - f.y0];
    const far = Math.hypot(dx, dy);
    if (far > REACH) {
      // The middle comes along, so turning back works at once.
      f.x0 = f.x - (dx / far) * REACH;
      f.y0 = f.y - (dy / far) * REACH;
      [dx, dy] = [f.x - f.x0, f.y - f.y0];
    }
    ring.dataset.on = "";
    ring.style.transform = `translate(${f.x0}px, ${f.y0}px)`;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const calm = far < REACH * 0.16 ? 0 : 1 / REACH;
    site()?.stick(dx * calm, dy * calm);
  }

  function down(e: PointerEvent) {
    if (e.pointerType === "mouse") return;
    e.preventDefault();
    const spent = tell.away();
    world.setPointerCapture(e.pointerId);
    const { x, y } = place(e);
    const table = site()?.build;
    if (table?.on) {
      table.down(e.pointerId, x, y, false);
      return;
    }
    const f: Finger = {
      x0: x,
      y0: y,
      x,
      y,
      role: "",
      legs: walks(x, y, world.clientWidth, world.clientHeight),
      spent,
      stop: NOT,
      at: e.timeStamp,
    };
    // One thumb walks and the other one looks around. That is never a pinch.
    const mate = Array.from(all.values()).find(
      (o) => o.role === "" && !o.legs && !f.legs && f.at - o.at < TOGETHER,
    );
    if (mate) {
      mate.stop();
      f.role = mate.role = "pinch";
    } else if (!f.legs && !spent && site()?.mode() === "foot")
      f.stop = still(300, () => {
        f.role = "dig";
        buzz(14);
        site()?.point({ x: f.x, y: f.y });
        site()?.hold("dig", true);
        tell.can("dig");
      });
    all.set(e.pointerId, f);
  }
  function move(e: PointerEvent) {
    const f = all.get(e.pointerId);
    if (!f) {
      if (e.pointerType === "mouse") return;
      const { x, y } = place(e);
      return site()?.build.move(e.pointerId, x, y);
    }
    const was = { x: f.x, y: f.y };
    Object.assign(f, place(e));
    if (f.role === "") {
      if (Math.hypot(f.x - f.x0, f.y - f.y0) < 9) return;
      f.stop();
      f.role = f.legs && !has("stick") ? "stick" : "look";
    }
    const s = site();
    if (f.role === "stick") {
      stick(f);
      tell.can(s?.mode() === "foot" ? "walk" : "drive");
    } else if (f.role === "look") {
      s?.look((f.x - was.x) * 1.5, (f.y - was.y) * 1.3);
      tell.can("look");
    } else if (f.role === "dig") s?.point({ x: f.x, y: f.y });
    else {
      const other = Array.from(all.values()).find(
        (o) => o !== f && o.role === "pinch",
      );
      if (!other) return;
      const far = (p: { x: number; y: number }) =>
        Math.hypot(p.x - other.x, p.y - other.y);
      s?.zoom(far(was) / Math.max(1, far(f)));
    }
  }
  function up(e: PointerEvent) {
    const f = all.get(e.pointerId);
    if (!f) {
      if (e.pointerType === "mouse") return;
      const { x, y } = place(e);
      return site()?.build.up(e.pointerId, x, y, e.type === "pointerup");
    }
    all.delete(e.pointerId);
    f.stop();
    const s = site();
    if (f.role === "stick") {
      delete ring.dataset.on;
      s?.stick(0, 0);
    } else if (f.role === "dig") {
      s?.hold("dig", false);
      s?.point(null);
    } else if (f.role === "" && !f.spent && e.type === "pointerup") {
      const what = s?.tap(f.x, f.y);
      if (what === "you") {
        buzz(8);
        tell.you();
      } else if (what) {
        buzz(8);
        tell.can("tap");
      }
    }
  }
  world.addEventListener("pointerdown", down);
  world.addEventListener("pointermove", move);
  world.addEventListener("pointerup", up);
  world.addEventListener("pointercancel", up);
  return () => {
    world.removeEventListener("pointerdown", down);
    world.removeEventListener("pointermove", move);
    world.removeEventListener("pointerup", up);
    world.removeEventListener("pointercancel", up);
    all.forEach((f) => f.stop());
  };
}
