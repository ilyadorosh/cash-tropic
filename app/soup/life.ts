/* How does a cell decide what it wants? Not by thinking: by how many doors of
   which kind it puts into its wall. These are the rules of that, without the
   picture, so that a test can watch many cells live. */

import { AT } from "./body";

export const SHOP = ["Fe", "Zn", "Ca", "K+", "C", "Lys"];
export const SLOTS = 8;
/** Seconds of one round. */
export const ROUND = 45;
/** Between these two everything works. */
export const LOW = 0.28,
  HIGH = 0.82;
/** What a second uses up, and what one of them brings. With these numbers the
    cell manages 43 of 45 seconds, somebody careful about 34, blind tapping 4. */
const EAT = 0.036,
  GIVE = 0.15;

export type Mote = {
  kind: number;
  x: number;
  y: number;
  a: number;
  seed: number;
  /** The slot whose door has hold of it, and how far through it is. */
  via: number;
  go: number;
  x0: number;
  y0: number;
};
export type Door = {
  kind: number;
  grown: number;
  leaving: boolean;
  busy: number;
};

export class Life {
  stock = SHOP.map(() => 0.55);
  doors: (Door | null)[] = Array(SLOTS).fill(null);
  motes: Mote[] = [];
  air = Array.from({ length: 7 }, (_, i) => ({ k: i / 7, a: i * 2.4 }));
  lipids = 0;
  auto = false;
  /** Seconds played, and seconds in balance. */
  time = 0;
  good = 0;
  begun = false;
  over = false;
  wait = 0;
  w = 0;
  tall = 0;
  R = 100;
  t = 0;
  tell = 0;

  constructor(
    public share: number[],
    public onChange: (l: Life) => void = () => {},
  ) {}
  /** Somebody came through a door. */
  onEat: (kind: number) => void = () => {};

  start(auto: boolean) {
    this.auto = auto;
    this.stock = SHOP.map((_, i) => 0.42 + ((i * 7) % 5) * 0.06);
    this.time = this.good = 0;
    this.over = false;
    this.begun = auto;
    for (const d of this.doors) if (d) d.leaving = true;
    this.onChange(this);
  }

  size(w: number, tall: number) {
    this.w = w;
    this.tall = tall;
    this.R = Math.min(w * 0.3, tall * 0.345);
    const want = Math.round(22 + (w * tall) / 9000);
    while (this.motes.length < want) this.motes.push(this.mote(true));
    this.motes.length = want;
  }

  /** Somebody swims past. Only what is in the soup can. */
  mote(anywhere: boolean): Mote {
    // the blood keeps its mixture: in comes who is missing most
    const swim = SHOP.map(() => 0);
    for (const m of this.motes) swim[m.kind]++;
    let kind = 0,
      most = -Infinity;
    SHOP.forEach((id, i) => {
      const lack = Math.min(1, this.share[AT[id]]) / (swim[i] + 1);
      if (lack * (0.8 + Math.random() * 0.4) > most) {
        most = lack;
        kind = i;
      }
    });
    return {
      kind,
      x: anywhere ? Math.random() * this.w : -20 - Math.random() * 60,
      y: Math.random() * this.tall,
      a: 0,
      seed: Math.random() * 9,
      via: -1,
      go: 0,
      x0: 0,
      y0: 0,
    };
  }

  angle = (slot: number) => (slot / SLOTS) * 2 * Math.PI - Math.PI / 2;
  count = (kind: number) =>
    this.doors.filter((d) => d && !d.leaving && d.kind === kind).length;

  build(kind: number) {
    const open = [0, 4, 2, 6, 1, 5, 3, 7].filter((i) => !this.doors[i]);
    if (!open.length) return false;
    // the second one of a kind looks the other way
    const first = this.doors.findIndex((d) => d?.kind === kind);
    const across = (first + SLOTS / 2) % SLOTS;
    const free = first >= 0 && open.includes(across) ? across : open[0];
    this.doors[free] = { kind, grown: 0, leaving: false, busy: 0.4 };
    this.begun = true;
    this.onChange(this);
    return true;
  }
  remove(slot: number) {
    const d = this.doors[slot];
    if (d) d.leaving = true;
    this.onChange(this);
  }

  step(dt: number) {
    this.t += dt;
    const cx = this.w / 2,
      cy = this.tall / 2,
      R = this.R + 15;
    // it uses up everything, all the time
    const live = this.begun && !this.over;
    if (live) {
      this.time += dt;
      this.stock = this.stock.map((v) => Math.max(0, v - EAT * dt));
      if (this.stock.every((v) => v > LOW && v < HIGH)) this.good += dt;
      if (this.time >= ROUND) {
        this.over = true;
        this.onChange(this);
      }
    }
    this.doors.forEach((d, i) => {
      if (!d) return;
      d.grown += ((d.leaving ? -2.6 : 2.6) * dt) as number;
      if (d.grown > 1) d.grown = 1;
      if (d.grown < 0) this.doors[i] = null;
      d.busy -= dt;
    });
    // the cell's own way: short of it, one more door. Enough, one less.
    if (this.auto && !this.over) {
      this.wait -= dt;
      if (this.wait < 0) {
        this.wait = 0.5;
        const { stock } = this;
        SHOP.map((_, i) => i)
          .sort((a, b) => stock[a] - stock[b])
          .some((i) => stock[i] < [0.5, 0.4][this.count(i)] && this.build(i));
        this.doors.forEach((d, i) => {
          if (d && !d.leaving && this.stock[d.kind] > 0.64) this.remove(i);
        });
      }
    }
    // the blood streams round it, as water does round a pillar
    const U = 34;
    for (const m of this.motes) {
      m.a = Math.sin(this.t * 1.7 + m.seed) * 0.25;
      if (m.via >= 0) {
        m.go += dt * 1.7;
        const d = this.doors[m.via];
        if (m.go >= 1) {
          if (live) this.stock[m.kind] = Math.min(1, this.stock[m.kind] + GIVE);
          this.onEat(m.kind);
          Object.assign(m, this.mote(false));
        } else if (!d && m.go < 0.4) m.via = -1;
        continue;
      }
      const dx = m.x - cx,
        dy = m.y - cy,
        r2 = Math.max(dx * dx + dy * dy, R * R),
        k = (R * R) / r2,
        c = (dx * dx - dy * dy) / r2,
        q = (2 * dx * dy) / r2;
      m.x += (U * (1 - k * c) + Math.sin(this.t * 1.3 + m.seed * 3) * 12) * dt;
      m.y += (-U * k * q + Math.cos(this.t * 1.1 + m.seed * 5) * 14) * dt;
      const r = Math.hypot(m.x - cx, m.y - cy);
      if (r < R + 13) {
        // no door, no way in
        m.x = cx + ((m.x - cx) / r) * (R + 13);
        m.y = cy + ((m.y - cy) / r) * (R + 13);
      }
      if (m.x > this.w + 24) Object.assign(m, this.mote(false));
    }
    this.doors.forEach((d, i) => {
      if (!d || d.leaving || d.grown < 1 || d.busy > 0) return;
      const a = this.angle(i),
        x = cx + Math.cos(a) * (R + 12),
        y = cy + Math.sin(a) * (R + 12);
      let best: Mote | undefined,
        near = Math.max(120, this.w * 0.24) ** 2;
      for (const m of this.motes) {
        if (m.kind !== d.kind || m.via >= 0) continue;
        const e = (m.x - x) ** 2 + (m.y - y) ** 2;
        if (e < near) {
          near = e;
          best = m;
        }
      }
      if (best) {
        best.via = i;
        best.go = 0;
        best.x0 = best.x;
        best.y0 = best.y;
        d.busy = 1.25;
      }
    });
    for (const o of this.air) {
      o.k += dt * 0.16;
      if (o.k > 1) {
        o.k = 0;
        o.a = Math.random() * 7;
      }
    }
    if ((this.tell += dt) > 0.15) {
      this.tell = 0;
      this.onChange(this);
    }
  }
}
