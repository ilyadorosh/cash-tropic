import { along, type Net } from "./streets";

/**
 * The way to somewhere far away, one point for every cell, as the world
 * counts. In between there can be gaps: through the old town, or from the last
 * street to the door. There you find your own way, cell by cell.
 */
interface Point {
  x: number;
  z: number;
  gap: boolean;
}

/** Nobody turns a corner at a right angle. */
function smooth(all: Point[]) {
  return all.map((p, i) => {
    let [x, z, n] = [0, 0, 0];
    for (let k = i - 3; k <= i + 3; k++) {
      const q = all[k];
      if (!q || q.gap !== p.gap) return p;
      [x, z, n] = [x + q.x, z + q.z, n + 1];
    }
    return { x: x / n, z: z / n, gap: p.gap };
  });
}

export function createCourse(net: Net) {
  let all: Point[] = [];
  let i = 0;
  /** How far you are from it, and since when that is too far. */
  let off = 0;
  let lost = 0;

  return {
    /** What for, so that a new goal gets a new way. */
    to: "",
    at: 0,
    clear() {
      all = [];
      this.to = "";
    },
    plan(
      to: string,
      x: number,
      z: number,
      tx: number,
      tz: number,
      now: number,
    ) {
      const legs = net.way(x, z, tx, tz) ?? [];
      all = [];
      i = lost = off = 0;
      for (const { path, from, to } of legs) {
        const long = Math.abs(to - from);
        const dir = Math.sign(to - from);
        const gap = path.kind === "gap";
        // You drive on the right.
        const off = path.kind === "bahn" ? 4 : gap ? 0 : path.half * 0.5;
        for (let d = 0; d <= long; d++) {
          const p = along(path, from + dir * d);
          const [x, z] = [p.x - p.dz * dir * off, p.z + p.dx * dir * off];
          const was = all[all.length - 1];
          // Over a crossing it goes on without a jump.
          const far = was && !gap ? Math.hypot(x - was.x, z - was.z) : 0;
          for (let k = 1; k < far - 0.5; k++)
            all.push({
              x: was.x + ((x - was.x) * k) / far,
              z: was.z + ((z - was.z) * k) / far,
              gap,
            });
          all.push({ x, z, gap });
        }
      }
      all = smooth(all);
      all.push({ x: tx, z: tz, gap: true });
      this.to = to;
      this.at = now;
    },
    /** You moved on. Says whether it is time to look for another way. */
    follow(x: number, z: number, now: number) {
      let best = 1e9;
      // You drive along it, so it is never far from where you were.
      const [a, b] = [Math.max(0, i - 40), Math.min(all.length, i + 160)];
      for (let k = a; k < b; k++) {
        const d =
          Math.hypot(all[k].x - x, all[k].z - z) + Math.abs(k - i) * 0.01;
        if (d < best) [best, i] = [d, k];
      }
      off = best;
      // Between two streets nobody walks in a straight line.
      if (off < (all[i]?.gap ? 45 : 9)) lost = now;
      return now - lost > 1;
    },
    get i() {
      return i;
    },
    /** On a street, and not somewhere between two of them. */
    get on() {
      return off < 9 && !!all[i] && !all[i].gap;
    },
    /** The next points, as long as there is a street. */
    ahead(many: number) {
      const list: Point[] = [];
      for (let k = i + 1; k < all.length && list.length < many; k++) {
        if (all[k].gap) break;
        list.push(all[k]);
      }
      return list;
    },
    /** Where the next street begins, or the goal itself. */
    get next() {
      let k = i;
      while (k < all.length - 1 && all[k].gap) k++;
      return { ...all[k], last: k >= all.length - 1, k };
    },
    /** So many cells are left. */
    get left() {
      return all.length - i;
    },
    /** All that is left of it, for the map. */
    rest: () => all.slice(i),
  };
}
