"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { PLACES, loadLit, placeBySlug, saveLit } from "./places";
import { THANKS } from "./thanks";
import styles from "./world.module.scss";

const Island = dynamic(() => import("./Island"), { ssr: false });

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

  const show = useCallback((slug?: string) => {
    if (here.current && here.current !== slug) setLast(here.current);
    here.current = slug;
    setLoaded(false);
    setAt(slug);
    if (slug)
      setLit((old) => {
        const next = new Set(old ?? loadLit()).add(slug);
        saveLit(next);
        return next;
      });
  }, []);

  useEffect(() => {
    setLit(loadLit());
    show(slugInUrl());
    const onPop = () => show(slugInUrl());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [show]);

  const enter = (slug: string) => {
    window.history.pushState(null, "", `/world?at=${slug}`);
    show(slug);
  };
  const leave = () => {
    window.history.pushState(null, "", "/world");
    show(undefined);
  };

  const openThanks = () => {
    thanks.current?.showModal();
    // Focus lands on the button at the end; start reading from the top.
    thanks.current?.scrollTo(0, 0);
  };

  if (!lit) return <main className={styles.root} />;

  const place = placeBySlug(at ?? null);
  if (place)
    return (
      <main className={styles.root}>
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
    <main className={styles.root}>
      {failed ? (
        <p className={styles.loading}>
          This browser can&apos;t draw the island.{" "}
          <Link href="/play">Everything is on this list instead.</Link>
        </p>
      ) : (
        <Island
          lit={lit}
          from={last}
          onEnter={enter}
          onThanks={openThanks}
          onFail={() => setFailed(true)}
        />
      )}
      <header className={styles.title}>
        <h1>Act in Love</h1>
        <p>
          {lit.size === 0
            ? "Visit a place to light it up."
            : lit.size === PLACES.length
              ? "Every window is lit. Thank you."
              : `${lit.size} of ${PLACES.length} places lit`}
        </p>
      </header>
      <nav className={styles.links}>
        <Link href="/">Home</Link>
        <Link href="/play">List</Link>
        <button type="button" onClick={openThanks}>
          Thanks
        </button>
      </nav>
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
            <button>Back to the island</button>
          </form>
        </div>
      </dialog>
    </main>
  );
}
