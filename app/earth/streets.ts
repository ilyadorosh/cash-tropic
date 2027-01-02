import {
  DISTRICTS,
  type District,
  homeAt,
  type Kind,
  roads,
  type Spot,
  type Way,
} from "./world";
import { NX, NZ } from "../engine/matter";

/**
 * Every street and road that is known right now, and where you can turn from
 * one into the other. Cars drive along it, people walk beside it, and it finds
 * the way to another city. It counts in cells from the corner of the world.
 */
export interface Path {
  name: string;
  kind: Kind | "gap";
  half: number;
  x: ArrayLike<number>;
  z: ArrayLike<number>;
  /** How far it is from the start, at every point. */
  s: ArrayLike<number>;
  long: number;
  box: [x0: number, z0: number, x1: number, z1: number];
  /** Where another one begins, ends or crosses, sorted by s. */
  turns: Turn[];
}
export interface Turn {
  s: number;
  to: Path;
  /** Where that is on the other one. */
  at: number;
}
/** A place on a path. */
export interface Stand {
  path: Path;
  s: number;
  far: number;
}
/** One piece of the way to somewhere. */
export interface Leg {
  path: Path;
  from: number;
  to: number;
}

const G = 24;
const key = (i: number, j: number) => (i + 4096) * 8192 + j + 4096;
/** So near the end of a street has to be to another one to lead into it. */
const JOIN = 3.4;
/** Roads from the country end somewhere near the first street of a city. */
const REACH = 9;
/** How quickly you get along there, in cells per second. */
const PACE: Record<Path["kind"], number> = {
  bahn: 62,
  road: 54,
  main: 42,
  side: 30,
  alley: 14,
  gap: 9,
};

/** Where it is after so many cells, and which way it goes there. */
export function along(p: Path, s: number) {
  let [a, b] = [0, p.s.length - 1];
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (p.s[m] <= s) a = m;
    else b = m;
  }
  const long = p.s[b] - p.s[a] || 1;
  const t = Math.max(0, Math.min(1, (s - p.s[a]) / long));
  const [dx, dz] = [p.x[b] - p.x[a], p.z[b] - p.z[a]];
  const n = Math.hypot(dx, dz) || 1;
  return { x: p.x[a] + dx * t, z: p.z[a] + dz * t, dx: dx / n, dz: dz / n };
}
const made = (
  way: Pick<Way, "name" | "half"> & { kind: Path["kind"] },
  pts: readonly Spot[],
): Path => {
  const s = new Float32Array(pts.length);
  for (let i = 1; i < pts.length; i++)
    s[i] =
      s[i - 1] +
      Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const [xs, zs] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
  return {
    name: way.name,
    kind: way.kind,
    half: way.half,
    x: Float32Array.from(xs),
    z: Float32Array.from(zs),
    s,
    long: s[s.length - 1],
    box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)],
    turns: [],
  };
};
/** The nearest place on one piece of a path. */
function beside(p: Path, i: number, x: number, z: number) {
  const [dx, dz] = [p.x[i + 1] - p.x[i], p.z[i + 1] - p.z[i]];
  const t = Math.max(
    0,
    Math.min(
      1,
      ((x - p.x[i]) * dx + (z - p.z[i]) * dz) / (dx * dx + dz * dz || 1),
    ),
  );
  return {
    far: Math.hypot(x - p.x[i] - dx * t, z - p.z[i] - dz * t),
    s: p.s[i] + (p.s[i + 1] - p.s[i]) * t,
  };
}

export function createNet() {
  const paths = new Map<object, Path>();
  /** Pieces of paths, sorted into squares. */
  const squares = new Map<number, Array<[p: Path, i: number]>>();
  const each = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    f: (k: number) => void,
  ) => {
    for (let j = Math.floor(z0 / G); j <= Math.floor(z1 / G); j++)
      for (let i = Math.floor(x0 / G); i <= Math.floor(x1 / G); i++)
        f(key(i, j));
  };
  const around = (p: Path, i: number, more: number, f: (k: number) => void) =>
    each(
      Math.min(p.x[i], p.x[i + 1]) - more,
      Math.min(p.z[i], p.z[i + 1]) - more,
      Math.max(p.x[i], p.x[i + 1]) + more,
      Math.max(p.z[i], p.z[i + 1]) + more,
      f,
    );

  function join(p: Path, s: number, q: Path, at: number) {
    // Two that run side by side for a while meet only once.
    if (p.turns.some((t) => t.to === q && Math.abs(t.s - s) < 12)) return;
    p.turns.push({ s, to: q, at });
    q.turns.push({ s: at, to: p, at: s });
    p.turns.sort((a, b) => a.s - b.s);
    q.turns.sort((a, b) => a.s - b.s);
  }
  /** Where do these two pieces meet, if they do? */
  function meet(p: Path, i: number, q: Path, k: number) {
    const [ax, az] = [p.x[i], p.z[i]];
    const [bx, bz] = [p.x[i + 1] - ax, p.z[i + 1] - az];
    const [cx, cz] = [q.x[k], q.z[k]];
    const [dx, dz] = [q.x[k + 1] - cx, q.z[k + 1] - cz];
    const over = bx * dz - bz * dx;
    if (Math.abs(over) > 1e-6) {
      const t = ((cx - ax) * dz - (cz - az) * dx) / over;
      const u = ((cx - ax) * bz - (cz - az) * bx) / over;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1)
        return join(
          p,
          p.s[i] + (p.s[i + 1] - p.s[i]) * t,
          q,
          q.s[k] + (q.s[k + 1] - q.s[k]) * u,
        );
    }
    const near = (a: Path, n: number, b: Path, m: number) => {
      const most =
        a.kind === "road" || a.kind === "bahn" ? Math.max(REACH, b.half) : JOIN;
      for (const [end, s] of [
        [0, 0],
        [a.x.length - 1, a.long],
      ]) {
        if (end !== n && end !== n + 1) continue;
        const there = beside(b, m, a.x[end], a.z[end]);
        if (there.far < most) join(a, s, b, there.s);
      }
    };
    near(p, i, q, k);
    near(q, k, p, i);
  }
  function add(of: object, p: Path) {
    paths.set(of, p);
    for (let i = 0; i + 1 < p.x.length; i++) {
      const seen = new Set<string>();
      const names = new Map<Path, number>();
      around(p, i, REACH, (k) =>
        squares.get(k)?.forEach(([q, m]) => {
          if (q === p) return;
          if (!names.has(q)) names.set(q, names.size);
          const id = `${names.get(q)} ${m}`;
          if (seen.has(id)) return;
          seen.add(id);
          meet(p, i, q, m);
        }),
      );
    }
    for (let i = 0; i + 1 < p.x.length; i++)
      around(p, i, 0, (k) => {
        const list = squares.get(k);
        if (list) list.push([p, i]);
        else squares.set(k, [[p, i]]);
      });
  }
  function drop(gone: Set<Path>) {
    paths.forEach((p, of) => gone.has(p) && paths.delete(of));
    squares.forEach((list, k) => {
      const left = list.filter(([p]) => !gone.has(p));
      if (left.length) squares.set(k, left);
      else squares.delete(k);
    });
    paths.forEach((p) => (p.turns = p.turns.filter((t) => !gone.has(t.to))));
  }

  /** Where roads from the country end, in every city and land. */
  const ends = new Map<string, Array<[p: Path, s: number]>>();
  const placeOf = (x: number, z: number) => {
    const d = DISTRICTS.find((d) => within(d, x, z));
    return d ? d.id : homeAt(Math.floor(x / NX), Math.floor(z / NZ));
  };
  roads().forEach((l) => {
    const p: Path = { ...l, ...l.way, x: l.x, z: l.z, s: l.s, turns: [] };
    add(l, p);
    for (const s of [0, p.long]) {
      const { x, z } = along(p, s);
      const at = placeOf(x, z);
      if (at) ends.set(at, [...(ends.get(at) ?? []), [p, s]]);
    }
  });

  /** Where you could get onto a street. The nearest one may lead nowhere. */
  function beginnings(x: number, z: number): Array<[Path, number]> {
    const best = new Map<Path, { s: number; far: number }>();
    for (const most of [50, 100, 300, 900]) {
      each(x - most, z - most, x + most, z + most, (k) =>
        squares.get(k)?.forEach(([p, i]) => {
          const b = beside(p, i, x, z);
          // Nobody gets onto a motorway from a field. But you may be on it.
          if (p.kind === "bahn" && b.far > p.half + 7) return;
          if (b.far < (best.get(p)?.far ?? most)) best.set(p, b);
        }),
      );
      if (best.size) break;
    }
    return [...best]
      .sort((a, b) => a[1].far - b[1].far)
      .slice(0, 7)
      .map(([p, b]) => [p, b.s]);
  }

  return {
    /** Every path there is, for whoever draws a map. */
    all: () => paths.values(),
    /** These are the streets that are known now. */
    sync(list: readonly Way[]) {
      const now = new Set<object>(list);
      const gone = new Set<Path>();
      paths.forEach((p, of) => {
        if (!now.has(of) && !("way" in of)) gone.add(p);
      });
      if (gone.size) drop(gone);
      for (const w of list) if (!paths.has(w)) add(w, made(w, w.pts));
    },
    /** The nearest path, if there is one. */
    near(
      x: number,
      z: number,
      most: number,
      may: (p: Path) => boolean = () => true,
    ): Stand | null {
      let best: Stand | null = null;
      each(x - most, z - most, x + most, z + most, (k) =>
        squares.get(k)?.forEach(([p, i]) => {
          if (!may(p)) return;
          const b = beside(p, i, x, z);
          if (b.far < (best?.far ?? most)) best = { path: p, ...b };
        }),
      );
      return best;
    },
    /** Some pieces of street around here. */
    some(x: number, z: number, most: number) {
      const list: Array<[p: Path, i: number]> = [];
      each(x - most, z - most, x + most, z + most, (k) =>
        list.push(...(squares.get(k) ?? [])),
      );
      return list;
    },
    /**
     * The quickest way from here to there, one piece after the other. Where no
     * street is known there is a gap: straight on, and you find your own way.
     */
    way(x: number, z: number, tx: number, tz: number): Leg[] | null {
      interface Node {
        p: Path;
        s: number;
        cost: number;
        from: Node | null;
        done: boolean;
      }
      const nodes = new Map<Path, Node[]>();
      const on = (p: Path) => {
        let list = nodes.get(p);
        if (!list)
          nodes.set(
            p,
            (list = [...new Set([0, ...p.turns.map((t) => t.s), p.long])].map(
              (s) => ({ p, s, cost: 1e9, from: null, done: false }),
            )),
          );
        return list;
      };
      const free = { name: "", half: 0, kind: "gap" as const };
      const gap = (a: Spot, b: Spot) => made(free, [a, b]);
      /** From a place without a street to every street that is near. */
      const open = (
        ax: number,
        az: number,
        p: Path,
        s: number,
        out: boolean,
      ) => {
        const q = along(p, s);
        const g = out ? gap([ax, az], [q.x, q.z]) : gap([q.x, q.z], [ax, az]);
        return g;
      };
      const links = new Map<Path, Array<{ s: number; to: Path; at: number }>>();
      /** You can get on and off in the middle of a street, too. */
      const stop = (p: Path, s: number) => {
        const list = on(p);
        if (list.some((n) => Math.abs(n.s - s) < 0.01)) return;
        list.push({ p, s, cost: 1e9, from: null, done: false });
        list.sort((a, b) => a.s - b.s);
      };
      const link = (p: Path, s: number, q: Path, at: number) => {
        links.set(p, [...(links.get(p) ?? []), { s, to: q, at }]);
        stop(p, s);
        stop(q, at);
      };
      const first = made(free, [
        [x, z],
        [x, z + 0.01],
      ]);
      const last = made(free, [
        [tx, tz],
        [tx, tz + 0.01],
      ]);
      const leave = (ax: number, az: number, of: Path, out: boolean) => {
        const at = placeOf(ax, az);
        const all: Array<[Path, number]> = [
          ...beginnings(ax, az),
          ...((at && ends.get(at)) || []),
        ];
        for (const [p, s] of all) {
          const g = open(ax, az, p, s, out);
          if (out) {
            link(of, 0, g, 0);
            link(g, g.long, p, s);
          } else {
            link(p, s, g, 0);
            link(g, g.long, of, 0);
          }
        }
        return all.length > 0;
      };
      if (!leave(x, z, first, true) || !leave(tx, tz, last, false)) return null;
      // Through a city whose streets aren't known here.
      ends.forEach((list) =>
        list.forEach(([p, s]) =>
          list.forEach(([q, at]) => {
            if (p === q && s === at) return;
            const [a, b] = [along(p, s), along(q, at)];
            const g = gap([a.x, a.z], [b.x, b.z]);
            link(p, s, g, 0);
            link(g, g.long, q, at);
          }),
        ),
      );

      // Whoever is nearest to the start goes on first.
      const heap: Array<{ cost: number; n: Node }> = [];
      const push = (n: Node) => {
        heap.push({ cost: n.cost, n });
        for (let i = heap.length - 1; i > 0; ) {
          const up = (i - 1) >> 1;
          if (heap[up].cost <= heap[i].cost) break;
          [heap[up], heap[i]] = [heap[i], heap[up]];
          i = up;
        }
      };
      const pull = () => {
        const top = heap[0];
        const end = heap.pop()!;
        if (!heap.length) return top;
        heap[0] = end;
        for (let i = 0; ; ) {
          const [a, b] = [i * 2 + 1, i * 2 + 2];
          let k = i;
          if (a < heap.length && heap[a].cost < heap[k].cost) k = a;
          if (b < heap.length && heap[b].cost < heap[k].cost) k = b;
          if (k === i) return top;
          [heap[k], heap[i]] = [heap[i], heap[k]];
          i = k;
        }
      };
      const go = (n: Node, cost: number, from: Node | null) => {
        if (n.done || cost >= n.cost) return;
        n.cost = cost;
        n.from = from;
        push(n);
      };
      on(first).forEach((n) => go(n, 0, null));
      let end: Node | null = null;
      while (heap.length) {
        const { n } = pull();
        if (n.done) continue;
        n.done = true;
        if (n.p === last) {
          end = n;
          break;
        }
        const list = on(n.p);
        const i = list.indexOf(n);
        for (const m of [list[i - 1], list[i + 1]])
          if (m) go(m, n.cost + Math.abs(m.s - n.s) / PACE[n.p.kind], n);
        for (const t of [...n.p.turns, ...(links.get(n.p) ?? [])]) {
          if (Math.abs(t.s - n.s) > 0.01) continue;
          const m = on(t.to).reduce((a, b) =>
            Math.abs(b.s - t.at) < Math.abs(a.s - t.at) ? b : a,
          );
          go(m, n.cost + 0.15, n);
        }
      }
      if (!end) return null;
      const legs: Leg[] = [];
      for (let n: Node | null = end; n; n = n.from) {
        const leg = legs[0];
        if (leg?.path === n.p) leg.from = n.s;
        else legs.unshift({ path: n.p, from: n.s, to: n.s });
      }
      return legs.filter((l) => Math.abs(l.to - l.from) > 0.5);
    },
  };
}
export type Net = ReturnType<typeof createNet>;

/** Is this place in that city? */
export function within(d: District, x: number, z: number) {
  const [w, n, e, s] = d.reach;
  return (
    x >= d.at[0] + w && x <= d.at[0] + e && z >= d.at[1] + n && z <= d.at[1] + s
  );
}
