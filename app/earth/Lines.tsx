import styles from "./lines.module.scss";

/** One thing to choose, and how it is right now. */
export interface Line {
  icon: string;
  name: string;
  /** Small, below the name. */
  what?: string;
  /** On the right: how it is set, a price, how far you are. */
  value?: string;
  /** You are here already. */
  on?: boolean;
  go(): void;
}

/** A list, as on the good old music player: a name, and how it stands. */
export function Lines({ all, name }: { all: Line[]; name: string }) {
  return (
    <ul className={styles.lines} aria-label={name}>
      {all.map((l) => (
        <li key={l.name}>
          <button
            type="button"
            aria-current={l.on || undefined}
            onClick={() => l.go()}
          >
            <i aria-hidden="true">{l.icon}</i>
            <span>
              <b>{l.name}</b>
              {l.what && <small>{l.what}</small>}
            </span>
            {l.value && <em>{l.value}</em>}
          </button>
        </li>
      ))}
    </ul>
  );
}
