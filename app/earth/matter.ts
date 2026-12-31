/**
 * A block of ground, 1152 by 928 metres and 192 high, in cells of 2 metres.
 * Nothing is ever made or lost: what you dig is in your load until you put it
 * somewhere, and what you build is made from it.
 */
export const NX = 576;
/** The first lands ended here. The town begins behind it. */
export const OLD = 320;
export const NY = 96;
export const NZ = 464;
/** And here, before there was a campus. */
export const OLD_Z = 320;
/** One cell holds eight cubic metres. */
export const CUBIC = 8;
/** Work is done, and sent to the graphics card, in blocks of 8 cells. */
export const B = 8;
export const BX = NX / B;
export const BY = NY / B;
export const BZ = NZ / B;

export const AIR = 0;
export const ROCK = 1;
export const SOIL = 2;
export const GRASS = 3;
export const DIRT = 4;
export const WATER = 5;
export const CONCRETE = 6;
export const STEEL = 7;
export const GLASS = 8;
export const ROOF = 9;
export const WOOD = 10;
export const LEAF = 11;
export const ROAD = 12;
/** What is left of a house: it falls and slides like dirt. */
export const RUBBLE = 13;
export const STONE = 14;
export const CREAM = 15;
export const OCHRE = 16;
export const ROSE = 17;
export const SAGE = 18;
export const TIMBER = 19;
/** The five walls above, with a window in them. */
export const WINDOW = 5;
export const COPPER = 25;
export const LAMP = 26;
export const BLUE = 27;
/** Roads and rails. The lines and tracks join up with their neighbours. */
export const ASPHALT = 28;
export const LANE = 29;
export const EDGE = 30;
export const RAIL = 31;
/** Fields: ripe, and freshly ploughed. */
export const WHEAT = 32;
export const PLOUGH = 33;
/** What factories are made of. */
export const BRICK = 34;
export const PANES = 35;
export const SHEET = 36;
/** Iron, straight from the furnace. It glows. */
export const HOT = 37;
/** The highest number that means something. */
export const LAST = HOT;
/** What you drive on fast. */
export const isPaved = (m: number) => m === ROAD || (m >= ASPHALT && m <= RAIL);
/** Lies on the ground, and is loose as soon as the ground is gone. */
const isLaid = (m: number) =>
  m === SOIL || m === GRASS || m === ROAD || (m >= ASPHALT && m <= PLOUGH);

/** The most the machines can carry between them. */
export const HOLD = 45_000;

export const at = (x: number, y: number, z: number) => x + NX * (y + NY * z);
export const inside = (x: number, y: number, z: number) =>
  x >= 0 && y >= 0 && z >= 0 && x < NX && y < NY && z < NZ;
export const isBuilt = (m: number) =>
  (m >= CONCRETE && m <= ROOF) || (m >= STONE && m <= BLUE) || m >= BRICK;
const open = (m: number) => m === AIR || m === WATER;
/** Lies on something. It carries what is on it, if it is carried itself. */
const loose = (m: number) =>
  !open(m) && !isBuilt(m) && m !== ROCK && m !== SOIL;
/** What was there before anybody built, or was dug out of it. */
export const isGround = (m: number) =>
  m === ROCK || m === SOIL || m === GRASS || m === DIRT;

const SIDES = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;

/** How far a wall or a floor can reach out from what holds it. */
const REACH = 28;
/** How many cells one cell on the ground can carry. */
const BEAR = 1000;
/** The further out a cell hangs, the heavier it weighs on its foot. */
const LEVER = 0.5;
/**
 * What a wall or a pillar can hold: so many cells, so far out, and so far out
 * on average. The wider it stands, the more. Every building that comes with the
 * game stays well below, so this is about what is left when you were there.
 */
const STANDS = {
  many: (feet: number) => 300 + 60 * feet,
  out: (feet: number) => 7 + 0.75 * feet,
  lean: 4.2,
  /** Held from both sides it reaches so much further, as a bridge does. */
  span: 2,
  /** A small bridge, a lamp or a crane may do as it likes. */
  slight: 150,
};
/** Larger than this, a building is taken to stand, if it touches the ground. */
const VAST = 24_000;

export interface Piece {
  w: number;
  h: number;
  d: number;
  cells: Uint8Array;
  /** How much matter it takes. */
  cost: number;
}

export class Earth {
  readonly cells = new Uint8Array(NX * NY * NZ);
  load = 0;
  /** Blocks whose picture is out of date. */
  readonly dirty = new Set<number>();
  /** Counts every change, so saving knows whether there is anything new. */
  changes = 0;
  /** How much of what was built you have knocked down. */
  razed = 0;
  /** What came down lately, for whoever wants to show the dust. */
  readonly falls: Array<{ x: number; y: number; z: number; n: number }> = [];
  /** Walls that lost a neighbour, and have to be looked at. */
  private shaky = new Set<number>();
  private ticks = 0;
  private checkAt = 0;
  /** While somebody builds: what was there before, so it can be taken back. */
  log: Map<number, number> | null = null;
  /** Walls that somebody put there by hand, where no map knows about them. */
  laid: Set<number> | null = null;
  /** Where somebody dug or laid something, in blocks of eight by eight. What
   * falls down by itself leaves no trace here. */
  private hands = new Set<number>();
  /** Hears of every change made here, for those who dig along. */
  onPut?: (i: number, was: number, m: number) => void;
  private awake = new Uint8Array(BX * BY * BZ);
  private next = new Uint8Array(BX * BY * BZ);
  private luck = 1234567;

  /** A fast die. The same digging always slides the same way. */
  private roll() {
    this.luck ^= this.luck << 13;
    this.luck ^= this.luck >>> 17;
    this.luck ^= this.luck << 5;
    return this.luck >>> 0;
  }

  get(x: number, y: number, z: number) {
    // The block stands in a box nobody can fall out of.
    if (y >= NY) return AIR;
    return inside(x, y, z) ? this.cells[at(x, y, z)] : ROCK;
  }
  solid(x: number, y: number, z: number) {
    return !open(this.get(Math.floor(x), Math.floor(y), Math.floor(z)));
  }

  private put(x: number, y: number, z: number, m: number) {
    const i0 = at(x, y, z);
    const was = this.cells[i0];
    if (this.log && !this.log.has(i0)) this.log.set(i0, was);
    this.cells[i0] = m;
    this.changes++;
    this.onPut?.(i0, was, m);
    if (this.laid && isBuilt(m) && !isBuilt(was)) this.laid.add(i0);
    if (open(m) && !open(was)) this.miss(x, y, z, isBuilt(was));
    this.dirty.add((x >> 3) + BX * ((y >> 3) + BY * (z >> 3)));
    // Whoever leaned on this cell has to look again.
    for (let i = -1; i < 2; i += 2) {
      this.wake(x + i, y, z);
      this.wake(x, y + i, z);
      this.wake(x, y, z + i);
      this.wake(x + i, y + 1, z);
      this.wake(x, y + 1, z + i);
    }
  }
  private mark(x: number, z: number) {
    this.hands.add((x >> 3) + BX * (z >> 3));
  }
  /** Did anybody lay a hand on this piece of land, or right next to it? */
  touched(x0: number, z0: number, w: number, d: number) {
    for (let z = (z0 >> 3) - 1; z <= ((z0 + d) >> 3) + 1; z++)
      for (let x = (x0 >> 3) - 1; x <= ((x0 + w) >> 3) + 1; x++)
        if (x >= 0 && x < BX && this.hands.has(x + BX * z)) return true;
    return false;
  }
  /** A change somebody else made, with everything that follows from it. */
  edit(i: number, m: number) {
    this.mark(i % NX, Math.floor(i / (NX * NY)));
    this.put(i % NX, Math.floor(i / NX) % NY, Math.floor(i / (NX * NY)), m);
  }
  /** Only the picture of a change. What follows from it happens elsewhere. */
  paint(i: number, m: number) {
    const was = this.cells[i];
    if (was === m) return;
    if (this.log && !this.log.has(i)) this.log.set(i, was);
    this.cells[i] = m;
    this.changes++;
    const x = i % NX;
    const y = Math.floor(i / NX) % NY;
    const z = Math.floor(i / (NX * NY));
    this.dirty.add((x >> 3) + BX * ((y >> 3) + BY * (z >> 3)));
  }
  /** Something was put down or picked up here: does all of it still hold? */
  stir(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    for (let z = z0 - 1; z <= z1 + 1; z++)
      for (let y = Math.max(0, y0 - 1); y <= y1 + 1; y++)
        for (let x = x0 - 1; x <= x1 + 1; x++) {
          if (!inside(x, y, z)) continue;
          this.wake(x, y, z);
          if (isBuilt(this.cells[at(x, y, z)])) this.shaky.add(at(x, y, z));
        }
  }
  private wake(x: number, y: number, z: number) {
    if (inside(x, y, z))
      this.next[(x >> 3) + BX * ((y >> 3) + BY * (z >> 3))] = 1;
  }

  /** Something is gone here. Whatever is built around it may have leaned on it. */
  private miss(x: number, y: number, z: number, wall: boolean) {
    if (this.shaky.size > 4000) return;
    const look = (x: number, y: number, z: number) => {
      if (inside(x, y, z) && isBuilt(this.cells[at(x, y, z)]))
        this.shaky.add(at(x, y, z));
    };
    look(x, y + 1, z);
    if (!wall) return;
    look(x, y - 1, z);
    SIDES.forEach(([dx, dz]) => look(x + dx, y, z + dz));
  }

  /** The first thing over or under this cell that isn't just lying there. */
  private past(i: number, step: number) {
    let j = i + step;
    while (j >= 0 && j < this.cells.length && loose(this.cells[j])) j += step;
    return j;
  }
  /** It stands on the ground, or on what lies on it. Rubble in the air doesn't
   * count: or a house would stand on its own rubble. */
  private rests(i: number) {
    if (Math.floor(i / NX) % NY === 0) return true;
    const m = this.cells[this.past(i, -NX)];
    // A ship lies on the water, and that is fine.
    return m === ROCK || m === SOIL || m === WATER;
  }

  /**
   * Does it still stand? Every wall hands its weight down to the ground, by
   * the shortest way. Too far out, or too much on one foot, and it comes down.
   */
  private statics() {
    const { cells } = this;
    // Some of them were taken away themselves since.
    let first = this.shaky.values().next();
    while (!first.done && !isBuilt(cells[first.value])) {
      this.shaky.delete(first.value);
      first = this.shaky.values().next();
    }
    if (first.done) return;
    const all: number[] = [];
    const id = new Map<number, number>();
    const add = (i: number) => {
      if (id.has(i) || !isBuilt(cells[i])) return;
      id.set(i, all.length);
      all.push(i);
    };
    add(first.value);
    this.shaky.delete(first.value);
    // Six neighbours, as steps in the list, with the edges of the world in mind.
    const next = (i: number, f: (j: number, way: number) => void) => {
      const x = i % NX;
      const y = Math.floor(i / NX) % NY;
      const z = Math.floor(i / (NX * NY));
      if (y + 1 < NY) f(this.past(i, NX), 0);
      if (y > 0) f(this.past(i, -NX), 1);
      if (x > 0) f(i - 1, 1);
      if (x + 1 < NX) f(i + 1, 1);
      if (z > 0) f(i - NX * NY, 1);
      if (z + 1 < NZ) f(i + NX * NY, 1);
    };
    for (let k = 0; k < all.length && all.length < VAST; k++) next(all[k], add);
    // The larger the building, the longer until the next look.
    this.checkAt = this.ticks + 6 + Math.ceil(all.length / 400);
    // All of them were looked at now, so nobody asks again.
    all.forEach((i) => this.shaky.delete(i));
    if (!all.length || all.length >= VAST) return;

    const n = all.length;
    const feet: number[] = [];
    all.forEach((i, k) => {
      let held = this.rests(i);
      // A tunnel is held by the rock around it, a cellar by the ground.
      if (!held)
        next(i, (j) => {
          if (cells[j] === ROCK || cells[j] === SOIL) held = true;
        });
      if (held) feet.push(k);
    });
    const far = new Uint8Array(n).fill(255);
    const foot = new Int32Array(n);
    const load = new Float32Array(n);
    const order: number[] = [];
    let now = feet;
    now.forEach((k) => {
      far[k] = 0;
      foot[k] = k;
    });
    for (let d = 0; d <= REACH && now.length; d++) {
      const later: number[] = [];
      for (let q = 0; q < now.length; q++) {
        const k = now[q];
        if (far[k] !== d) continue;
        order.push(k);
        load[foot[k]] += 1 + d * LEVER;
        next(all[k], (j, way) => {
          const o = id.get(j);
          if (o === undefined || far[o] <= d + way) return;
          far[o] = d + way;
          foot[o] = foot[k];
          (way ? later : now).push(o);
        });
      }
      now = later;
    }
    // Where it is too much, the outermost cells let go first.
    for (let q = order.length - 1; q >= 0; q--) {
      const k = order[q];
      if (load[foot[k]] <= BEAR || far[k] === 0) continue;
      load[foot[k]] -= 1 + far[k] * LEVER;
      far[k] = 255;
    }
    // Feet that stand side by side carry together. What hangs on them has to be
    // above them, more or less. A block of flats doesn't hang on one corner.
    const group = new Int32Array(n).fill(-1);
    const wide: number[] = [];
    const lean: number[] = [];
    const held: number[] = [];
    feet.forEach((k0) => {
      if (group[k0] >= 0) return;
      const g = lean.length;
      lean.push(0);
      held.push(0);
      const row = [k0];
      group[k0] = g;
      // The list grows while it is read, until all of the wall is in it.
      for (let q = 0; q < row.length; q++)
        next(all[row[q]], (j) => {
          const o = id.get(j);
          if (o === undefined || far[o] !== 0 || foot[o] !== o || group[o] >= 0)
            return;
          group[o] = g;
          row.push(o);
        });
      wide.push(row.length);
    });
    // Feet that hold the same thing from several sides belong together.
    const same = wide.map((_, g) => g);
    const top = (g: number) => {
      while (same[g] !== g) g = same[g] = same[same[g]];
      return g;
    };
    order.forEach((k) => {
      if (far[k] > REACH) return;
      next(all[k], (j) => {
        const o = id.get(j);
        if (o === undefined || far[o] > REACH) return;
        same[top(group[foot[o]])] = top(group[foot[k]]);
      });
    });
    // How wide they stand, and where the middle is of what they hold.
    const box = wide.map(() => [Infinity, Infinity, -Infinity, -Infinity]);
    const mids = wide.map(() => [0, 0, 0]);
    const spot = (k: number) => [all[k] % NX, Math.floor(all[k] / (NX * NY))];
    const weigh = (k: number, by: 1 | -1) => {
      const g = group[foot[k]];
      const [x, z] = spot(k);
      const mid = mids[top(g)];
      mid[0] += x * by;
      mid[1] += z * by;
      mid[2] += by;
      lean[g] += far[k] * by;
      held[g] += by;
    };
    order.forEach((k) => {
      if (far[k] > REACH) return;
      weigh(k, 1);
      if (far[k]) return;
      const [x, z] = spot(k);
      const b = box[top(group[k])];
      b[0] = Math.min(b[0], x);
      b[1] = Math.min(b[1], z);
      b[2] = Math.max(b[2], x);
      b[3] = Math.max(b[3], z);
    });
    const ends = wide.map(() => 0);
    same.forEach((_, g) => ends[top(g)]++);
    // Held from two sides and with its middle between them, it is a bridge.
    const spans = (g: number) => {
      const t = top(g);
      const [x0, z0, x1, z1] = box[t];
      const [x, z, m] = mids[t];
      return (
        ends[t] > 1 &&
        x / m >= x0 - 1 &&
        x / m <= x1 + 1 &&
        z / m >= z0 - 1 &&
        z / m <= z1 + 1
      );
    };
    for (let q = order.length - 1; q >= 0; q--) {
      const k = order[q];
      if (far[k] > REACH || far[k] === 0) continue;
      const g = group[foot[k]];
      const more = spans(g) ? STANDS.span : 1;
      if (
        held[g] <= STANDS.slight ||
        (far[k] <= STANDS.out(wide[g]) * more &&
          lean[g] <= STANDS.lean * more * held[g] &&
          held[g] <= STANDS.many(wide[g]))
      )
        continue;
      weigh(k, -1);
      far[k] = 255;
    }
    const down = all.filter((_, k) => far[k] > REACH);
    if (!down.length) return;
    this.razed += down.length;
    const mid = [0, 0, 0];
    down.forEach((i) => {
      const x = i % NX;
      const y = Math.floor(i / NX) % NY;
      const z = Math.floor(i / (NX * NY));
      this.put(x, y, z, RUBBLE);
      mid[0] += x / down.length;
      mid[1] += y / down.length;
      mid[2] += z / down.length;
    });
    this.falls.push({ x: mid[0], y: mid[1], z: mid[2], n: down.length });
    if (this.falls.length > 20) this.falls.shift();
  }

  /**
   * Walks through the whole land, a little in every moment, up from the ground
   * through every wall. What it can't reach that way hangs in the air: it came
   * out of a save, or what it lay on has slid away. Then it is looked at.
   */
  private *patrol(): Generator<void> {
    const { cells } = this;
    const been = new Uint32Array((NX * NY * NZ + 31) >> 5);
    const isNew = (i: number) => {
      const bit = 1 << (i & 31);
      if (been[i >> 5] & bit) return false;
      been[i >> 5] |= bit;
      return true;
    };
    const past = this.past.bind(this);
    const way: number[] = [];
    let busy = 0;
    /** Everything that hangs together with what is in the list. */
    const spread = function* (found?: number[]) {
      while (way.length) {
        const i = way.pop()!;
        found?.push(i);
        const x = i % NX;
        const y = Math.floor(i / NX) % NY;
        const z = Math.floor(i / (NX * NY));
        const go = (j: number) => {
          if (isBuilt(cells[j]) && isNew(j)) way.push(j);
        };
        if (y + 1 < NY) go(past(i, NX));
        if (y > 0) go(past(i, -NX));
        if (x > 0) go(i - 1);
        if (x + 1 < NX) go(i + 1);
        if (z > 0) go(i - NX * NY);
        if (z + 1 < NZ) go(i + NX * NY);
        if (++busy % 4000 === 0) yield;
      }
    };
    const ground = (m: number) => m === ROCK || m === SOIL;
    const slice = NX * NY;
    for (let z = 0; z < NZ; z++) {
      for (let i = z * slice; i < (z + 1) * slice; i++) {
        if (!isBuilt(cells[i])) continue;
        if (
          !this.rests(i) &&
          !ground(cells[i - 1]) &&
          !ground(cells[i + 1]) &&
          !ground(cells[i - slice]) &&
          !ground(cells[i + slice])
        )
          continue;
        if (isNew(i)) way.push(i);
      }
      if (z % 3 === 2) yield;
      yield* spread();
    }
    for (let z = 0; z < NZ; z++) {
      for (let i = z * slice; i < (z + 1) * slice; i++) {
        if (!isBuilt(cells[i]) || !isNew(i)) continue;
        way.push(i);
        const all: number[] = [];
        yield* spread(all);
        // A sign or a hook may hang on a rope that is too thin to be seen.
        if (all.length <= 16) continue;
        if (all.length < VAST) this.shaky.add(i);
        // Too much to come down in one moment. So it crumbles, bit by bit.
        else
          for (let k = 0; k < all.length; k++) {
            const j = all[k];
            const y = Math.floor(j / NX) % NY;
            if (isBuilt(cells[j])) {
              this.put(j % NX, y, Math.floor(j / (NX * NY)), RUBBLE);
              this.razed++;
            }
            if (k % 1500 === 1499) yield;
          }
      }
      if (z % 3 === 2) yield;
    }
  }
  private round: Generator<void> | null = null;
  private roundAt = 0;
  private roundOf = -1;
  private walk() {
    if (!this.round) {
      if (this.ticks < this.roundAt || this.changes === this.roundOf) return;
      this.roundOf = this.changes;
      this.round = this.patrol();
    }
    if (!this.round.next().done) return;
    this.round = null;
    this.roundAt = this.ticks + 600;
  }

  /** One moment of falling and flowing. Returns how many blocks were busy. */
  step() {
    if (++this.ticks >= this.checkAt) this.statics();
    this.walk();
    const now = this.next;
    this.next = this.awake.fill(0);
    this.awake = now;
    let busy = 0;
    const flip = this.roll() & 1;
    for (let by = 0; by < BY; by++)
      for (let bz = 0; bz < BZ; bz++)
        for (let bx = 0; bx < BX; bx++) {
          if (!now[bx + BX * (by + BY * bz)]) continue;
          busy++;
          for (let y = by * B; y < by * B + B; y++)
            for (let k = 0; k < B; k++) {
              const z = bz * B + (flip ? k : B - 1 - k);
              for (let j = 0; j < B; j++)
                this.move(bx * B + (flip ? j : B - 1 - j), y, z);
            }
        }
    return busy;
  }

  private move(x: number, y: number, z: number) {
    const { cells } = this;
    const i = at(x, y, z);
    const m = cells[i];
    if (
      m === AIR ||
      m === ROCK ||
      y === 0 ||
      (m > WATER && m !== RUBBLE && !isLaid(m))
    )
      return;
    const below = cells[i - NX];
    if (isLaid(m)) {
      // Packed ground holds until you take away what it stands on.
      if (open(below)) this.put(x, y, z, DIRT);
      return;
    }
    if (m === DIRT || m === RUBBLE) {
      if (open(below)) {
        let to = y - 1;
        // A house comes down slower than sand, and not all of it at once.
        if (m === RUBBLE && this.roll() % 3) return this.wake(x, y, z);
        // The further it can fall, the faster it goes.
        while (
          m === DIRT &&
          y - to < 3 &&
          to > 0 &&
          cells[at(x, to - 1, z)] === AIR
        )
          to--;
        this.swap(x, y, z, x, to, z);
        return;
      }
      const first = this.roll();
      for (let k = 0; k < 4; k++) {
        const [dx, dz] = SIDES[(first + k) & 3];
        if (
          inside(x + dx, y, z + dz) &&
          open(cells[at(x + dx, y, z + dz)]) &&
          open(cells[at(x + dx, y - 1, z + dz)])
        )
          return this.swap(x, y, z, x + dx, y - 1, z + dz);
      }
      return;
    }
    // Water: down, else towards the nearest edge, else where it is pushed.
    if (below === AIR) return this.swap(x, y, z, x, y - 1, z);
    const pushed = y + 1 < NY && cells[i + NX] === WATER;
    const first = this.roll();
    for (let k = 0; k < 4; k++) {
      const [dx, dz] = SIDES[(first + k) & 3];
      for (let far = 1; far < 6; far++) {
        const nx = x + dx * far;
        const nz = z + dz * far;
        if (!inside(nx, y, nz) || cells[at(nx, y, nz)] !== AIR) break;
        if (pushed || cells[at(nx, y - 1, nz)] === AIR)
          return this.swap(x, y, z, x + dx, y, z + dz);
      }
    }
  }
  private swap(
    x: number,
    y: number,
    z: number,
    x2: number,
    y2: number,
    z2: number,
  ) {
    const a = this.cells[at(x, y, z)];
    const b = this.cells[at(x2, y2, z2)];
    this.put(x, y, z, b);
    this.put(x2, y2, z2, a);
  }

  /** Takes one cell into the load. */
  take(x: number, y: number, z: number) {
    if (!inside(x, y, z) || y === 0 || this.load >= HOLD) return false;
    const m = this.cells[at(x, y, z)];
    if (open(m)) return false;
    this.mark(x, z);
    this.put(x, y, z, AIR);
    this.load++;
    if (m === WOOD) this.fell(x, y, z);
    return true;
  }
  /** Puts one cell from the load into the world. Water makes way, upwards. */
  give(x: number, y: number, z: number, m: number) {
    if (!inside(x, y, z) || this.load < 1) return false;
    const old = this.cells[at(x, y, z)];
    if (!open(old)) return false;
    if (old === WATER) {
      let up = y + 1;
      while (up < NY && this.cells[at(x, up, z)] !== AIR) up++;
      if (up >= NY) return false;
      this.put(x, up, z, WATER);
    }
    this.mark(x, z);
    this.put(x, y, z, m);
    this.load--;
    return true;
  }
  /** Turns a cell into another matter, one for one. */
  turn(x: number, y: number, z: number, m: number) {
    if (inside(x, y, z) && !open(this.cells[at(x, y, z)])) {
      this.put(x, y, z, m);
      return true;
    }
    return false;
  }

  /** A tree without a foot comes down. */
  private fell(x: number, y: number, z: number) {
    const seen = new Set<number>();
    const list: number[][] = [];
    const look = (x: number, y: number, z: number) => {
      if (!inside(x, y, z) || seen.has(at(x, y, z))) return;
      const m = this.cells[at(x, y, z)];
      if (m !== WOOD && m !== LEAF) return;
      seen.add(at(x, y, z));
      list.push([x, y, z]);
    };
    const around = (x: number, y: number, z: number) => {
      look(x, y + 1, z);
      look(x, y - 1, z);
      SIDES.forEach(([dx, dz]) => look(x + dx, y, z + dz));
    };
    around(x, y, z);
    for (let i = 0; i < list.length; i++) {
      const [a, b, c] = list[i];
      const under = this.get(a, b - 1, c);
      const wood = this.cells[at(a, b, c)] === WOOD;
      // Still standing, or a whole forest: leave it.
      if (
        list.length > 700 ||
        (wood && !open(under) && under !== WOOD && under !== LEAF)
      )
        return;
      around(a, b, c);
    }
    list.forEach(([a, b, c]) => this.put(a, b, c, DIRT));
  }

  /** Eats a ball. Returns how much came out. */
  eat(cx: number, cy: number, cz: number, r: number, most = Infinity) {
    let n = 0;
    // From the top, so nothing hangs.
    for (let y = Math.floor(cy + r); y >= cy - r && n < most; y--)
      for (let z = Math.ceil(cz - r); z <= cz + r && n < most; z++)
        for (let x = Math.ceil(cx - r); x <= cx + r && n < most; x++)
          if (
            (x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2 <= r * r &&
            this.take(x, y, z)
          )
            n++;
    return n;
  }
  /** Pours loose dirt out of the load. */
  pour(cx: number, cy: number, cz: number, r: number, most: number) {
    let n = 0;
    for (let i = 0; i < most * 3 && n < most; i++) {
      const a = (this.roll() % 6283) / 1000;
      const far = Math.sqrt((this.roll() % 1000) / 1000) * r;
      if (
        this.give(
          Math.round(cx + Math.cos(a) * far),
          Math.round(cy) + (this.roll() % 3),
          Math.round(cz + Math.sin(a) * far),
          DIRT,
        )
      )
        n++;
    }
    return n;
  }

  /** The first free height above the ground, seen from a height. */
  top(x: number, z: number, from = NY) {
    const xx = Math.floor(x);
    const zz = Math.floor(z);
    if (!inside(xx, 0, zz)) return NY;
    let y = Math.min(NY, Math.ceil(from));
    while (y > 0 && open(this.cells[at(xx, y - 1, zz)])) y--;
    return y;
  }

  /** Where a piece comes to rest when you let it down here. */
  rest(p: Piece, x: number, z: number, from: number) {
    let y = 0;
    for (let k = 0; k < p.d; k++)
      for (let i = 0; i < p.w; i++) {
        // Only where the piece has a foot.
        let foot = 0;
        while (foot < p.h && !p.cells[i + p.w * (foot + p.h * k)]) foot++;
        if (foot < p.h && inside(x + i, 0, z + k))
          y = Math.max(y, this.top(x + i, z + k, from) - foot);
      }
    return y;
  }
  /** All of it, or nothing. */
  build(p: Piece, x: number, y: number, z: number) {
    if (p.cost > this.load) return false;
    if (x < 0 || z < 0 || x + p.w > NX || z + p.d > NZ || y + p.h > NY)
      return false;
    for (let k = 0; k < p.d; k++)
      for (let j = 0; j < p.h; j++)
        for (let i = 0; i < p.w; i++) {
          const m = p.cells[i + p.w * (j + p.h * k)];
          if (m) this.give(x + i, y + j, z + k, m);
        }
    return true;
  }
  /**
   * Copies the building nearest to this place, all that hangs together. Where
   * nobody built anything, it copies the ground itself.
   */
  copy(cx: number, cy: number, cz: number, r: number): Piece | null {
    let from: number[] | null = null;
    let near = Infinity;
    for (let z = cz - r; z < cz + r; z++)
      for (let y = Math.max(1, cy - r); y < cy + r; y++)
        for (let x = cx - r; x < cx + r; x++) {
          const d = (x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2;
          if (d < near && isBuilt(this.get(x, y, z)) && inside(x, y, z)) {
            near = d;
            from = [x, y, z];
          }
        }
    const list: number[][] = [];
    if (from) {
      const seen = new Set<number>([at(from[0], from[1], from[2])]);
      list.push(from);
      const look = (x: number, y: number, z: number) => {
        if (
          Math.max(Math.abs(x - cx), Math.abs(z - cz)) > 26 ||
          !inside(x, y, z) ||
          seen.has(at(x, y, z)) ||
          !isBuilt(this.cells[at(x, y, z)])
        )
          return;
        seen.add(at(x, y, z));
        list.push([x, y, z]);
      };
      for (let i = 0; i < list.length; i++) {
        const [x, y, z] = list[i];
        look(x, y + 1, z);
        look(x, y - 1, z);
        SIDES.forEach(([dx, dz]) => look(x + dx, y, z + dz));
      }
    } else
      for (let z = cz - r; z < cz + r; z++)
        for (let y = Math.max(1, cy - r); y < cy + r; y++)
          for (let x = cx - r; x < cx + r; x++)
            if (inside(x, y, z) && !open(this.cells[at(x, y, z)]))
              list.push([x, y, z]);
    if (!list.length) return null;
    const lo = [NX, NY, NZ];
    const hi = [-1, -1, -1];
    list.forEach((c) =>
      c.forEach((v, i) => {
        lo[i] = Math.min(lo[i], v);
        hi[i] = Math.max(hi[i], v);
      }),
    );
    const [w, h, d] = hi.map((v, i) => v - lo[i] + 1);
    const cells = new Uint8Array(w * h * d);
    list.forEach(([x, y, z]) => {
      cells[x - lo[0] + w * (y - lo[1] + h * (z - lo[2]))] =
        this.cells[at(x, y, z)];
    });
    return { w, h, d, cells, cost: list.length };
  }

  /** Everything there is, water aside: the ground, the buildings, the load. */
  matter() {
    let n = this.load;
    for (let i = 0; i < this.cells.length; i++) if (!open(this.cells[i])) n++;
    return n;
  }
  /** After loading: everything is new to the graphics card. */
  fresh() {
    // Another land. Whatever was looked at before is gone.
    this.shaky.clear();
    this.round = null;
    this.roundOf = -1;
    this.roundAt = 0;
    for (let i = 0; i < BX * BY * BZ; i++) this.dirty.add(i);
  }
}

/** A quarter turn. */
export function turned(p: Piece): Piece {
  const cells = new Uint8Array(p.cells.length);
  for (let z = 0; z < p.d; z++)
    for (let y = 0; y < p.h; y++)
      for (let x = 0; x < p.w; x++)
        cells[p.d - 1 - z + p.d * (y + p.h * x)] =
          p.cells[x + p.w * (y + p.h * z)];
  return { ...p, w: p.d, d: p.w, cells };
}

export function piece(
  w: number,
  h: number,
  d: number,
  what: (x: number, y: number, z: number) => number,
): Piece {
  const cells = new Uint8Array(w * h * d);
  let cost = 0;
  for (let z = 0; z < d; z++)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const m = what(x, y, z);
        cells[x + w * (y + h * z)] = m;
        if (m) cost++;
      }
  return { w, h, d, cells, cost };
}

/** What the lifter can carry in from the start. */
export const PIECES: Array<{ name: string; piece: Piece }> = [
  {
    name: "Floor",
    // One storey with glass all around. Put them on top of each other.
    piece: piece(14, 6, 14, (x, y, z) => {
      const edge = x === 0 || z === 0 || x === 13 || z === 13;
      if (y === 5) return CONCRETE;
      const post =
        (x % 13 === 0 || x === 6 || x === 7) &&
        (z % 13 === 0 || z === 6 || z === 7);
      if (post) return STEEL;
      return edge ? GLASS : AIR;
    }),
  },
  {
    name: "Bridge",
    piece: piece(48, 7, 10, (x, y, z) => {
      if (y === 3) return CONCRETE;
      const rail = z === 0 || z === 9;
      if (rail && y === 6) return STEEL;
      if (rail && y > 3) return x % 6 === 0 ? STEEL : AIR;
      // An arch below, so it looks as if it carried something.
      if (rail && y < 3)
        return Math.abs(x - 23.5) > 23 - (3 - y) * 5 ? STEEL : AIR;
      return AIR;
    }),
  },
  {
    name: "Wall",
    piece: piece(32, 14, 5, (_, y, z) =>
      z >= 2 - (13 - y) / 5 ? CONCRETE : AIR,
    ),
  },
  {
    name: "House",
    piece: piece(9, 10, 11, (x, y, z) => {
      const roof = y - 5;
      if (roof >= 0) return x >= roof && x <= 8 - roof ? ROOF : AIR;
      const edge = x === 0 || x === 8 || z === 0 || z === 10;
      if (!edge) return y === 0 ? WOOD : AIR;
      return y > 1 && y < 4 && (x + z) % 3 === 0 ? GLASS : CONCRETE;
    }),
  },
];
