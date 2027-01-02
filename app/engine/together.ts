import {
  AIR,
  B,
  BX,
  BY,
  BZ,
  type Earth,
  HOLD,
  LAST,
  NX,
  NY,
  WATER,
} from "./matter";

/**
 * Two or more people on one land. The host's browser owns the ground: only
 * there things fall and flow. Guests dig in their own copy at once, tell the
 * host what they did, and get back every block that changed. So a slow line
 * never makes digging slow, and matter is still never made or lost.
 */
export interface Pipe {
  send(data: string | ArrayBuffer): void;
  /** Bytes that are still waiting to leave. */
  waiting(): number;
}
export interface Edit {
  i: number;
  was: number;
  m: number;
}

const open = (m: number) => m === AIR || m === WATER;
const BLOCKS = BX * BY * BZ;
const CHUNK = 60_000;
/** Blocks in one message, and edits in one message. */
const MANY = 96;
export const BATCH = 8000;
const CELLS = B * B * B;

export const blockOf = (i: number) =>
  ((i % NX) >> 3) +
  BX *
    (((Math.floor(i / NX) % NY) >> 3) + BY * (Math.floor(i / (NX * NY)) >> 3));

/** The 512 cells of a block, as runs of the same matter. */
function pack(e: Earth, id: number, out: number[]) {
  const x = (id % BX) * B;
  const y = (Math.floor(id / BX) % BY) * B;
  const z = Math.floor(id / (BX * BY)) * B;
  let last = -1;
  let run = 0;
  for (let c = 0; c < B; c++)
    for (let b = 0; b < B; b++)
      for (let a = 0; a < B; a++) {
        const m = e.cells[x + a + NX * (y + b + NY * (z + c))];
        if (m === last && run < 255) run++;
        else {
          if (run) out.push(run, last);
          last = m;
          run = 1;
        }
      }
  out.push(run, last);
}

/** ack: the last edits of yours that are in it. load: what you have on board. */
export function packBlocks(e: Earth, ids: number[], ack: number, load: number) {
  const out: number[] = [];
  ids.forEach((id) => {
    out.push(id & 255, id >> 8);
    pack(e, id, out);
  });
  const data = new Uint8Array(9 + out.length);
  const head = new DataView(data.buffer);
  head.setUint8(0, 2);
  head.setUint32(1, ack);
  head.setUint32(5, load);
  data.set(out, 9);
  return data.buffer;
}
export function packEdits(seq: number, edits: Edit[]) {
  const view = new DataView(new ArrayBuffer(5 + edits.length * 6));
  view.setUint8(0, 3);
  view.setUint32(1, seq);
  edits.forEach(({ i, was, m }, k) => {
    view.setUint32(5 + k * 6, i);
    view.setUint8(9 + k * 6, was);
    view.setUint8(10 + k * 6, m);
  });
  return view.buffer;
}

interface Guest {
  id: number;
  pipe: Pipe;
  /** Blocks this guest hasn't seen yet. */
  news: Set<number>;
  ack: number;
  load: number;
  ready: boolean;
  told: string;
}
export interface Host {
  join(pipe: Pipe): Promise<number>;
  leave(id: number): void;
  receive(id: number, data: ArrayBuffer): void;
  /** Sends what is new. Call it some fifteen times a second. */
  tick(): void;
  /** To everyone, or to everyone but one. */
  tell(what: object, but?: number): void;
  size(): number;
  close(): void;
}

export function createHost(
  e: Earth,
  closed: () => boolean,
  where = () => "",
): Host {
  const guests = new Map<number, Guest>();
  let count = 0;
  e.onPut = (i) => guests.forEach((g) => g.news.add(blockOf(i)));

  return {
    async join(pipe) {
      const id = ++count;
      const g: Guest = {
        id,
        pipe,
        news: new Set(),
        ack: 0,
        load: 0,
        ready: false,
        told: "",
      };
      guests.set(id, g);
      // The land as it is right now. Whatever changes from here on is news.
      const land = e.cells.slice();
      const data = await new Response(
        new Blob([land])
          .stream()
          .pipeThrough(new CompressionStream("deflate-raw") as any),
      ).arrayBuffer();
      if (!guests.has(id)) return id;
      const bytes = data.byteLength;
      pipe.send(
        JSON.stringify({
          t: "land",
          bytes,
          you: id,
          closed: closed(),
          land: where(),
        }),
      );
      for (let at = 0; at < bytes; at += CHUNK) {
        const part = new Uint8Array(1 + Math.min(CHUNK, bytes - at));
        part[0] = 1;
        part.set(new Uint8Array(data, at, part.length - 1), 1);
        pipe.send(part.buffer);
        while (pipe.waiting() > 900_000 && guests.has(id))
          await new Promise((done) => setTimeout(done, 20));
        if (!guests.has(id)) return id;
      }
      g.ready = true;
      return id;
    },
    leave(id) {
      const g = guests.get(id);
      if (!g) return;
      guests.delete(id);
      // What they had on board stays on this land.
      e.load = Math.min(HOLD, e.load + g.load);
    },
    receive(id, data) {
      const g = guests.get(id);
      const view = new DataView(data);
      if (!g || view.byteLength < 5 || view.getUint8(0) !== 3) return;
      const n = Math.min(BATCH, Math.floor((view.byteLength - 5) / 6));
      for (let k = 0; k < n; k++) {
        const i = view.getUint32(5 + k * 6);
        const was = view.getUint8(9 + k * 6);
        const m = view.getUint8(10 + k * 6);
        if (i >= e.cells.length || m > LAST) continue;
        const take = !open(was) && open(m);
        const give = open(was) && !open(m);
        const fine =
          e.cells[i] === was &&
          Math.floor(i / NX) % NY > 0 &&
          !(take && g.load >= HOLD) &&
          !(give && g.load < 1);
        // Somebody was faster, or there is nothing left to build with. The
        // guest gets the true block back.
        if (!fine) {
          g.news.add(blockOf(i));
          continue;
        }
        e.edit(i, m);
        if (take) g.load++;
        if (give) g.load--;
      }
      g.ack = view.getUint32(1);
    },
    tick() {
      guests.forEach((g) => {
        if (!g.ready || g.pipe.waiting() > 400_000) return;
        const ids: number[] = [];
        for (const id of Array.from(g.news)) {
          if (ids.length === MANY) break;
          ids.push(id);
          g.news.delete(id);
        }
        const told = `${g.ack} ${g.load}`;
        if (!ids.length && told === g.told) return;
        g.told = told;
        g.pipe.send(packBlocks(e, ids, g.ack, g.load));
      });
    },
    tell(what, but) {
      const text = JSON.stringify(what);
      guests.forEach((g) => {
        if (g.ready && g.id !== but) g.pipe.send(text);
      });
    },
    size: () => guests.size,
    close() {
      guests.forEach((g) => {
        e.load = Math.min(HOLD, e.load + g.load);
      });
      guests.clear();
      e.onPut = undefined;
    },
  };
}

export interface Visit {
  /** Hands over a message with ground in it. */
  receive(data: ArrayBuffer): void;
  /** The start of the land: so many bytes will follow. */
  expect(bytes: number): void;
  /** Sends what you did since the last time. */
  tick(): void;
  close(): void;
}

export function createVisit(
  e: Earth,
  pipe: Pipe,
  arrived: () => void,
  progress: (part: number) => void = () => {},
  /** Your own land has to make room now. */
  room: () => void = () => {},
): Visit {
  let land: Uint8Array | null = null;
  let filled = 0;
  let seq = 0;
  let fresh: Edit[] = [];
  /** Sent, but not yet in any block that came back. */
  let sent: Array<{ seq: number; edits: Edit[] }> = [];
  let here = false;

  async function unpack(data: Uint8Array) {
    const cells = new Uint8Array(
      await new Response(
        new Blob([data as BlobPart])
          .stream()
          .pipeThrough(new DecompressionStream("deflate-raw") as any),
      ).arrayBuffer(),
    );
    if (cells.length !== e.cells.length) throw new Error("Not a land.");
    room();
    e.cells.set(cells);
    e.load = 0;
    e.fresh();
    here = true;
    e.onPut = (i, was, m) => fresh.push({ i, was, m });
    late.splice(0).forEach(blocks);
    arrived();
  }
  /** Blocks that came while the land was still being unpacked. */
  const late: ArrayBuffer[] = [];

  function blocks(data: ArrayBuffer) {
    const head = new DataView(data);
    const ack = head.getUint32(1);
    const bytes = new Uint8Array(data);
    let at = 9;
    while (at + 1 < bytes.length) {
      const id = bytes[at] + bytes[at + 1] * 256;
      at += 2;
      if (id >= BLOCKS) return;
      const from =
        (id % BX) * B +
        NX *
          ((Math.floor(id / BX) % BY) * B +
            NY * (Math.floor(id / (BX * BY)) * B));
      for (let k = 0; k < CELLS && at + 1 < bytes.length; at += 2)
        for (let r = bytes[at]; r > 0 && k < CELLS; r--, k++)
          e.paint(
            from + (k & 7) + NX * (((k >> 3) & 7) + NY * (k >> 6)),
            bytes[at + 1],
          );
    }
    // What you did since then is not in there yet: do it again on top.
    sent = sent.filter((b) => b.seq > ack);
    let load = head.getUint32(5);
    const again = ({ i, was, m }: Edit) => {
      e.paint(i, m);
      if (!open(was) && open(m)) load++;
      if (open(was) && !open(m)) load--;
    };
    sent.forEach((b) => b.edits.forEach(again));
    fresh.forEach(again);
    e.load = Math.max(0, load);
  }

  return {
    expect(bytes) {
      if (bytes > 0 && bytes < 40_000_000) land = new Uint8Array(bytes);
    },
    receive(data) {
      const kind = new Uint8Array(data, 0, 1)[0];
      if (kind === 1 && land) {
        const part = new Uint8Array(data, 1);
        land.set(part.subarray(0, land.length - filled), filled);
        filled += part.length;
        progress(Math.min(1, filled / land.length));
        if (filled >= land.length) {
          const all = land;
          land = null;
          unpack(all).catch(() => progress(-1));
        }
      } else if (kind === 2) {
        if (here) blocks(data);
        else late.push(data);
      }
    },
    tick() {
      if (!here || pipe.waiting() > 400_000) return;
      while (fresh.length) {
        const edits = fresh.splice(0, BATCH);
        sent.push({ seq: ++seq, edits });
        pipe.send(packEdits(seq, edits));
      }
    },
    close() {
      e.onPut = undefined;
    },
  };
}
