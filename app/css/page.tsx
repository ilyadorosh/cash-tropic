import type { Metadata } from "next";
import Link from "next/link";
import { Looks } from "@/app/looks/Looks";
import styles from "./css.module.scss";
import { Gallery } from "./Gallery";

export const metadata: Metadata = {
  title: { absolute: "CSS tricks to touch and take — Action in Love" },
  description:
    "Small CSS tricks. Touch them, change them, and copy them with the credit.",
};

export default function CssPage() {
  return (
    <main className={`ui ${styles.root}`}>
      <header className={styles.head}>
        <nav className="ui-bar">
          <Link href="/">Home</Link>
          <Looks />
        </nav>
        <h1>CSS tricks to touch and take</h1>
        <p>
          Play with them, turn the knobs, take the code. No script draws any of
          this. Where the idea came from somebody else, their name goes with it.
        </p>
      </header>
      <Gallery />
    </main>
  );
}
