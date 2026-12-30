/**
 * A block of ground, 640 by 640 metres and 192 high, in cells of 2 metres.
 * Nothing is ever made or lost: what you dig is in your load until you put it
 * somewhere, and what you build is made from it.
 */
export const NX = 320;
export const NY = 96;
export const NZ = 320;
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

/** The most the machines can carry between them. */
export const HOLD = 45_000;

export const at = (x: number, y: number, z: number) => x + NX * (y + NY * z);
export const inside = (x: number, y: number, z: number) =>
  x >= 0 && y >= 0 && z >= 0 && x < NX && y < NY && z < NZ;
export const isBuilt = (m: number) => m >= CONCRETE && m <= ROOF;
const open = (m: number) => m === AIR || m === WATER;

const SIDES = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;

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
    this.cells[at(x, y, z)] = m;
    this.changes++;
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
  private wake(x: number, y: number, z: number) {
    if (inside(x, y, z))
      this.next[(x >> 3) + BX * ((y >> 3) + BY * (z >> 3))] = 1;
  }

  /** One moment of falling and flowing. Returns how many blocks were busy. */
  step() {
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
    if (m === AIR || m === ROCK || m > WATER || y === 0) return;
    const below = cells[i - NX];
    if (m === SOIL || m === GRASS) {
      // Packed ground holds until you take away what it stands on.
      if (open(below)) this.put(x, y, z, DIRT);
      return;
    }
    if (m === DIRT) {
      if (open(below)) {
        let to = y - 1;
        // The further it can fall, the faster it goes.
        while (y - to < 3 && to > 0 && cells[at(x, to - 1, z)] === AIR) to--;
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
   * Copies what somebody built inside this box. Where nobody built anything,
   * it copies the ground itself.
   */
  copy(cx: number, cy: number, cz: number, r: number): Piece | null {
    for (const want of [isBuilt, (m: number) => !open(m)]) {
      const lo = [NX, NY, NZ];
      const hi = [-1, -1, -1];
      const each = (
        f: (x: number, y: number, z: number, m: number) => void,
      ) => {
        for (let z = cz - r; z < cz + r; z++)
          // A tower comes with all its floors, the ground only as deep as wide.
          for (
            let y = Math.max(1, cy - (want === isBuilt ? NY : r));
            y < cy + r;
            y++
          )
            for (let x = cx - r; x < cx + r; x++)
              if (inside(x, y, z)) {
                const m = this.cells[at(x, y, z)];
                if (want(m)) f(x, y, z, m);
              }
      };
      each((x, y, z) =>
        [x, y, z].forEach((v, i) => {
          lo[i] = Math.min(lo[i], v);
          hi[i] = Math.max(hi[i], v);
        }),
      );
      if (hi[0] < 0) continue;
      const [w, h, d] = hi.map((v, i) => v - lo[i] + 1);
      const cells = new Uint8Array(w * h * d);
      let cost = 0;
      each((x, y, z, m) => {
        cells[x - lo[0] + w * (y - lo[1] + h * (z - lo[2]))] = m;
        cost++;
      });
      return { w, h, d, cells, cost };
    }
    return null;
  }

  /** Everything there is, water aside: the ground, the buildings, the load. */
  matter() {
    let n = this.load;
    for (let i = 0; i < this.cells.length; i++) if (!open(this.cells[i])) n++;
    return n;
  }
  /** After loading: everything is new to the graphics card. */
  fresh() {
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
