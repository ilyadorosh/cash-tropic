import type { Metadata } from "next";
import Link from "next/link";
import { Looks } from "@/app/looks/Looks";
import { CREDITS } from "@/app/world/thanks";
import styles from "./credits.module.scss";

export const metadata: Metadata = {
  title: { absolute: "Credits — Action in Love" },
  description: "The people whose ideas and work this site stands on.",
};

/** The same names as in the flight, for reading in peace. */
export default function CreditsPage() {
  return (
    <main className={`ui ${styles.root}`}>
      <div className={styles.sheet}>
        <nav className="ui-bar">
          <Link href="/">Home</Link>
          <Looks />
        </nav>
        <h1>Credits</h1>
        <p>Every one of them is in here because something of theirs is.</p>
        {/* A plain link: the game wants a fresh page. */}
        <a className="ui-btn ui-go" href="/game?mode=earth&at=credits">
          🎬 Fly over the city with them
        </a>
        {CREDITS.map((part) => (
          <section key={part.title}>
            <h2>{part.title}</h2>
            <dl>
              {part.who.map((c) => (
                <div key={c.name}>
                  <dt>
                    {c.url ? (
                      <a href={c.url} target="_blank" rel="noreferrer">
                        {c.name}
                      </a>
                    ) : (
                      c.name
                    )}
                  </dt>
                  <dd>{c.gave}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </main>
  );
}
