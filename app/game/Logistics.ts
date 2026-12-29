// SimCity-style logistics core for Cash Tropic.
//
// Industry (I) makes crates, shops (C) want crates, homes (R) supply workers.
// Trucks carry crates over the road grid; each road tile holds ROAD_CAP trucks,
// so bad layouts jam and good ones pay. Cash comes from deliveries, not clicks.
//
// Pure and deterministic: no DOM, no React. Safe to import anywhere.

export const GW = 36;
export const GH = 28;
export const ROAD_CAP = 3;

export const ROAD = 1;
export const RES = 2;
export const COM = 3;
export const IND = 4;

export type Tool = "road" | "R" | "C" | "I" | "bulldoze";

export const COST: Record<Tool, number> = {
  road: 10,
  R: 25,
  C: 40,
  I: 60,
  bulldoze: 5,
};

const KIND: Record<Exclude<Tool, "bulldoze">, number> = {
  road: ROAD,
  R: RES,
  C: COM,
  I: IND,
};

export const LABELS = [
  { x: 3, y: 22, t: "SÜDSTADT" },
  { x: 14, y: 6, t: "ALTSTADT" },
  { x: 27, y: 22, t: "HAFEN" },
];

export interface Truck {
  path: number[];
  i: number;
  to: number;
  wait: number;
}

const clamp1 = (a: number) => Math.max(-1, Math.min(1, a));

export class Logistics {
  tiles = new Uint8Array(GW * GH);
  level = new Uint8Array(GW * GH); // zones: 0 undeveloped, 1..3
  stock = new Float32Array(GW * GH); // I: crates ready, C: unmet need
  sent = new Float32Array(GW * GH); // C: crates already on the way
  occ = new Uint8Array(GW * GH); // trucks per road tile
  heat = new Float32Array(GW * GH); // smoothed congestion 0..1
  trucks: Truck[] = [];

  cash = 6000;
  delivered = 0;
  lost = 0;
  t = 0;
  rate = 0; // deliveries per 100 ticks
  workers = 0;
  jobs = 0;
  demand = { R: 0.3, C: 0, I: 0 };

  private rng = 1337;
  private recent: number[] = [];

  constructor() {
    this.seed();
  }

  private rand() {
    this.rng = (this.rng * 1664525 + 1013904223) >>> 0;
    return this.rng / 4294967296;
  }

  private put(kind: number, x: number, y: number, level = 0) {
    this.tiles[y * GW + x] = kind;
    this.level[y * GW + x] = level;
  }

  // Three districts and the first road stubs. The gaps are the tutorial.
  private seed() {
    for (let y = 19; y <= 21; y++) {
      this.put(RES, 4, y, 1);
      this.put(ROAD, 5, y);
    }
    for (let x = 6; x <= 10; x++) this.put(ROAD, x, 21);
    for (let x = 14; x <= 17; x++) {
      this.put(COM, x, 8, 1);
      this.put(ROAD, x, 9);
    }
    for (let y = 18; y <= 20; y++) {
      this.put(IND, 30, y, 1);
      this.put(ROAD, 29, y);
    }
  }

  nb(i: number): number[] {
    const x = i % GW;
    const y = (i / GW) | 0;
    const o: number[] = [];
    if (x > 0) o.push(i - 1);
    if (x < GW - 1) o.push(i + 1);
    if (y > 0) o.push(i - GW);
    if (y < GH - 1) o.push(i + GW);
    return o;
  }

  access(i: number) {
    return this.nb(i).some((n) => this.tiles[n] === ROAD);
  }

  /** Returns an error string for the HUD, or null. Occupied tiles are skipped quietly. */
  build(tool: Tool, x: number, y: number): string | null {
    if (x < 0 || y < 0 || x >= GW || y >= GH) return null;
    const i = y * GW + x;
    if (tool === "bulldoze") {
      if (!this.tiles[i]) return null;
      if (this.cash < COST.bulldoze) return "Not enough cash";
      this.cash -= COST.bulldoze;
      this.tiles[i] = 0;
      this.level[i] = 0;
      this.stock[i] = 0;
      this.sent[i] = 0;
      this.occ[i] = 0;
      this.heat[i] = 0;
      return null;
    }
    if (this.tiles[i]) return null;
    if (this.cash < COST[tool]) return "Not enough cash";
    this.cash -= COST[tool];
    this.tiles[i] = KIND[tool];
    this.level[i] = 0;
    return null;
  }

  step() {
    this.t++;
    const t = this.t;
    const n = GW * GH;

    if (t % 5 === 0) this.census();

    if (t % 2 === 0) {
      const prod =
        this.jobs > 0
          ? Math.min(1, Math.max(0.25, this.workers / this.jobs))
          : 0.25;
      for (let i = 0; i < n; i++) {
        const k = this.tiles[i];
        if (k < RES) continue;
        const acc = this.access(i);
        const L = this.level[i];
        if (L > 0 && acc) {
          if (t % 8 === 0 && k === IND) {
            this.stock[i] = Math.min(this.stock[i] + L * prod, 6 * L);
          }
          if (t % 6 === 0 && k === COM) {
            this.stock[i] = Math.min(this.stock[i] + L * 0.8, 5 * L);
          }
          if (t % 20 === 0) this.cash += L * (k === RES ? 0.8 : 1);
        }
        if (t % 10 === 0) {
          const d =
            k === RES
              ? this.demand.R
              : k === COM
                ? this.demand.C
                : this.demand.I;
          if (acc) {
            if (L === 0 && this.rand() < 0.5) this.level[i] = 1;
            else if (L > 0 && L < 3 && d > 0.15 && this.rand() < 0.15 * d) {
              this.level[i] = L + 1;
            }
          } else if (L > 0 && this.rand() < 0.1) {
            this.level[i] = L - 1;
          }
        }
      }
    }

    if (t % 3 === 0) this.dispatch();
    this.move();

    let roads = 0;
    for (let i = 0; i < n; i++) {
      if (this.tiles[i] !== ROAD) continue;
      roads++;
      this.heat[i] += (this.occ[i] / ROAD_CAP - this.heat[i]) * 0.08;
    }
    this.cash -= roads * 0.02;

    if (t % 20 === 0) {
      while (this.recent.length && this.recent[0] < t - 100)
        this.recent.shift();
      this.rate = this.recent.length;
    }
  }

  private census() {
    let w = 0;
    let j = 0;
    let shops = 0;
    let need = 0;
    let supply = 0;
    for (let i = 0; i < GW * GH; i++) {
      const k = this.tiles[i];
      const L = this.level[i];
      if (k < RES || !L || !this.access(i)) continue;
      if (k === RES) w += L;
      else j += L;
      if (k === COM) {
        shops += L;
        need += this.stock[i];
      }
      if (k === IND) supply += this.stock[i];
    }
    this.workers = w;
    this.jobs = j;
    this.demand = {
      R: j ? clamp1((j - w) / (j + 4)) : 0.3,
      C: clamp1((w * 1.2 - shops) / (w + 4)),
      I: clamp1((need - supply) / (need + supply + 6)),
    };
  }

  private dispatch() {
    for (let s = 0; s < GW * GH; s++) {
      if (this.tiles[s] !== IND || this.stock[s] < 1) continue;
      const hit = this.route(s);
      if (!hit) continue;
      this.stock[s] -= 1;
      this.sent[hit.to] += 1;
      this.occ[hit.path[0]]++;
      this.trucks.push({ path: hit.path, i: 0, to: hit.to, wait: 0 });
    }
  }

  // BFS over free road tiles from a factory to the nearest shop with unmet need.
  private route(s: number): { path: number[]; to: number } | null {
    const par = new Int16Array(GW * GH).fill(-2);
    const q: number[] = [];
    for (const r of this.nb(s)) {
      if (this.tiles[r] === ROAD && this.occ[r] < ROAD_CAP) {
        par[r] = -1;
        q.push(r);
      }
    }
    for (let h = 0; h < q.length; h++) {
      const u = q[h];
      const ns = this.nb(u);
      for (const v of ns) {
        if (
          this.tiles[v] === COM &&
          this.level[v] > 0 &&
          this.stock[v] - this.sent[v] >= 1
        ) {
          const path: number[] = [];
          for (let p = u; p !== -1; p = par[p]) path.push(p);
          path.reverse();
          return { path, to: v };
        }
      }
      for (const v of ns) {
        if (this.tiles[v] === ROAD && par[v] === -2) {
          par[v] = u;
          q.push(v);
        }
      }
    }
    return null;
  }

  private move() {
    const keep: Truck[] = [];
    for (const tr of this.trucks) {
      const cur = tr.path[tr.i];
      const nx = tr.path[tr.i + 1];
      const drop = () => {
        if (this.occ[cur] > 0) this.occ[cur]--;
        if (this.tiles[tr.to] === COM) {
          this.sent[tr.to] = Math.max(0, this.sent[tr.to] - 1);
        }
        this.lost++;
      };
      if (this.tiles[cur] !== ROAD || this.tiles[tr.to] !== COM) {
        drop();
        continue;
      }
      if (nx === undefined) {
        this.occ[cur]--;
        this.stock[tr.to] = Math.max(0, this.stock[tr.to] - 1);
        this.sent[tr.to] = Math.max(0, this.sent[tr.to] - 1);
        this.cash += 6 + tr.path.length * 0.25; // longer hauls pay more
        this.delivered++;
        this.recent.push(this.t);
        continue;
      }
      if (this.tiles[nx] !== ROAD) {
        drop();
      } else if (this.occ[nx] < ROAD_CAP) {
        this.occ[cur]--;
        this.occ[nx]++;
        tr.i++;
        tr.wait = 0;
        keep.push(tr);
      } else if (++tr.wait > 80) {
        drop(); // gridlock: crate lost
      } else {
        keep.push(tr);
      }
    }
    this.trucks = keep;
  }
}
