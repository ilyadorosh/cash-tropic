"use client";

import {
  type CSSProperties,
  forwardRef,
  type ReactNode,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { tick } from "../../engine/bell";
import { buzz, still } from "../../engine/fingers";
import {
  beside,
  createTurn,
  heavy,
  lefts,
  meant,
  settle,
  type Spot,
  swell,
  under,
} from "./pull";
import styles from "./shade.module.scss";

/** The room that the button needs, and how high the first line is. */
const KNOB = 60;
const FOOT = 50;
/** With that much room it is a panel in a corner. */
const ROOM = "(min-width: 700px)";
/** So much further than the last line, and all the rest comes out at once. */
const SPRING = 40;
/** So long you hold still before it clicks in, and before you can carry it. */
const PAUSE = 230;
const CARRY = 480;

/** One thing to choose. Its name shows up above your finger. */
export function Pick({
  name,
  more,
  on,
  off,
  keep,
  at,
  go,
  children,
  className,
  style,
}: {
  name: string;
  /** Small, next to the name: a price, a key, how far you are. */
  more?: string;
  on?: boolean;
  off?: boolean;
  /** You may want to press it again, so the shade stays where it is. */
  keep?: boolean;
  /** Where it is on a map. The lens shows it then. */
  at?: readonly [x: number, z: number];
  go(): void;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <button
      type="button"
      data-pick={name}
      data-more={more || undefined}
      data-keep={keep || undefined}
      data-x={at?.[0]}
      data-z={at?.[1]}
      aria-label={more ? `${name}, ${more}` : name}
      aria-pressed={on}
      disabled={off}
      className={className}
      style={style}
      onClick={go}
    >
      {children}
    </button>
  );
}

/** A line that comes out when you have pulled this far, and no further. */
export function Row({
  step,
  until,
  name,
  count,
  children,
}: {
  step: number;
  /** Beyond this step something else takes its place. */
  until?: number;
  name: string;
  count?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={styles.row}
      data-step={step}
      data-until={until}
      role="group"
      aria-label={name}
    >
      <em aria-hidden="true">
        {name}
        {count && <small>{count}</small>}
      </em>
      <div className={styles.line}>{children}</div>
    </div>
  );
}

export interface Pull {
  /** With the arrow keys, from one to the next. */
  move(dx: number, dy: number): void;
}
interface Hand {
  id: number;
  x0: number;
  y0: number;
  x: number;
  y: number;
  /** When it last moved, and how fast it goes up. */
  t: number;
  speed: number;
  /** How high the shade was. */
  h0: number;
  role: "" | "pull" | "pick" | "carry";
  from: "knob" | "grip" | "pick" | "glass";
  turn: ReturnType<typeof createTurn>;
  /** It no longer waits for the finger to hold still. */
  stays(): void;
  /** Where it clicked in. Nothing is chosen until you move on from there. */
  stop?: { x: number; y: number };
  /** It really goes sideways, so you carry the button. */
  sure?: boolean;
}

/**
 * One button, where your thumb is. Tap it, or pull it up like a blind: the
 * further, the more there is. Slide aside or pause, and it clicks in. Then read
 * the name above your finger, and let go. It stays where you leave it.
 */
export const Shade = forwardRef<
  Pull,
  {
    icon: ReactNode;
    label: string;
    /** How much is done, from 0 to 1. A ring around the button shows it. */
    part?: number;
    /** What comes out with every step. The first one is nothing. */
    names: string[];
    step: number;
    set(step: number): void;
    /** Where it goes back to. */
    rest: number;
    /** How far a tap opens it. */
    tap: number;
    /** Where the button is, from 0 on the left to 1. */
    at: number;
    place(at: number): void;
    /** What stands left and right of the button. */
    foot: ReactNode[];
    /** And what stands there instead once it is all the way out. */
    last?: ReactNode[];
    /** A tap does this instead. */
    press?: () => void;
    /** Draws what is under the finger, larger. Says if it did. */
    lens?: (to: HTMLCanvasElement, el: HTMLElement) => boolean;
    /** How many pixels it takes while you play. */
    high(px: number): void;
    /** How much higher it is than it can be then, right now. */
    push?: (px: number, held: boolean) => void;
    children: ReactNode;
  }
>(function Shade(props, ref) {
  const { icon, label, part = 0, names, step, rest, foot } = props;
  const [wide, setWide] = useState(
    () => typeof window !== "undefined" && matchMedia(ROOM).matches,
  );
  useEffect(() => {
    const room = matchMedia(ROOM);
    const read = () => setWide(room.matches);
    read();
    room.addEventListener("change", read);
    return () => room.removeEventListener("change", read);
  }, []);
  const at = wide ? (props.at > 0.5 ? 1 : 0) : props.at;
  const live = useRef(props);
  live.current = props;
  const root = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const glass = useRef<HTMLDivElement>(null);
  const grip = useRef<HTMLDivElement>(null);
  const said = useRef<HTMLElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const stops = useRef<number[]>([0]);
  const s = useRef({ h: -1, lit: -1, held: false, told: -1, sprung: false });
  const hot = useRef<HTMLElement | null>(null);
  const big = useRef(new Set<HTMLElement>());

  const groups = () =>
    Array.from(box.current!.children as HTMLCollectionOf<HTMLElement>).filter(
      (g) => g.dataset.step,
    );
  /** The last step that leaves the picture free. */
  const tall = () => live.current.names.length - 2;
  /** How high it has to be for every step, as the page is right now. */
  function measure() {
    const full = box.current!.offsetHeight;
    const need = live.current.names.map(() => 0);
    for (const g of groups()) {
      const k = Number(g.dataset.step);
      if (g.offsetHeight) need[k] = Math.max(need[k], full - g.offsetTop + 8);
    }
    for (let k = 1; k < need.length; k++)
      need[k] = Math.max(need[k], need[k - 1]);
    stops.current = need;
  }
  function show(to: number) {
    const now = s.current;
    // Before the last step there is nothing to see. So it springs open.
    const [near, full] = [stops.current[tall()], stops.current[tall() + 1]];
    const sprung = now.held && to > near + SPRING && to < full;
    const h = sprung ? full : to;
    if (sprung !== now.sprung) {
      now.sprung = sprung;
      root.current!.toggleAttribute("data-sprung", sprung || to <= near);
    }
    now.h = h;
    glass.current!.style.transform = `translate3d(0, ${-h}px, 0)`;
    grip.current!.style.transform = `translate3d(0, ${-Math.max(h, FOOT)}px, 0)`;
    let lit = 0;
    stops.current.forEach((n, k) => {
      if (k && h >= n - 12) lit = k;
    });
    for (const g of groups())
      g.toggleAttribute(
        "data-on",
        Number(g.dataset.step) <= lit && lit <= Number(g.dataset.until ?? 99),
      );
    // Only the last step takes so much room that the picture has to move.
    live.current.push?.(Math.max(0, h - stops.current[tall()]), now.held);
    if (lit === now.lit) return;
    if (now.held) tick(0.8 + lit * 0.12);
    now.lit = lit;
    root.current!.dataset.lit = String(lit);
    const { names } = live.current;
    const left = names.length - 1 - lit;
    said.current!.textContent =
      (names[lit] || "") + (left ? `${lit ? ", " : ""}${left} more` : "");
  }

  // Lines come and go with what you are. Whatever is there gets its place.
  useLayoutEffect(() => {
    measure();
    if (s.current.held) return show(s.current.h);
    show(stops.current[step]);
    const high = stops.current[Math.min(step, tall())];
    if (high === s.current.told) return;
    s.current.told = high;
    live.current.high(high);
  });
  useEffect(() => {
    const eye = new ResizeObserver(() => {
      // Another page is on its way, and this one is already put away.
      if (!box.current || s.current.held) return;
      measure();
      show(stops.current[live.current.step]);
    });
    eye.observe(box.current!);
    return () => {
      eye.disconnect();
      // Whatever it pushed away comes back.
      live.current.push?.(0, false);
    };
    // It only reads refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Everything you can choose right now, and where it is. */
  function picks() {
    const all = Array.from(
      root.current!.querySelectorAll<HTMLElement>("[data-pick]"),
    ).filter(
      (p) =>
        !(p as HTMLButtonElement).disabled &&
        p.closest("[data-step]")?.hasAttribute("data-on"),
    );
    const spots = all.map((p): Spot => {
      const r = p.getBoundingClientRect();
      return {
        x: r.left + r.width / 2,
        y: r.top + r.height / 2,
        w: p.offsetWidth,
        h: p.offsetHeight,
      };
    });
    return { all, spots };
  }
  /** The name, above the finger or above the thing itself. */
  function tell(el: HTMLElement | null, x = 0, y = 0) {
    const t = tip.current;
    // The last thing it hears, when it is taken away, is that nobody is there.
    if (!t) return;
    if (hot.current !== el) {
      hot.current?.removeAttribute("data-hot");
      el?.setAttribute("data-hot", "");
      hot.current = el;
      if (el) {
        const [picture, name, more] = Array.from(t.children) as HTMLElement[];
        name.textContent = el.dataset.pick!;
        more.textContent = el.dataset.more ?? "";
        t.toggleAttribute(
          "data-lens",
          !!live.current.lens?.(picture as HTMLCanvasElement, el),
        );
      }
    }
    t.toggleAttribute("data-on", !!el);
    if (!el) return;
    const r = root.current!.getBoundingClientRect();
    const w = t.offsetWidth;
    const left = Math.max(8, Math.min(r.width - w - 8, x - r.left - w / 2));
    const top = Math.max(y - r.bottom, t.offsetHeight + 8 - r.bottom);
    t.style.transform = `translate3d(${left}px, ${top}px, 0)`;
  }
  function calm() {
    big.current.forEach((p) => p.style.removeProperty("--k"));
    big.current.clear();
    tell(null);
  }
  function near(
    { all, spots }: ReturnType<typeof picks>,
    x: number,
    y: number,
    finger: boolean,
  ) {
    spots.forEach((p, i) => {
      const far = Math.hypot(x - p.x, y - p.y);
      if (far < 76) {
        all[i].style.setProperty("--k", swell(far).toFixed(3));
        big.current.add(all[i]);
      } else if (big.current.delete(all[i])) all[i].style.removeProperty("--k");
    });
    const i = under(spots, x, y, finger ? 20 : 2);
    const el = all[i] ?? null;
    if (finger && el && el !== hot.current) {
      tick();
      buzz(4);
    }
    tell(
      el,
      finger ? x : spots[i]?.x,
      finger ? y - 46 : (spots[i]?.y ?? 0) - (spots[i]?.h ?? 0) / 2 - 8,
    );
    return el;
  }

  useImperativeHandle(ref, () => ({
    move(dx, dy) {
      const { all, spots } = picks();
      const from = all.indexOf(document.activeElement as HTMLElement);
      const next =
        from < 0
          ? under(
              spots,
              root.current!.getBoundingClientRect().left + 200,
              innerHeight - FOOT - 20,
              1e4,
            )
          : beside(spots, from, dx, dy);
      all[next]?.focus();
      const p = spots[next];
      if (p) tell(all[next], p.x, p.y - p.h / 2 - 8);
    },
  }));

  useEffect(() => {
    const el = root.current!;
    let one: Hand | null = null;
    let all: ReturnType<typeof picks> | null = null;
    /** When a slide ended. The click that some browsers send after it is old. */
    let spent = -1e4;
    let rolled = 0;
    const hold = (on: boolean) => {
      s.current.held = on;
      el.toggleAttribute("data-held", on);
    };
    const wide = () => el.getBoundingClientRect();
    const rests = (go: () => void, ms: number) => {
      one!.stays();
      one!.stays = still(ms, go);
    };
    const pull = () => {
      one!.role = "pull";
      one!.h0 = Math.max(s.current.h, stops.current[1]);
      hold(true);
    };

    /** From now on the finger chooses, in every direction. */
    function choosing(rested: boolean) {
      if (!one || one.role !== "pull" || s.current.lit < 1) return;
      one.stays();
      one.role = "pick";
      if (rested) {
        one.stop = { x: one.x, y: one.y };
        tick(0.6);
        buzz(9);
      }
      el.toggleAttribute("data-still", true);
      all = picks();
    }
    function down(e: globalThis.PointerEvent) {
      if (one || e.button > 0) return;
      const t = e.target as HTMLElement;
      if (t.closest("[data-read], [data-own], input, textarea, a")) return;
      const from = t.closest("[data-knob]")
        ? "knob"
        : t.closest("[data-grip]")
          ? "grip"
          : t.closest("[data-pick]")
            ? "pick"
            : "glass";
      one = {
        id: e.pointerId,
        x0: e.clientX,
        y0: e.clientY,
        x: e.clientX,
        y: e.clientY,
        t: e.timeStamp,
        speed: 0,
        h0: 0,
        role: "",
        from,
        turn: createTurn(),
        stays: () => {},
      };
      if (from === "knob")
        rests(() => {
          if (!one || one.role) return;
          one.role = "carry";
          el.setPointerCapture(one.id);
          el.toggleAttribute("data-carry", true);
          buzz(18);
        }, CARRY);
      else if (from !== "grip" && e.pointerType !== "mouse") {
        // You see its name before you let go.
        all = picks();
        near(all, e.clientX, e.clientY, true);
      }
    }
    function move(e: globalThis.PointerEvent) {
      if (!one) {
        if (e.pointerType !== "mouse" || e.buttons) return;
        const t = e.target as HTMLElement;
        if (!t.closest("[data-pick]")) return calm();
        near(picks(), e.clientX, e.clientY, false);
        return;
      }
      if (e.pointerId !== one.id) return;
      const dx = e.clientX - one.x;
      const dy = e.clientY - one.y;
      const dt = Math.max(1, e.timeStamp - one.t);
      one.speed += (-dy / dt - one.speed) * 0.4;
      Object.assign(one, { x: e.clientX, y: e.clientY, t: e.timeStamp });
      if (!one.role) {
        if (Math.hypot(one.x - one.x0, one.y - one.y0) < 7) return;
        one.stays();
        el.setPointerCapture(one.id);
        if (one.from === "knob" || one.from === "grip") pull();
        else {
          one.role = "pick";
          all ??= picks();
        }
      }
      if (one.role === "carry" && !one.sure) {
        const so = meant(one.x - one.x0, one.y0 - one.y);
        if (!so) return;
        one.sure = so === "carry";
        el.toggleAttribute("data-carry", one.sure);
        if (!one.sure) pull();
      }
      if (one.role === "carry") {
        const r = wide();
        const to = (one.x - r.left - KNOB / 2) / (r.width - KNOB);
        live.current.place(Math.max(0, Math.min(1, to)));
        return;
      }
      const top = stops.current[stops.current.length - 1];
      if (one.role === "pull") {
        const turned = one.turn(dx, dy);
        show(heavy(one.h0 + one.y0 - one.y, top));
        if (Math.hypot(dx, dy) > 1.5) rests(() => choosing(true), PAUSE);
        if (!turned) return;
        choosing(false);
      }
      if (one.stop) {
        if (Math.hypot(one.x - one.stop.x, one.y - one.stop.y) < 9) return;
        one.stop = undefined;
      }
      // Higher than what is there: the blind comes along.
      const high = wide().bottom - one.y + FOOT / 2;
      if (s.current.held && high > s.current.h) {
        const was = s.current.lit;
        show(heavy(high, top));
        if (s.current.lit !== was) all = picks();
      }
      if (all) near(all, one.x, one.y, true);
    }
    function up(e: globalThis.PointerEvent) {
      if (!one || e.pointerId !== one.id) return;
      const was = one;
      one = null;
      was.stays();
      const el2 = hot.current;
      calm();
      all = null;
      el.toggleAttribute("data-carry", false);
      el.toggleAttribute("data-still", false);
      // A tap. The browser makes the click, with all that belongs to one.
      if (!was.role) return;
      spent = performance.now();
      if (was.role === "carry") return;
      const { set, step, rest } = live.current;
      const pulled = s.current.held;
      hold(false);
      const back = () => {
        set(Math.min(step, rest));
        show(stops.current[Math.min(step, rest)]);
      };
      if (e.type === "pointercancel") return back();
      if (was.role === "pick") {
        if (el2) {
          el2.click();
          return;
        }
        // Back on the button: you have changed your mind.
        if (pulled && wide().bottom - was.y < FOOT) return back();
        if (!pulled) return;
      }
      const to = settle(
        s.current.h,
        e.timeStamp - was.t < 90 ? was.speed : 0,
        stops.current,
      );
      set(to);
      show(stops.current[to]);
    }
    const out = (e: globalThis.PointerEvent) => {
      if (!one && e.pointerType === "mouse") calm();
    };
    const click = (e: MouseEvent) => {
      if (!e.isTrusted || performance.now() - spent > 350) return;
      e.preventDefault();
      e.stopPropagation();
    };
    const wheel = (e: WheelEvent) => {
      const t = e.target as HTMLElement;
      // A map zooms by itself, and what was under the mouse is elsewhere now.
      if (t.closest("[data-own]")) return calm();
      if (t.closest("[data-read]")) return;
      e.preventDefault();
      rolled += e.deltaY;
      if (Math.abs(rolled) < 40) return;
      const by = rolled > 0 ? -1 : 1;
      rolled = 0;
      const { step, set } = live.current;
      const all = stops.current;
      let to = step + by;
      // Two steps that are equally high are one.
      while (all[to] !== undefined && Math.abs(all[to] - all[step]) < 4)
        to += by;
      if (all[to] === undefined) return;
      tick(0.8 + to * 0.12);
      set(to);
    };
    const menu = (e: Event) => e.preventDefault();
    const blur = (e: FocusEvent) => {
      if (!el.contains(e.relatedTarget as Node | null) && !one) calm();
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", out);
    el.addEventListener("click", click, true);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("contextmenu", menu);
    el.addEventListener("focusout", blur);
    return () => {
      one?.stays();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("pointerleave", out);
      el.removeEventListener("click", click, true);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("contextmenu", menu);
      el.removeEventListener("focusout", blur);
    };
    // It only reads refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const row = (all: ReactNode[]) => {
    const left = lefts(all.length, at);
    return (
      <>
        <div>{all.slice(0, left)}</div>
        <div>{all.slice(left)}</div>
      </>
    );
  };
  const end = names.length - 1;
  return (
    <div
      ref={root}
      className={styles.shade}
      data-side={at > 0.66 ? "right" : undefined}
      style={{ "--at": at, "--part": part } as CSSProperties}
      onClick={(e) => {
        const p = (e.target as HTMLElement).closest<HTMLElement>("[data-pick]");
        if (p && !p.dataset.keep) props.set(Math.min(step, rest));
      }}
    >
      <div ref={glass} className={styles.glass} />
      <div ref={box} className={styles.box}>
        <div
          className={styles.foot}
          data-step={1}
          data-until={props.last && end - 1}
          role="group"
        >
          {row(foot)}
        </div>
        {props.children}
        {props.last && (
          <div
            className={styles.foot}
            data-step={end}
            data-last=""
            role="group"
          >
            {row(props.last)}
          </div>
        )}
      </div>
      <div ref={grip} className={styles.grip} data-grip="" aria-hidden="true">
        <span>
          {names.slice(1).map((n) => (
            <i key={n} />
          ))}
        </span>
        <em ref={said} />
      </div>
      <button
        type="button"
        data-knob=""
        className={styles.knob}
        aria-label={label}
        aria-expanded={step > rest}
        onClick={() => {
          if (props.press) return props.press();
          tick();
          props.set(step > rest ? rest : props.tap);
        }}
      >
        <b key={typeof icon === "string" ? icon : undefined}>{icon}</b>
      </button>
      <div ref={tip} className={styles.tip} aria-hidden="true">
        <canvas width={192} height={192} />
        <b />
        <small />
      </div>
    </div>
  );
});
