import { useEffect, useRef } from "react";
import styles from "./leave.module.scss";

/** Something that is not this game: a page, a chat, or another game. */
export interface World {
  icon: string;
  name: string;
  what: string;
  go(): void;
}

/**
 * Pages of others. They are one quiet line, and always the last one, so nobody
 * takes them for something you do in the game.
 */
export const Outside = ({
  links,
}: {
  links: ReadonlyArray<readonly [name: string, url: string]>;
}) => (
  <p className={styles.outside}>
    Outside the game:{" "}
    {links.map(([name, url]) => (
      <a key={url} href={url} target="_blank" rel="noreferrer">
        {name} ↗
      </a>
    ))}
  </p>
);

/**
 * The game ends here. Only now come the ways out of it, so that none of them
 * ever looks like something you do in the city.
 */
export function Leave({
  back,
  groups,
}: {
  back(): void;
  groups: Array<[name: string, worlds: World[]]>;
}) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus({ preventScroll: true }), []);
  return (
    <section
      className={styles.leave}
      role="dialog"
      aria-modal="true"
      aria-label="Leave the game"
    >
      <div>
        <h2>You leave the city.</h2>
        <p>Everything you changed is kept.</p>
        <button
          ref={first}
          type="button"
          className={styles.back}
          onClick={back}
        >
          Stay
        </button>
        <p className={styles.or}>or go out to</p>
        {groups.map(([name, worlds]) => (
          <nav key={name} aria-label={name}>
            <h3>{name}</h3>
            <ul>
              {worlds.map((w) => (
                <li key={w.name}>
                  <button type="button" title={w.what} onClick={() => w.go()}>
                    {w.name}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </section>
  );
}
