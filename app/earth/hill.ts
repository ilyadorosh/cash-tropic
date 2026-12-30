import { normalizeWeights } from "../nca/player/engine";
import { type Bloom, createBloom } from "./bloom";
import { BED, bedAt } from "./campus";
import {
  BLUE,
  COPPER,
  CREAM,
  type Earth,
  LEAF,
  OCHRE,
  ROOF,
  ROSE,
  TIMBER,
} from "./matter";

/** The colours of the network, and what the ground has instead. */
const PAINTS: Array<[matter: number, r: number, g: number, b: number]> = [
  [CREAM, 1, 1, 1],
  [LEAF, 0.12, 0.7, 0.35],
  [COPPER, 0.42, 0.62, 0.55],
  [OCHRE, 0.76, 0.5, 0.22],
  [OCHRE, 0.72, 0.76, 0.3],
  [ROOF, 0.95, 0.3, 0.2],
  [ROSE, 1, 0.55, 0.47],
  [TIMBER, 0.12, 0.25, 0.18],
  [BLUE, 0.2, 0.45, 0.8],
];
export const CREATURES = ["🦎", "🦋", "❤️"];
const CELLS = BED.n * BED.n;
/** So many cells think in one moment, and so many steps until all is calm. */
const THINK = 70;
const CALM = 170;

function closest(r: number, g: number, b: number) {
  let best = CREAM;
  let near = Infinity;
  for (const [m, x, y, z] of PAINTS) {
    const d = (r - x) ** 2 + (g - y) ** 2 + (b - z) ** 2;
    if (d < near) {
      near = d;
      best = m;
    }
  }
  return best;
}

/**
 * The creature on the hill. The network only ever says what colour a cell has:
 * one matter turns into another, one for one. When you dig, the hole stays,
 * and the creature grows back over it.
 */
export function createHill(e: Earth) {
  let life: Bloom | null = null;
  let asked = false;
  let kind = 0;
  let calmAt = CALM;
  let idle = 0;
  /** What the network left in every column, and how high. */
  const paint = new Uint8Array(CELLS);
  const high = new Uint8Array(CELLS);

  /** The picture faces whoever stands on the street in front of it. */
  const column = (px: number, py: number) => ({
    x: BED.x + BED.n - 1 - px,
    z: BED.z + BED.n - 1 - py,
    row: BED.n - 1 - py,
  });
  function look(first: boolean) {
    for (let py = 0; py < BED.n; py++)
      for (let px = 0; px < BED.n; px++) {
        const k = px + BED.n * py;
        const { x, z, row } = column(px, py);
        const top = e.top(x, z);
        const m = e.get(x, top - 1, z);
        if (!first && (top !== high[k] || m !== paint[k])) {
          life!.hurt(px, py);
          calmAt = life!.steps() + CALM;
        }
        high[k] = top;
        // Whatever somebody builds high above the bed is not part of it.
        if (Math.abs(top - bedAt(row)) > 14) {
          paint[k] = m;
          continue;
        }
        const [r, g, b, a] = life!.look(px, py);
        const c = Math.max(0, Math.min(1, a));
        const want =
          c < 0.4
            ? CREAM
            : closest(
                Math.min(1, 1 - c + r),
                Math.min(1, 1 - c + g),
                Math.min(1, 1 - c + b),
              );
        paint[k] = want === m || e.turn(x, top - 1, z, want) ? want : m;
      }
  }

  return {
    /** Is somebody near enough to watch it? */
    near: (x: number, z: number) =>
      Math.hypot(x - BED.x - BED.n / 2, z - BED.z - BED.n / 2) < 120,
    /** One moment of growing. */
    tick() {
      if (!life) {
        if (asked) return;
        asked = true;
        fetch("/nca_weights.q16.json")
          .then((r) => r.json())
          .then((w) => {
            life = createBloom(normalizeWeights(w));
            life.seed(kind);
            look(true);
          })
          .catch(() => {
            // Without the network the hill stays white.
          });
        return;
      }
      if (life.steps() >= calmAt) {
        // All is calm. Now and then it looks whether somebody dug.
        if (++idle % 20 === 0) look(false);
        return;
      }
      if (life.grow(THINK)) look(false);
    },
    /** The next creature, from one single cell. */
    next(which = kind + 1) {
      kind = which % CREATURES.length;
      life?.seed(kind);
      calmAt = CALM;
      if (life) look(true);
      return CREATURES[kind];
    },
    /** After another land was loaded. */
    again() {
      if (!life) return;
      life.seed(kind);
      calmAt = CALM;
      look(true);
    },
  };
}
export type Hill = ReturnType<typeof createHill>;
