"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { START } from "./car";
import type { IslandActions, Mode } from "./Island";
import { PLACES, loadLit, placeBySlug, saveLit } from "./places";
import { THANKS } from "./thanks";
import { Looks } from "@/app/looks/Looks";
import styles from "./world.module.scss";

const Island = dynamic(() => import("./Island"), { ssr: false });

const LEAVE = "island:leave";
const isNested = () => {
  try {
    return (
      window.parent !== window &&
      window.parent.location.origin === window.location.origin
    );
  } catch {
    return false;
  }
};

// A record only counts for the places there were at the time.
const BEST = `world:best:${PLACES.length}`;
const loadBest = () => {
  try {
    return Number(localStorage.getItem(BEST)) || undefined;
  } catch {
    return undefined;
  }
};
const saveBest = (n: number) => {
  try {
    localStorage.setItem(BEST, String(n));
  } catch {
    // Private browsing: no record kept.
  }
};

const slugInUrl = () =>
  placeBySlug(new URLSearchParams(window.location.search).get("at"))?.slug;

/**
 * Only one 3D thing exists at a time. Entering a place unmounts the island;
 * leaving removes the place's iframe, and the browser frees all it had loaded.
 */
export default function WorldClient() {
  const [at, setAt] = useState<string>();
  const [last, setLast] = useState<string>();
  const [lit, setLit] = useState<Set<string>>();
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const thanks = useRef<HTMLDialogElement>(null);
  const here = useRef<string>();
  const [mode, setMode] = useState<Mode>("look");
  const [near, setNear] = useState<string>();
  const [net, setNet] = useState({ tiles: 0, connected: 0 });
  const [best, setBest] = useState<number>();
  const [nested, setNested] = useState(false);
  const [touch, setTouch] = useState(false);
  const pose = useRef({ ...START });
  const actions = useRef<IslandActions | null>(null);

  const light = useCallback((slug: string) => {
    setLit((old) => {
      const next = new Set(old ?? loadLit()).add(slug);
      saveLit(next);
      return next;
    });
  }, []);

  const show = useCallback(
    (slug?: string) => {
      if (here.current && here.current !== slug) setLast(here.current);
      here.current = slug;
      setLoaded(false);
      setAt(slug);
      setNear(undefined);
      if (slug) light(slug);
    },
    [light],
  );

  useEffect(() => {
    // A place's own "home" link opened the island inside the island: step out.
    if (isNested()) {
      setNested(true);
      window.parent.postMessage(LEAVE, window.location.origin);
      return;
    }
    setTouch(matchMedia("(pointer: coarse)").matches);
    setBest(loadBest());
    setLit(loadLit());
    show(slugInUrl());
    const onPop = () => show(slugInUrl());
    window.addEventListener("popstate", onPop);
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data !== LEAVE) return;
      if (!here.current) return;
      window.history.pushState(null, "", "/");
      show(undefined);
    };
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("message", onMessage);
    };
  }, [show]);

  const onRoads = useCallback((tiles: number, connected: number) => {
    setNet({ tiles, connected });
    if (connected < PLACES.length) return;
    setBest((old) => {
      const next = Math.min(old ?? Infinity, tiles);
      saveBest(next);
      return next;
    });
  }, []);

  const enter = (slug: string) => {
    window.history.pushState(null, "", `/?at=${slug}`);
    show(slug);
  };
  const leave = () => {
    window.history.pushState(null, "", "/");
    show(undefined);
  };

  const openThanks = () => {
    thanks.current?.showModal();
    // Focus lands on the button at the end; start reading from the top.
    thanks.current?.scrollTo(0, 0);
  };

  if (nested) return <main className={styles.root} />;

  const pick = (next: Mode) => setMode((m) => (m === next ? "look" : next));
  const status = () => {
    const all = PLACES.length;
    if (mode === "drive")
      return touch
        ? "Drag anywhere to drive. Reach a place to light it."
        : "WASD or arrows to drive. Reach a place to light it.";
    if (mode === "build") {
      if (net.connected === all)
        return `All ${all} connected with ${net.tiles} tiles.${best && best < net.tiles ? ` Your best is ${best}.` : " Can you do it with fewer?"}`;
      return `${net.connected} of ${all} connected, ${net.tiles} tiles. Draw roads from the lighthouse; draw over one to remove it.`;
    }
    if (!lit?.size) return "Drive, build roads or visit to light every place.";
    return lit.size === all
      ? "Every window is lit. Thank you."
      : `${lit.size} of ${all} places lit`;
  };

  const place = placeBySlug(at ?? null);
  if (place)
    return (
      <main className={`ui ${styles.root}`}>
        <div className={styles.bar}>
          <button type="button" onClick={leave}>
            ← Island
          </button>
          <strong>{place.title}</strong>
          <a href={place.href}>Open alone</a>
        </div>
        <div className={styles.place}>
          {!loaded && <p className={styles.loading}>{place.note}</p>}
          <iframe
            key={place.slug}
            src={place.href}
            title={place.title}
            allow="autoplay; fullscreen; gamepad; clipboard-write"
            onLoad={(e) => {
              setLoaded(true);
              e.currentTarget.contentWindow?.focus();
            }}
          />
        </div>
      </main>
    );

  return (
    <main className={`ui ${styles.root}`}>
      {failed ? (
        <p className={styles.loading}>
          This browser can&apos;t draw the island.{" "}
          <Link href="/play">Everything is on this list instead.</Link>
        </p>
      ) : (
        lit && (
          <Island
            lit={lit}
            from={last}
            mode={mode}
            onMode={setMode}
            pose={pose.current}
            onNear={setNear}
            onLight={light}
            onRoads={onRoads}
            actions={actions}
            onEnter={enter}
            onThanks={openThanks}
            onFail={() => setFailed(true)}
          />
        )
      )}
      <header className={styles.title}>
        <h1>Act in Love</h1>
        <p data-busy={mode !== "look"}>{status()}</p>
      </header>
      <nav className={`ui-bar ${styles.links}`}>
        <Link href="/about">About</Link>
        <Link href="/play">List</Link>
        <button type="button" onClick={openThanks}>
          Thanks
        </button>
        <Looks />
      </nav>
      {!failed && (
        <div className={styles.tools}>
          {mode === "drive" && near && (
            <button
              type="button"
              className="ui-btn ui-go"
              onClick={() => enter(near)}
            >
              Enter {placeBySlug(near)?.title}
              {!touch && <kbd>E</kbd>}
            </button>
          )}
          {mode === "build" && (
            <div>
              <button
                type="button"
                className="ui-btn"
                onClick={() => actions.current?.undo()}
              >
                Undo
              </button>
              <button
                type="button"
                className="ui-btn"
                onClick={() => actions.current?.clear()}
              >
                Clear roads
              </button>
            </div>
          )}
          <div>
            <button
              type="button"
              className="ui-btn"
              aria-pressed={mode === "drive"}
              onClick={() => pick("drive")}
            >
              Drive
            </button>
            <button
              type="button"
              className="ui-btn"
              aria-pressed={mode === "build"}
              onClick={() => pick("build")}
            >
              Build roads
            </button>
          </div>
        </div>
      )}
      <dialog
        ref={thanks}
        className={styles.thanks}
        aria-labelledby="thanks-title"
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      >
        <div>
          <h2 id="thanks-title">The lighthouse is for them</h2>
          <dl>
            {THANKS.map((t) => (
              <div key={t.title}>
                <dt>{t.title}</dt>
                <dd>{t.names}</dd>
              </div>
            ))}
          </dl>
          <form method="dialog">
            <button className="ui-btn ui-go">Back to the island</button>
          </form>
        </div>
      </dialog>
    </main>
  );
}
