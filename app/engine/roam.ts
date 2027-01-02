import { AIR, type Earth, NX, NY, NZ, P, PX, PZ, ROCK } from "./matter";

/** So many cells are in one piece. */
const ALL = P * P * NY;
const scratch = new Uint8Array(ALL);
const fours = new Uint32Array(scratch.buffer);
const room = new Uint8Array(ALL * 2);

/**
 * One piece of land, packed: what it is, and how often it comes in a row, from
 * the bottom up, layer by layer. Rock, earth and sky are long rows, so a land
 * of 26 MB takes less than one.
 */
export function pack(e: Earth, x: number, z: number): Uint8Array {
  e.lift(x, z, fours);
  let n = 0;
  for (let i = 0; i < ALL; ) {
    const m = scratch[i];
    let j = i + 1;
    while (j < ALL && scratch[j] === m) j++;
    const more = j - i - 1;
    room[n++] = m;
    if (more < 128) room[n++] = more;
    else {
      room[n++] = 128 | (more & 127);
      room[n++] = more >> 7;
    }
    i = j;
  }
  return room.slice(0, n);
}
export function unpack(p: Uint8Array, to: Uint8Array) {
  let i = 0;
  for (let n = 0; n < p.length; ) {
    const m = p[n++];
    let many = p[n++];
    if (many & 128) many = (many & 127) | (p[n++] << 7);
    const end = i + many + 1;
    if (many < 12) while (i < end) to[i++] = m;
    else {
      to.fill(m, i, end);
      i = end;
    }
  }
}

/** Every piece there is, packed. They count from one corner of the world. */
export interface World {
  /** Null, as long as nobody has made it. */
  piece(px: number, pz: number): Uint8Array | null;
  /** Somebody changed it. */
  keep(px: number, pz: number, p: Uint8Array): void;
}

/** What a land looks like that isn't there yet: a meadow, as high as its edge. */
function meadow(high: number, earth: number, grass: number) {
  const p: number[] = [];
  const row = (m: number, layers: number) => {
    const more = layers * P * P - 1;
    p.push(m, 128 | (more & 127), more >> 7);
  };
  row(ROCK, high - 6);
  row(earth, 5);
  row(grass, 1);
  row(AIR, NY - high);
  return new Uint8Array(p);
}

/** As far as the window reaches while it can move. One row is always spare. */
export const WIDE = NX - P;
export const DEEP = NZ - P;

/**
 * A land without an end, in the same memory. The world is packed, and only what
 * is around you is unpacked. When you go on, the next row is unpacked piece by
 * piece into the spare one, and then the window moves. So there is never more
 * to do in one picture than a few pieces, and nothing ever grows.
 */
export function createRoam(
  e: Earth,
  world: World,
  { high, earth, grass }: { high: number; earth: number; grass: number },
) {
  /** The corner of your land, in pieces from the corner of the world. */
  let home = { x: 0, z: 0 };
  /** Which piece lies where in the memory right now. */
  const lies = new Map<number, string>();
  /** Those are only a meadow, until the real land is there. */
  const waits = new Map<string, [px: number, pz: number]>();
  const key = (px: number, pz: number) => `${px} ${pz}`;
  const slot = (px: number, pz: number) =>
    (((px % PX) + PX) % PX) + PX * (((pz % PZ) + PZ) % PZ);
  const blank = meadow(high, earth, grass);
  /** How many pieces were unpacked, and how long that took. */
  const meter = { pieces: 0, ms: 0, worst: 0 };

  // Whoever asks for something outside of the window unpacks a piece of it.
  const shelf = new Map<string, Uint8Array>();
  let [lastKey, last] = ["", scratch];
  function look(px: number, pz: number) {
    const k = key(px, pz);
    if (k === lastKey) return last;
    let cells = shelf.get(k);
    if (!cells) {
      const p = world.piece(px, pz);
      if (shelf.size > 40) {
        // The one that was asked for the longest time ago makes room.
        const old = shelf.keys().next().value!;
        cells = shelf.get(old);
        shelf.delete(old);
      }
      cells ??= new Uint8Array(ALL);
      unpack(p ?? blank, cells);
    } else shelf.delete(k);
    // Without the real land it isn't worth remembering.
    shelf.set(k, cells);
    [lastKey, last] = [k, cells];
    return cells;
  }
  const beyond = {
    get(x: number, y: number, z: number) {
      const [px, pz] = [home.x + (x >> 4), home.z + (z >> 4)];
      return look(px, pz)[(x & 15) + P * ((z & 15) + P * y)];
    },
  };
  function forget(px: number, pz: number) {
    const k = key(px, pz);
    shelf.delete(k);
    if (lastKey === k) lastKey = "";
  }

  /** Puts away what somebody changed, before it is gone. */
  function away(px: number, pz: number) {
    if (lies.get(slot(px, pz)) !== key(px, pz)) return;
    const [x, z] = [(px - home.x) * P, (pz - home.z) * P];
    // Whoever digs in a meadow that isn't real yet has dug in nothing.
    if (!e.changed(x, z) || waits.has(key(px, pz))) return;
    world.keep(px, pz, pack(e, x, z));
    e.altered.delete(slot(px, pz));
    forget(px, pz);
  }
  function bring(px: number, pz: number) {
    const k = key(px, pz);
    const p = world.piece(px, pz);
    const from = performance.now();
    if (p) waits.delete(k);
    else waits.set(k, [px, pz]);
    unpack(p ?? blank, scratch);
    e.lay((px - home.x) * P, (pz - home.z) * P, fours);
    lies.set(slot(px, pz), k);
    const ms = performance.now() - from;
    meter.pieces++;
    meter.ms += ms;
    meter.worst = Math.max(meter.worst, ms);
  }
  const has = (px: number, pz: number) =>
    lies.get(slot(px, pz)) === key(px, pz);

  /** The corner of the window, in pieces from the corner of the world. */
  const corner = () => ({ x: home.x + e.x0 / P, z: home.z + e.z0 / P });
  /** Everything the window covers, for each piece. */
  function each(f: (px: number, pz: number) => void) {
    const c = corner();
    const [w, d] = [(e.x1 - e.x0) / P, (e.z1 - e.z0) / P];
    for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) f(c.x + a, c.z + b);
  }

  return {
    meter,
    get home() {
      return home;
    },
    /** Is any of the land you see still on its way? */
    get waiting() {
      return waits.size;
    },
    /**
     * Opens the window here. You are at x and z in the land whose corner is at
     * home. Fixed: exactly this land, and it stays like that.
     */
    open(at: { x: number; z: number }, x: number, z: number, fixed = false) {
      home = at;
      lies.clear();
      waits.clear();
      shelf.clear();
      lastKey = "";
      e.beyond = beyond;
      if (fixed) e.slide(0, 0, NX);
      else
        e.slide(
          Math.round((x - WIDE / 2) / P) * P,
          Math.round((z - DEEP / 2) / P) * P,
          WIDE,
        );
      each(bring);
      e.fresh();
    },
    /** From now on the land ends at its edge, as every land did before. */
    close() {
      e.beyond = null;
      e.slide(0, 0, NX);
      lies.clear();
      waits.clear();
    },
    /**
     * Keeps you in the middle. At most so many pieces at once, so that nobody
     * ever waits for it. Says how many there were.
     */
    follow(x: number, z: number, most = 3) {
      let n = 0;
      if (e.x1 - e.x0 === NX) return n;
      for (let turn = 0; turn < 2; turn++) {
        const c = corner();
        const ax = (x - (e.x0 + e.x1) / 2) / P;
        const az = (z - (e.z0 + e.z1) / 2) / P;
        const [w, d] = [WIDE / P, DEEP / P];
        // First where it is further from the middle.
        const first = Math.abs(ax) >= Math.abs(az) === !turn;
        const off = first ? ax : az;
        if (Math.abs(off) < 1.5) continue;
        const way = Math.sign(off);
        const row: Array<[number, number]> = [];
        if (first)
          for (let b = 0; b < d; b++)
            row.push([way > 0 ? c.x + w : c.x - 1, c.z + b]);
        else
          for (let a = 0; a < w; a++)
            row.push([c.x + a, way > 0 ? c.z + d : c.z - 1]);
        for (const [px, pz] of row) {
          if (has(px, pz)) continue;
          if (n >= most) return n;
          bring(px, pz);
          n++;
        }
        // All of the next row is there. What is on the other side goes.
        if (first)
          for (let b = 0; b < d; b++)
            away(way > 0 ? c.x : c.x + w - 1, c.z + b);
        else
          for (let a = 0; a < w; a++)
            away(c.x + a, way > 0 ? c.z : c.z + d - 1);
        e.slide(
          e.x0 + (first ? way * P : 0),
          e.z0 + (first ? 0 : way * P),
          WIDE,
        );
      }
      // Then whatever was only a meadow until now.
      for (const [px, pz] of waits.values()) {
        if (n >= most) break;
        if (!has(px, pz)) waits.delete(key(px, pz));
        else if (world.piece(px, pz)) {
          bring(px, pz);
          forget(px, pz);
          n++;
        }
      }
      return n;
    },
    /** You count from the corner of another land now, so many pieces further. */
    move(dx: number, dz: number) {
      home = { x: home.x + dx, z: home.z + dz };
      e.recount(-dx * P, -dz * P);
    },
    /** Everything you changed is in the packed world now, too. */
    settle() {
      each(away);
    },
  };
}
export type Roam = ReturnType<typeof createRoam>;
