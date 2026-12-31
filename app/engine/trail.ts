import { type Earth, isPaved, NX, NZ, WATER } from "./matter";

const WAYS = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];
/** No single step costs more than this. */
const MOST = 24;

/**
 * The way to one place, from everywhere. It spreads out from the goal like
 * water, a little in every moment, so nobody waits for it. Streets are quicker
 * than meadows, and the middle of a street is better than its edge.
 */
export function createRoute(e: Earth) {
  const cost = new Int32Array(NX * NZ);
  const back = new Int8Array(NX * NZ);
  const high = new Uint8Array(NX * NZ);
  /** Everything that is equally far away waits in the same ring. */
  let rings: number[][] = [];
  let now = 0;
  let waiting = 0;

  /** The ground next to you, under whatever hangs above your head. */
  function floor(x: number, z: number, y: number) {
    const t = e.top(x, z, y + 3);
    return t > y + 2 && !e.solid(x, y + 1, z) ? e.top(x, z, y + 1) : t;
  }
  function look(x: number, z: number, y: number) {
    const t = floor(x, z, y);
    const step = Math.abs(t - y);
    // Dry feet, two steps at most, and room for the head.
    if (step > 2 || e.solid(x, t + 1, z) || e.get(x, t, z) === WATER)
      return null;
    let price = isPaved(e.get(x, t - 1, z)) ? 2 : 6;
    if (step > 1) price += 6;
    // A car needs three cells, and likes five.
    for (const [a, b] of WAYS)
      if (e.solid(x + a, t + 2, z + b)) price += 9;
      else if (e.solid(x + a * 2, t + 2, z + b * 2)) price += 3;
    return { t, price: Math.min(MOST, price) };
  }
  /** Nothing in between, as wide as a car. */
  function clear(x: number, y: number, z: number, to: number[]) {
    const [dx, dy, dz] = [to[0] - x, to[1] - y, to[2] - z];
    const d = Math.hypot(dx, dz) || 1;
    for (let t = 1; t < d; t++)
      for (const side of [-1.2, 0, 1.2])
        if (
          e.solid(
            x + (dx * t - dz * side) / d,
            y + (dy * t) / d + 1.6,
            z + (dz * t + dx * side) / d,
          )
        )
          return false;
    return true;
  }

  return {
    /** A new goal. */
    aim(x: number, y: number, z: number) {
      cost.fill(-1);
      rings = Array.from({ length: MOST + 1 }, () => []);
      const k = Math.floor(x) + NX * Math.floor(z);
      cost[k] = 0;
      high[k] = y;
      back[k] = -1;
      rings[0].push(k);
      now = 0;
      waiting = 1;
    },
    /**
     * Goes on for so many milliseconds, or until it has come well past whoever
     * asks. A slow phone waits a little longer for the way, but never stutters.
     */
    work(ms: number, x: number, z: number) {
      const until = performance.now() + ms;
      let many = 0;
      const you = cost[Math.floor(x) + NX * Math.floor(z)];
      while (waiting && !(you >= 0 && now > you + 120)) {
        if (many++ % 64 === 63 && performance.now() > until) return;
        const ring = rings[now % rings.length];
        const k = ring.pop();
        if (k === undefined) {
          now++;
          continue;
        }
        waiting--;
        if (cost[k] !== now) continue;
        const kx = k % NX;
        const kz = (k - kx) / NX;
        for (let i = 0; i < 4; i++) {
          const [nx, nz] = [kx + WAYS[i][0], kz + WAYS[i][1]];
          if (nx < 3 || nz < 3 || nx > NX - 4 || nz > NZ - 4) continue;
          const n = nx + NX * nz;
          if (cost[n] >= 0 && cost[n] <= now + 2) continue;
          const got = look(nx, nz, high[k]);
          if (!got) continue;
          const sum = now + got.price;
          if (cost[n] >= 0 && cost[n] <= sum) continue;
          cost[n] = sum;
          high[n] = got.t;
          back[n] = (i + 2) % 4;
          rings[sum % rings.length].push(n);
          waiting++;
        }
      }
    },
    /** Where to look for the furthest step that you can see from here. */
    way(x: number, y: number, z: number, most = 18) {
      const all = this.path(x, z, most);
      // Under a bridge the way on top of it is no help.
      if (!all.length || Math.abs(all[0][1] - y) > 3.5) return null;
      let k = all.length - 1;
      while (k > 3 && !clear(x, y, z, all[k])) k -= 2;
      return Math.atan2(all[k][0] - x, all[k][2] - z);
    },
    /** The next steps from here, or nothing as long as nobody knows. */
    path(x: number, z: number, steps: number) {
      let kx = Math.floor(x);
      let kz = Math.floor(z);
      const all: Array<[number, number, number]> = [];
      while (all.length < steps) {
        const k = kx + NX * kz;
        if (cost[k] < 0 || back[k] < 0) break;
        kx += WAYS[back[k]][0];
        kz += WAYS[back[k]][1];
        all.push([kx + 0.5, high[kx + NX * kz], kz + 0.5]);
      }
      return all;
    },
  };
}
