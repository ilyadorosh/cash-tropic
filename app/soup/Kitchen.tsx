"use client";

import localFont from "next/font/local";
import { useNight } from "../components/use-night";
import { Soup } from "./Soup";
import styles from "./soup.module.scss";

const syne = localFont({
  src: "../../public/fonts/syne-latin-800-normal.woff2",
  weight: "800",
  display: "swap",
  variable: "--syne",
});

/** The whole game, as a page of its own or on top of the city. Dark in there. */
export default function Kitchen({ back }: { back?: () => void }) {
  useNight();
  return (
    <main
      className={`${styles.root} ${syne.variable}`}
      data-dark={back ? "" : undefined}
    >
      <Soup back={back} />
    </main>
  );
}
