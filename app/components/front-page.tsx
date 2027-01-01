"use client";

import { useCallback, useEffect, useState } from "react";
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
const LoveOrgan = dynamic(() => import("./love-organ"), {
  loading: () => <p className={styles.muted}>Loading instrument…</p>,
});
const KaivosLauncher = dynamic(() => import("@/app/kaivos/KaivosGame"), {
  ssr: false,
  loading: () => <p className={styles.muted}>Loading Kaivos…</p>,
});

export type TrendingPage = { from: string; to: string; score: number };
export type TrendingProfile = { username: string; score: number };
type ConversationPreview = {
  id: string;
  fromUsername: string;
  toUsername: string;
  latestResponse: string;
  lastResponseDate: string;
};

type Props = {
  trendingPages: TrendingPage[];
  trendingProfiles: TrendingProfile[];
};

const NAV_LINKS: { label: string; href: string }[] = [
  { label: "🏝️ The Island", href: "/world" },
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

export default function FrontPage({ trendingPages, trendingProfiles }: Props) {
  const [tab, setTab] = useState<Tab>("none");
  const [temp, setTemp] = useState(LANDAUER_REFERENCE_TEMP_K);
  const [organOpen, setOrganOpen] = useState(false);
  const [gameOpen, setGameOpen] = useState(false);
  const [kaivosOpen, setKaivosOpen] = useState(false);
  const [conversations, setConversations] = useState<ConversationPreview[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(true);

  const toggle = (next: Tab) => setTab((cur) => (cur === next ? "none" : next));

  const loadConversations = useCallback(async () => {
    try {
      setMessagesLoading(true);
      const response = await fetch("/api/get-all-responses");
      const data = await response.json();
      if (data?.success && Array.isArray(data.conversations)) {
        setConversations(data.conversations.slice(0, 6));
      } else {
        setConversations([]);
      }
    } catch (error) {
      console.error("Could not load front-page messages", error);
      setConversations([]);
    } finally {
      setMessagesLoading(false);
    }
  }, []);

  useEffect(() => {
    // A place in the island led home: step out of its frame.
    if (isNested()) return stepOut();
    loadConversations();
  }, [loadConversations]);

  return (
    <div className={styles.container}>
      <header className={styles.hero}>
        <p className={styles.eyebrow}>Act in love · wonder without limits</p>
        <h1 className={styles.title}>Illia Dorosh</h1>
        <p className={styles.subtitle}>
          Physics Simulation Engineer · AI Systems · Energy Research —
          &quot;Blessed are the peacemakers.&quot; Building systems that capture
          more energy for humanity.
        </p>
        <nav className={styles.navGrid}>
          {NAV_LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={styles.navLink}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className={styles.tabs}>
          <button
            className={`${styles.tab} ${tab === "users" ? styles.tabActive : ""}`}
            onClick={() => toggle("users")}
          >
            👥 Manage users
          </button>
          <button
            className={`${styles.tab} ${tab === "network" ? styles.tabActive : ""}`}
            onClick={() => toggle("network")}
          >
            🕸️ Network effects
          </button>
        </div>
      </header>

      {tab === "users" && (
        <section className={styles.panel}>
          <UsersPanel />
        </section>
      )}
      {tab === "network" && (
        <section className={styles.panel}>
          <NetworkPanel
            trendingPages={trendingPages}
            trendingProfiles={trendingProfiles}
          />
        </section>
      )}

      <section className={styles.letters}>
        <div className={styles.messagesBlock}>
          <div className={styles.messagesHeader}>
            <h3>Her messages</h3>
            <Link href="/conversations">See all</Link>
          </div>
          {messagesLoading ? (
            <p className={styles.messagesState}>Loading messages…</p>
          ) : conversations.length === 0 ? (
            <p className={styles.messagesState}>No messages yet.</p>
          ) : (
            <div className={styles.messagesList}>
              {conversations.map((conversation) => (
                <Link
                  key={conversation.id}
                  href={`/from/${encodeURIComponent(conversation.fromUsername)}/to/${encodeURIComponent(conversation.toUsername)}`}
                  className={styles.messageCard}
                >
                  <div className={styles.messageMeta}>
                    {conversation.fromUsername} → {conversation.toUsername}
                  </div>
                  <p>{conversation.latestResponse}</p>
                  <div className={styles.messageTime}>
                    {new Date(conversation.lastResponseDate).toLocaleString()}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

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
        {!organOpen ? (
          <div className={styles.organInvitation}>
            <div>
              <p className={styles.eyebrow}>Play something kind ♪</p>
              <h2 className={styles.sectionTitle}>The love organ</h2>
              <p>Make music, explore chords and share a little joy.</p>
            </div>
            <button
              type="button"
              className={styles.organButton}
              onClick={() => setOrganOpen(true)}
            >
              Open the instrument →
            </button>
          </div>
        ) : (
          <>
            <LoveOrgan />
            <button
              type="button"
              className={styles.closeOrgan}
              onClick={() => setOrganOpen(false)}
            >
              Close instrument
            </button>
          </>
        )}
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
    </div>
  );
}
