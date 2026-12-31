import { type Kind } from "./machines";
import { type Piece } from "./matter";
import { cubic, HAND, MACHINES } from "./site";
import { ALL_PIECES } from "./town";
import styles from "./earth.module.scss";

/** Everything, only what your thumb needs, or nothing but the picture. */
export type View = "all" | "less" | "none";

const Arrow = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={d} />
  </svg>
);

/** What you can be and what you can build with, down where your fingers are. */
export function Bar({
  view,
  see,
  kind,
  choose,
  block,
  lay,
  piece,
  mine,
  take,
  turn,
  copy,
  razed,
  build,
  tilt,
  lean,
}: {
  view: View;
  see(next: View): void;
  kind: Kind;
  choose(kind: Kind): void;
  block: number;
  lay(m: number): void;
  piece: string;
  mine: Piece | null;
  take(name: string, piece: Piece): void;
  turn(): void;
  copy(): void;
  razed: number;
  build(): void;
  /** Look around by turning the phone. Only there if it has a sensor. */
  tilt: boolean;
  lean?: () => void;
}) {
  if (view !== "all")
    return (
      <div className={styles.bar} data-view={view}>
        <button
          type="button"
          className={styles.fold}
          aria-label="Show the buttons"
          onClick={() => see("all")}
        >
          <Arrow d="M6 15l6-6 6 6" />
        </button>
        {view === "less" && (
          <button
            type="button"
            className={styles.fold}
            aria-label="Full screen, nothing but the picture"
            onClick={() => see("none")}
          >
            <Arrow d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          </button>
        )}
      </div>
    );
  const chips =
    kind === "foot"
      ? HAND.map((h) => ({
          name: h.name,
          on: block === h.m,
          go: () => lay(h.m),
        }))
      : kind === "lifter"
        ? [
            { name: "⟳ Turn", on: false, go: turn },
            { name: "Copy", on: false, go: copy },
            ...(mine ? [{ name: "Your copy", piece: mine }] : [])
              .concat(ALL_PIECES)
              .map((p) => ({
                name: p.name,
                on: piece === p.name,
                go: () => take(p.name, p.piece),
              })),
          ]
        : kind === "drone"
          ? [{ name: "Copy what you see", on: false, go: copy }]
          : [];
  if (lean && (kind === "foot" || kind === "drone"))
    chips.unshift({ name: "📱 Tilt to look", on: tilt, go: lean });
  return (
    <div className={styles.bar} data-view={view}>
      {chips.length > 0 && (
        <div className={styles.chips} role="group" aria-label="Build with">
          {chips.map((c) => (
            <button
              key={c.name}
              type="button"
              aria-pressed={c.on}
              onClick={c.go}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}
      {kind === "dozer" && (
        <p className={styles.razed}>
          {razed
            ? `${cubic(razed)} knocked down`
            : "Drive into a house. It gives way."}
        </p>
      )}
      <div className={styles.rides} role="group" aria-label="Machines">
        <button
          type="button"
          aria-label="Build: place, move, copy"
          title="Build (B)"
          onClick={build}
        >
          🏗️
        </button>
        {MACHINES.map((m) => (
          <button
            key={m.id}
            type="button"
            aria-label={m.name}
            title={m.name}
            aria-pressed={kind === m.id}
            onClick={() => choose(m.id)}
          >
            {m.icon}
          </button>
        ))}
        <button
          type="button"
          className={styles.fold}
          aria-label="Hide these buttons"
          onClick={() => see("less")}
        >
          <Arrow d="M6 9l6 6 6-6" />
        </button>
      </div>
    </div>
  );
}
