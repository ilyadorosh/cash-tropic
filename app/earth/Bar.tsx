import { type Kind } from "../engine/machines";
import { type Piece } from "../engine/matter";
import { cubic, HAND, type MACHINES, steered } from "./site";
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
  rides,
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
  /** What there is to drive here. */
  rides: typeof MACHINES;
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
  /** Steer and look by moving the phone. Only there on something you hold. */
  tilt: "" | "lean" | "north";
  lean?: (how: "lean" | "north") => void;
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
  if (lean)
    chips.unshift(
      {
        name: steered(kind) ? "📱 Steer by tilting" : "📱 Tilt to look",
        on: tilt === "lean",
        go: () => lean("lean"),
      },
      { name: "🧭 Compass", on: tilt === "north", go: () => lean("north") },
    );
  return (
    <div className={styles.bar} data-view={view}>
      {(chips.length > 0 || kind === "dozer") && (
        <div className={styles.chips} role="group" aria-label="Build with">
          {kind === "dozer" && !!razed && (
            <p className={styles.razed}>{cubic(razed)} knocked down</p>
          )}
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
          {kind === "dozer" && !razed && (
            <p className={styles.razed}>Drive into a house. It gives way.</p>
          )}
        </div>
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
        {rides.map((m) => (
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
