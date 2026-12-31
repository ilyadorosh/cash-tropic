import { shape, VERSION } from "./land";
import { Earth, HOLD, NX, NY, NZ, OLD, OLD_Z } from "./matter";
import type { Kind } from "./machines";
import type { Page, Plan } from "./plan";
import type { Sign } from "./signs";

/** The whole land, squeezed, in this browser's own database. */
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
export interface Place {
  kind: Kind;
  x: number;
  y: number;
  z: number;
  yaw: number;
}
/** What people wrote and agreed on. */
export interface Town {
  signs: Sign[];
  book: Page[];
  plan: Plan | null;
}
const STORE = "land";
/** The first land has the plain names, as it always had. */
const key = (land: string, what: string) =>
  land === "town" ? what : `${what}-${land}`;

const open = () =>
  new Promise<IDBDatabase>((done, fail) => {
    const ask = indexedDB.open("earthworks", 1);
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

export async function keep(
  land: string,
  e: Earth,
  me: Place,
  rest: Place[],
  closed: boolean,
) {
  const { load } = e;
  const cells = await squeeze(e.cells);
  await run("readwrite", (s) =>
    s.put(
      { cells, load, closed, me, rest, version: VERSION },
      key(land, "mine"),
    ),
  );
}
/** Where everybody is. Small, so walking alone doesn't pack the whole land. */
export const stay = (land: string, me: Place, rest: Place[]) =>
  run("readwrite", (s) => s.put({ me, rest }, key(land, "where")));

export const keepTown = (land: string, town: Town) =>
  run("readwrite", (s) => s.put(town, key(land, "town")));
export const loadTown = (land: string): Promise<Town | undefined> =>
  run("readonly", (s) => s.get(key(land, "town")));

export const keepDone = (done: string[]) =>
  run("readwrite", (s) => s.put(done, "done"));
export const loadDone = (): Promise<string[] | undefined> =>
  run("readonly", (s) => s.get("done"));

/** Fills the land with what was kept. Null when there is nothing. */
/**
 * The land has grown since. What you changed stays yours, cell by cell, and
 * everywhere else there is what is new.
 */
export function merge(e: Earth, cells: Uint8Array) {
  const was = new Earth();
  shape(was, 7, 1);
  const mine = was.cells.slice();
  if (cells.length === OLD * NY * OLD_Z)
    for (let i = 0; i < NY * OLD_Z; i++)
      mine.set(cells.subarray(i * OLD, i * OLD + OLD), i * NX);
  else if (cells.length <= mine.length && cells.length % (NX * NY) === 0)
    mine.set(cells);
  else return false;
  shape(e);
  for (let i = 0; i < mine.length; i++)
    if (mine[i] !== was.cells[i]) e.cells[i] = mine[i];
  return true;
}
export async function load(
  land: string,
  e: Earth,
  fresh: (e: Earth) => void = shape,
) {
  const kept: Kept | undefined = await run("readonly", (s) =>
    s.get(key(land, "mine")),
  );
  const where: Pick<Kept, "me" | "rest"> | undefined = await run(
    "readonly",
    (s) => s.get(key(land, "where")),
  );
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
  const moved = land === "town" && kept.version !== VERSION;
  if (!moved && cells.length === NX * NY * NZ) e.cells.set(cells);
  else if (!merge(e, cells)) return null;
  e.load = Math.max(0, Math.min(HOLD, Number(kept.load) || 0));
  e.fresh();
  const { me, rest = [] } = where ?? kept;
  return { me, rest, closed: !!kept.closed, moved };
}
/** Only this land. Whatever you did in the others stays. */
export async function forget(land: string) {
  for (const what of ["mine", "where", "town"])
    await run("readwrite", (s) => s.delete(key(land, what)));
}
