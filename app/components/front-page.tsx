"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  NATURE_CONSTANTS,
  LANDAUER_REFERENCE_TEMP_K,
  landauerLimit,
} from "@/app/constants";
import { Path } from "@/app/constant";
import { isNested, stepOut } from "@/app/world/nested";
import styles from "./front-page.module.scss";

/* Lazy-loaded panels: only fetched when the user opens the tab. */
const UsersPanel = dynamic(() => import("./front-page-users"), {
  loading: () => <p className={styles.muted}>Loading users…</p>,
});
const NetworkPanel = dynamic(() => import("./front-page-network"), {
  loading: () => <p className={styles.muted}>Loading network…</p>,
});
const KaivosLauncher = dynamic(() => import("@/app/kaivos/KaivosGame"), {
  ssr: false,
  loading: () => <p className={styles.muted}>Loading Kaivos…</p>,
});

const NAV_LINKS: { label: string; href: string }[] = [
  { label: "🏝️ The Island", href: "/world" },
  { label: "🥣 Soup", href: "/soup" },
  { label: "💗 One number", href: "/t" },
  { label: "💬 Chat", href: Path.Chat },
  { label: "📄 CV", href: "/cv" },
  { label: "🎨 CSS tricks", href: "/css" },
  { label: "🎬 Credits", href: "/credits" },
  { label: "🌀 4D Spacetime", href: "/4d" },
  { label: "🧬 NCA", href: Path.NCA },
  { label: "🧮 Tensor", href: "/tensor" },
  { label: "🎓 Courses", href: "/courses" },
  { label: "🏆 Leaderboard", href: "/leaderboard" },
  { label: "🎭 Masks", href: Path.Masks },
  { label: "⚙️ Settings", href: "/chat#/settings" },
];

type Tab = "none" | "users" | "network";

/** Everything the front page has below the chords and the messages. */
export default function FrontPage() {
  const [tab, setTab] = useState<Tab>("none");
  const [temp, setTemp] = useState(LANDAUER_REFERENCE_TEMP_K);
  const [gameOpen, setGameOpen] = useState(false);
  const [kaivosOpen, setKaivosOpen] = useState(false);

  const toggle = (next: Tab) => setTab((cur) => (cur === next ? "none" : next));

  useEffect(() => {
    // A place in the island led home: step out of its frame.
    if (isNested()) stepOut();
  }, []);

  return (
    <div className={styles.rest}>
      <nav className={styles.navGrid} aria-label="Everything here">
        {NAV_LINKS.map((l) => (
          <Link key={l.href} href={l.href} className={styles.navLink}>
            {l.label}
          </Link>
        ))}
      </nav>

      <section className={styles.section} aria-labelledby="toybox-title">
        <div className={styles.launcherCard}>
          <div className={styles.launcherHeader}>
            <div>
              <p className={styles.gameEyebrow}>Toy-box front page</p>
              <h2 id="toybox-title">Go to hell, then climb to heaven</h2>
              <p>
                Two fast-play worlds in one launcher: a falling-sand descent and
                a warped 4D builder.
              </p>
            </div>
            <div className={styles.launcherActions}>
              <button
                type="button"
                onClick={() => setGameOpen((open) => !open)}
              >
                {gameOpen ? "Hide Heaven" : "Play Heaven"}
              </button>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={() => setKaivosOpen((open) => !open)}
              >
                {kaivosOpen ? "Hide Kaivos" : "Open Kaivos"}
              </button>
            </div>
          </div>

          <div className={styles.launcherGrid}>
            {gameOpen && (
              <div className={styles.launcherPanel}>
                <div className={styles.panelLabel}>Heaven</div>
                <iframe
                  className={styles.gameFrame}
                  src="/heaven/index.html"
                  title="Heaven — reach heaven"
                  sandbox="allow-scripts"
                  allow="autoplay"
                />
              </div>
            )}

            {kaivosOpen && (
              <div className={styles.launcherPanel}>
                <div className={styles.panelLabel}>Kaivos</div>
                <div className={styles.kaivosFrame}>
                  <KaivosLauncher embedded />
                </div>
              </div>
            )}
          </div>

          <div className={styles.experimentsStrip}>
            <p className={styles.experimentsTitle}>Main game experiments</p>
            <div className={styles.experimentLinks}>
              <Link href="/play" className={styles.experimentLink}>
                ✦ See everything
              </Link>
              <Link href="/game" className={styles.experimentLink}>
                Open main game (3D)
              </Link>
              <Link href="/game?mode=field" className={styles.experimentLink}>
                Dig Lab + 3D core samples
              </Link>
              <Link href="/game?mode=simcity" className={styles.experimentLink}>
                SimCity → drive in 3D
              </Link>
              <Link
                href="/game?mode=logistics"
                className={styles.experimentLink}
              >
                Overclocked city
              </Link>
              <Link href="/game?mode=vice" className={styles.experimentLink}>
                Vice Mitte
              </Link>
              <Link href="/game?mode=bloom" className={styles.experimentLink}>
                0D → 5D
              </Link>
              <Link href="/game?mode=2d" className={styles.experimentLink}>
                2D mode
              </Link>
              <Link href="/game?mode=kaivos" className={styles.experimentLink}>
                Kaivos in main game
              </Link>
              <Link href="/nca" className={styles.experimentLink}>
                Cellular automata lab
              </Link>
              <Link
                href="/Black%20Hole%20Slingshot.html"
                className={styles.experimentLink}
              >
                Black Hole Slingshot
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Constants of Nature</h2>
        <p className={styles.sectionNote}>
          The numbers that run the universe — from my CV&apos;s &quot;Key
          Equations &amp; Obsessions&quot;. α couples them all: α = e² / (4π ε₀
          ħ c) ≈ 1/137.036.
        </p>
        <div className={styles.constantsGrid}>
          {NATURE_CONSTANTS.map((c) => (
            <article key={c.symbol} className={styles.constantCard}>
              <div className={styles.constantSymbol}>{c.symbol}</div>
              <div className={styles.constantName}>
                {c.name}
                {c.exact && <span className={styles.exactBadge}>SI exact</span>}
              </div>
              <div className={styles.constantValue}>
                {c.display}{" "}
                <span className={styles.constantUnit}>{c.unit}</span>
              </div>
              <div className={styles.constantNote}>{c.note}</div>
            </article>
          ))}
        </div>

        <div className={styles.landauer}>
          <label htmlFor="landauer-temp">
            Szilard / Landauer limit — energy to erase one bit: E = k_B · T · ln
            2
          </label>
          <input
            id="landauer-temp"
            type="range"
            min={1}
            max={1000}
            value={temp}
            onChange={(e) => setTemp(Number(e.target.value))}
          />
          <div className={styles.landauerResult}>
            T = {temp} K → E_min = {landauerLimit(temp).toExponential(3)} J
            {temp === LANDAUER_REFERENCE_TEMP_K &&
              " (brain temperature ≈ 310 K)"}
          </div>
        </div>
      </section>

      <div className={styles.tabs}>
        <button
          type="button"
          aria-expanded={tab === "users"}
          className={`${styles.tab} ${tab === "users" ? styles.tabActive : ""}`}
          onClick={() => toggle("users")}
        >
          👥 Manage users
        </button>
        <button
          type="button"
          aria-expanded={tab === "network"}
          className={`${styles.tab} ${tab === "network" ? styles.tabActive : ""}`}
          onClick={() => toggle("network")}
        >
          🕸️ Network effects
        </button>
      </div>
      {tab !== "none" && (
        <section className={styles.panel}>
          {tab === "users" ? <UsersPanel /> : <NetworkPanel />}
        </section>
      )}
    </div>
  );
}
