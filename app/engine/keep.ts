import type { Kind } from "./machines";
import { Earth, HOLD, NX, NY, NZ } from "./matter";

export interface Place {
  kind: Kind;
  x: number;
  y: number;
  z: number;
  yaw: number;
}
/** A whole land, squeezed. */
interface Kept {
  cells: ArrayBuffer;
  load: number;
  closed: boolean;
  /** Which land it was, before anybody dug in it. */
  version?: number;
  me: Place;
  /** Whatever stands around, and you, if you are not in it. */
  rest?: Place[];
}
/** A land that has new places in it since somebody dug there. */
export interface Grown {
  version: number;
  /** How it is today, and how it was. 1: before anybody counted. */
  now(e: Earth): void;
  before(e: Earth, version: number): void;
  /** How wide and deep the very first one was. */
  first: readonly [w: number, d: number];
}

const through = (data: BlobPart, by: any) =>
  new Response(new Blob([data]).stream().pipeThrough(by)).arrayBuffer();

/**
 * Squeezing the whole land takes long enough to feel it, so somebody else does
 * that. All it costs here is one copy. The worker is gone again right after.
 */
async function squeeze(cells: Uint8Array): Promise<ArrayBuffer> {
  const copy = cells.slice();
  let helper: Worker | null = null;
  try {
    helper = new Worker(new URL("./squeeze.worker.ts", import.meta.url));
    const small = new Promise<ArrayBuffer>((done, fail) => {
      helper!.onmessage = ({ data }) => (data ? done(data) : fail());
      helper!.onerror = (why) => {
        why.preventDefault();
        fail(why);
      };
    });
    helper.postMessage(copy, [copy.buffer]);
    return await small;
  } catch {
    // Then the slow way.
    return through(cells as BlobPart, new CompressionStream("deflate-raw"));
  } finally {
    helper?.terminate();
  }
}

/**
 * The land has grown since. What you changed stays yours, cell by cell, and
 * everywhere else there is what is new.
 */
export function merge(e: Earth, cells: Uint8Array, by: Grown, version = 1) {
  const [w, d] = by.first;
  const was = new Earth();
  by.before(was, version);
  const mine = was.cells.slice();
  if (cells.length === w * NY * d)
    for (let i = 0; i < NY * d; i++)
      mine.set(cells.subarray(i * w, i * w + w), i * NX);
  else if (cells.length <= mine.length && cells.length % (NX * NY) === 0)
    mine.set(cells);
  else return false;
  by.now(e);
  for (let i = 0; i < mine.length; i++)
    if (mine[i] !== was.cells[i]) e.cells[i] = mine[i];
  return true;
}

/**
 * Lands in this browser's own database. One of them may have the plain names,
 * all others carry theirs.
 */
export function createShelf(name: string, plain = "") {
  const STORE = "land";
  const key = (land: string, what: string) =>
    land === plain ? what : `${what}-${land}`;
  const open = () =>
    new Promise<IDBDatabase>((done, fail) => {
      const ask = indexedDB.open(name, 1);
      ask.onupgradeneeded = () => ask.result.createObjectStore(STORE);
      ask.onsuccess = () => done(ask.result);
      ask.onerror = () => fail(ask.error);
    });
  async function run<T>(
    mode: IDBTransactionMode,
    use: (s: IDBObjectStore) => IDBRequest<T>,
  ) {
    const db = await open();
    try {
      return await new Promise<T>((done, fail) => {
        const t = db.transaction(STORE, mode);
        const ask = use(t.objectStore(STORE));
        t.oncomplete = () => done(ask.result);
        t.onerror = t.onabort = () => fail(t.error);
      });
    } finally {
      db.close();
    }
  }
  /** Anything else that belongs to a land. */
  const put = (land: string, what: string, value: unknown) =>
    run("readwrite", (s) => s.put(value, key(land, what)));
  const get = <T>(land: string, what: string) =>
    run<T | undefined>("readonly", (s) => s.get(key(land, what)));

  return {
    put,
    get,
    /** One thing is gone again. */
    drop: (land: string, what: string) =>
      run("readwrite", (s) => s.delete(key(land, what))),
    /** What there is whose name begins like this. */
    keys: async (from: string) =>
      (await run("readonly", (s) => s.getAllKeys()))
        .map(String)
        .filter((k) => k.startsWith(from)),
    async keep(
      land: string,
      e: Earth,
      me: Place,
      rest: Place[],
      closed: boolean,
      version?: number,
    ) {
      const { load } = e;
      const cells = await squeeze(e.cells);
      const all: Kept = { cells, load, closed, me, rest, version };
      await put(land, "mine", all);
    },
    /** Where everybody is. Small, so a walk doesn't pack the whole land. */
    stay: (land: string, me: Place, rest: Place[]) =>
      put(land, "where", { me, rest }),
    /** Fills the land with what was kept. Null when there is nothing. */
    async load(
      land: string,
      e: Earth,
      fresh: (e: Earth) => void,
      grown?: Grown,
    ) {
      const kept = await get<Kept>(land, "mine");
      const where = await get<Pick<Kept, "me" | "rest">>(land, "where");
      if (!kept) {
        // You looked around, but never touched anything.
        if (!where) return null;
        fresh(e);
        return {
          me: where.me,
          rest: where.rest ?? [],
          closed: false,
          moved: false,
        };
      }
      const cells = new Uint8Array(
        await through(kept.cells, new DecompressionStream("deflate-raw")),
      );
      const moved = !!grown && kept.version !== grown.version;
      if (!moved && cells.length === NX * NY * NZ) e.cells.set(cells);
      else if (!grown || !merge(e, cells, grown, kept.version)) return null;
      e.load = Math.max(0, Math.min(HOLD, Number(kept.load) || 0));
      e.fresh();
      const { me, rest = [] } = where ?? kept;
      return { me, rest, closed: !!kept.closed, moved };
    },
    /** Only this land. Whatever you did in the others stays. */
    async forget(land: string, ...more: string[]) {
      for (const what of ["mine", "where", ...more])
        await run("readwrite", (s) => s.delete(key(land, what)));
    },
  };
}
