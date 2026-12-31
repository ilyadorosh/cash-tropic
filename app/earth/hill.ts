import { createBrain } from "./brain";
import { BED, bedAt } from "./campus";
import type { Earth } from "../engine/matter";

export const CREATURES = ["🦎", "🦋", "❤️"];
const CELLS = BED.n * BED.n;
/** Without another core, so many cells think in one moment. */
const THINK = 70;
/** So many cells change their colour in one moment at most. */
const PAINT = 50;

/**
 * The creature on the hill. The network only ever says what colour a cell has:
 * one matter turns into another, one for one. When you dig, the hole stays,
 * and the creature grows back over it.
 */
export function createHill(e: Earth) {
  /** What the network would like to see, as far as we have heard. */
  let want: Uint8Array | null = null;
  let tell:
    | ((say: { seed?: number; hurt?: number[]; awake?: boolean }) => void)
    | null = null;
  let think: (() => void) | null = null;
  let worker: Worker | null = null;
  let asked = false;
  let awake = false;
  let kind = 0;
  let ticks = 0;
  let from = 0;
  /** What was in every column when we last looked, and how high. */
  const paint = new Uint8Array(CELLS);
  const high = new Uint8Array(CELLS);

  /** The picture faces whoever stands on the street in front of it. */
  const column = (k: number) => {
    const px = k % BED.n;
    const row = BED.n - 1 - Math.floor(k / BED.n);
    return { x: BED.x + BED.n - 1 - px, z: BED.z + row, row };
  };
  const top = (k: number) => {
    const { x, z, row } = column(k);
    return e.top(x, z, bedAt(row) + 16);
  };

  /** Did somebody dig here? */
  function look(first: boolean) {
    const holes: number[] = [];
    for (let k = 0; k < CELLS; k++) {
      const { x, z } = column(k);
      const y = top(k);
      const m = e.get(x, y - 1, z);
      if (!first && (y !== high[k] || m !== paint[k])) holes.push(k);
      high[k] = y;
      paint[k] = m;
    }
    if (holes.length) tell?.({ hurt: holes });
  }
  /** A few cells at a time turn into what the network wants. */
  function colour() {
    if (!want) return;
    let left = PAINT;
    for (let n = 0; n < CELLS && left > 0; n++) {
      const k = (from + n) % CELLS;
      if (paint[k] === want[k]) continue;
      const { x, z, row } = column(k);
      const y = high[k];
      // Whatever somebody builds high above the bed is not part of it.
      if (Math.abs(y - bedAt(row)) > 14) continue;
      // A hole that nobody has looked at yet stays a hole.
      if (e.top(x, z, bedAt(row) + 16) !== y || e.get(x, y - 1, z) !== paint[k])
        continue;
      if (e.turn(x, y - 1, z, want[k])) paint[k] = want[k];
      left--;
      if (!left) from = k;
    }
  }

  async function wake() {
    const w = await (await fetch("/nca_weights.q16.json")).json();
    if (typeof Worker === "undefined") {
      const brain = createBrain(w);
      tell = ({ seed, hurt }) => {
        if (seed !== undefined) brain.seed(seed);
        if (hurt) brain.hurt(hurt);
      };
      think = () => {
        if (!brain.calm() && brain.grow(THINK)) want = brain.want;
      };
    } else {
      worker = new Worker(new URL("./brain.worker.ts", import.meta.url));
      worker.onmessage = ({ data }) => (want = data);
      tell = (say) => worker?.postMessage(say);
      worker.postMessage({ w, awake: true });
    }
    tell({ seed: kind });
    look(true);
  }

  return {
    /** Is somebody near enough to watch it? */
    near: (x: number, z: number) =>
      Math.hypot(x - BED.x - BED.n / 2, z - BED.z - BED.n / 2) < 62,
    /** One moment of growing. */
    tick() {
      if (!asked) {
        asked = true;
        awake = true;
        // Without the network the hill stays white.
        wake().catch(() => {});
      }
      if (!tell) return;
      if (!awake) tell({ awake: (awake = true) });
      if (++ticks % 20 === 0) look(false);
      think?.();
      colour();
    },
    /** Nobody is there any more. It sleeps, and costs nothing. */
    rest() {
      if (awake && tell) tell({ awake: (awake = false) });
    },
    /** The next creature, from one single cell. */
    next(which = kind + 1) {
      kind = which % CREATURES.length;
      want = null;
      tell?.({ seed: kind });
      return CREATURES[kind];
    },
    /** After another land was loaded. */
    again() {
      want = null;
      if (!tell) return;
      tell({ seed: kind });
      look(true);
    },
    free() {
      worker?.terminate();
      worker = null;
      tell = null;
    },
  };
}
export type Hill = ReturnType<typeof createHill>;
