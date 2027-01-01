import type { Metadata } from "next";
import Link from "next/link";
import { CATALOG } from "./catalog";
import styles from "./play.module.scss";

export const metadata: Metadata = {
  title: { absolute: "Everything — Action in Love" },
  description: "Every world, game, instrument and essay on Action in Love.",
};

export default function PlayPage() {
  return (
    <main className={styles.root}>
      <header className={styles.header}>
        <Link href="/">← Action in Love</Link>
        <h1>Everything we&apos;ve built</h1>
        <p>
          <a href="/css">🎨 CSS tricks to touch and take</a>
        </p>
      </header>
      {CATALOG.map((section) => (
        <section key={section.title}>
          <h2>{section.title}</h2>
          <ul className={styles.grid}>
            {section.items.map((item) => (
              <li key={item.href}>
                {/* plain anchors: many targets are static files, not routes */}
                <a href={item.href}>
                  <strong>{item.title}</strong>
                  <span>{item.note}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
