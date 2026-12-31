import { normalizeWeights, type WeightsJson } from "../nca/player/engine";
import { createBloom } from "./bloom";
import {
  BLUE,
  COPPER,
  CREAM,
  LEAF,
  OCHRE,
  ROOF,
  ROSE,
  TIMBER,
} from "../engine/matter";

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
/** So many steps until all is calm. */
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
 * The network and nothing else: it says what every place in the bed should be
 * made of. It knows nothing about the land, so it can think somewhere else.
 */
export function createBrain(w: WeightsJson) {
  const life = createBloom(normalizeWeights(w));
  const { size } = life;
  const want = new Uint8Array(size * size).fill(CREAM);
  let calmAt = CALM;
  return {
    want,
    seed(kind: number) {
      life.seed(kind);
      calmAt = CALM;
      want.fill(CREAM);
    },
    /** Somebody dug at these places. */
    hurt(places: number[]) {
      places.forEach((k) => life.hurt(k % size, Math.floor(k / size)));
      calmAt = life.steps() + CALM;
    },
    calm: () => life.steps() >= calmAt,
    /** Lets so many cells think. True when there is something new to see. */
    grow(cells: number) {
      if (!life.grow(cells)) return false;
      for (let k = 0; k < want.length; k++) {
        const [r, g, b, a] = life.look(k % size, Math.floor(k / size));
        const c = Math.max(0, Math.min(1, a));
        want[k] =
          c < 0.4
            ? CREAM
            : closest(
                Math.min(1, 1 - c + r),
                Math.min(1, 1 - c + g),
                Math.min(1, 1 - c + b),
              );
      }
      return true;
    },
  };
}
