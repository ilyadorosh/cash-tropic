import { merge } from "../engine/keep";
import { Earth, P, PX, PZ } from "../engine/matter";
import { pack } from "../engine/roam";
import { shape as town } from "./land";
import { build, type Mill, type Plans } from "./tile";
import { OLD, OLD_Z } from "./town";
import { shape as works } from "./works";
import { homeAt } from "./world";

/** A land as it was kept before there was a world around it. */
export interface Old {
  cells: ArrayBuffer;
  version?: number;
}
/** One tile, packed: every piece after the other, and where each one starts. */
export interface Packed {
  all: Uint8Array;
  from: Uint32Array;
  mills: Mill[];
  /** Pieces that somebody had changed in the old land. */
  own: number[];
}

function packAll(e: Earth) {
  const from = new Uint32Array(PX * PZ + 1);
  const parts: Uint8Array[] = [];
  for (let i = 0; i < PX * PZ; i++) {
    parts.push(pack(e, (i % PX) * P, Math.floor(i / PX) * P));
    from[i + 1] = from[i] + parts[i].length;
  }
  const all = new Uint8Array(from[PX * PZ]);
  parts.forEach((p, i) => all.set(p, from[i]));
  return { all, from };
}
const same = (a: Packed, b: Packed, i: number) => {
  const [x, y] = [a.from[i], b.from[i]];
  const n = a.from[i + 1] - x;
  if (b.from[i + 1] - y !== n) return false;
  for (let k = 0; k < n; k++) if (a.all[x + k] !== b.all[y + k]) return false;
  return true;
};

/** Builds and packs one tile, with whatever you once dug in it. */
export async function make(
  e: Earth,
  c: number,
  r: number,
  plans: Plans,
  old?: Old,
): Promise<Packed> {
  let mills: Mill[] = [];
  const home = homeAt(c, r);
  e.beyond = null;
  e.slide(0, 0, e.x1 - e.x0);
  if (!old || !home) {
    mills = build(e, c, r, plans);
    return { ...packAll(e), mills, own: [] };
  }
  const cells = new Uint8Array(
    await new Response(
      new Blob([old.cells])
        .stream()
        .pipeThrough(new DecompressionStream("deflate-raw")),
    ).arrayBuffer(),
  );
  let first: Packed | null = null;
  const known = merge(
    e,
    cells,
    {
      version: 0,
      now(to) {
        mills = build(to, c, r, plans);
        first = { ...packAll(to), mills, own: [] };
      },
      before(to, version) {
        if (home === "town") town(to, 7, version);
        else works(to);
      },
      first: [OLD, OLD_Z],
    },
    old.version,
  );
  if (!known) {
    mills = build(e, c, r, plans);
    return { ...packAll(e), mills, own: [] };
  }
  const now: Packed = { ...packAll(e), mills, own: [] };
  for (let i = 0; i < PX * PZ; i++) if (!same(first!, now, i)) now.own.push(i);
  return now;
}
