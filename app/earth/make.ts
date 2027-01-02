import { merge } from "../engine/keep";
import { photograph } from "../engine/map";
import { Earth, P, PX, PZ } from "../engine/matter";
import { pack } from "../engine/roam";
import { shape as town } from "./land";
import { build, districtsAt, type Extras, type Plan, type Plans } from "./tile";
import { OLD, OLD_Z } from "./town";
import { shape as works } from "./works";
import { homeAt } from "./world";

/** A land as it was kept before there was a world around it. */
export interface Old {
  cells: ArrayBuffer;
  version?: number;
}
/** One tile, packed: every piece after the other, and where each one starts. */
export interface Tile extends Extras {
  all: Uint8Array;
  from: Uint32Array;
}
export interface Made extends Tile {
  /** From above, for the map. */
  photo: Uint8Array;
  /** What somebody had changed in the old land, piece by piece. */
  own: Array<[i: number, p: Uint8Array]>;
  /** Without its real map a city is open country, until the next time. */
  whole: boolean;
}

/** Where a piece lies, in cells. */
const spot = (i: number) => [(i % PX) * P, Math.floor(i / PX) * P] as const;
function packAll(e: Earth) {
  const from = new Uint32Array(PX * PZ + 1);
  const parts: Uint8Array[] = [];
  for (let i = 0; i < PX * PZ; i++) {
    parts.push(pack(e, ...spot(i)));
    from[i + 1] = from[i] + parts[i].length;
  }
  const all = new Uint8Array(from[PX * PZ]);
  parts.forEach((p, i) => all.set(p, from[i]));
  return { all, from };
}

/** Builds one tile after the other, all of them in the same memory. */
export function createMaker(
  read = async (id: string) => {
    const answer = await fetch(`/maps/${id}.json`);
    if (!answer.ok) throw new Error(`No map of ${id}`);
    return (await answer.json()) as Plan;
  },
) {
  const e = new Earth();
  const plans: Plans = {};
  /** The real streets are only fetched when somebody gets near. */
  async function maps(c: number, r: number) {
    const all = await Promise.allSettled(
      districtsAt(c, r).map(
        async ({ id }) => void (plans[id] ??= await read(id)),
      ),
    );
    return all.every((a) => a.status === "fulfilled");
  }

  return async (c: number, r: number, old?: Old): Promise<Made> => {
    const whole = await maps(c, r);
    const home = homeAt(c, r);
    let tile: Omit<Made, "own" | "whole"> | null = null;
    const now = (to: Earth) => {
      const more = build(to, c, r, plans);
      tile = { ...packAll(to), ...more, photo: photograph(to) };
    };
    const own: Made["own"] = [];
    if (old && home) {
      const cells = new Uint8Array(
        await new Response(
          new Blob([old.cells])
            .stream()
            .pipeThrough(new DecompressionStream("deflate-raw")),
        ).arrayBuffer(),
      );
      const before = (to: Earth, version: number) =>
        home === "town" ? town(to, 7, version) : works(to);
      const grown = { version: 0, now, before, first: [OLD, OLD_Z] as const };
      if (merge(e, cells, grown, old.version)) {
        const { all, from } = tile as unknown as Tile;
        for (let i = 0; i < PX * PZ; i++) {
          const p = pack(e, ...spot(i));
          const was = all.subarray(from[i], from[i + 1]);
          if (p.length !== was.length || p.some((v, k) => v !== was[k]))
            own.push([i, p]);
        }
      }
    }
    if (!tile) now(e);
    return { ...(tile as unknown as Made), own, whole };
  };
}
export type Maker = ReturnType<typeof createMaker>;
