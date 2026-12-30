import { checked } from "./files";
import type { Step } from "./model";

/** Graphs live in this browser's own database. It has room for big ones. */
export interface Kept {
  id: string;
  name: string;
  steps: Step[];
  at: number;
}

const open = () =>
  new Promise<IDBDatabase>((done, fail) => {
    const ask = indexedDB.open("graphs", 1);
    ask.onupgradeneeded = () =>
      ask.result.createObjectStore("graphs", { keyPath: "id" });
    ask.onsuccess = () => done(ask.result);
    ask.onerror = () => fail(ask.error);
  });

async function run<T>(
  mode: IDBTransactionMode,
  use: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((done, fail) => {
      const t = db.transaction("graphs", mode);
      const ask = use(t.objectStore("graphs"));
      // Only finished once it is really written.
      t.oncomplete = () => done(ask.result);
      t.onerror = t.onabort = () => fail(t.error);
    });
  } finally {
    db.close();
  }
}

export const keep = (g: Kept) => run("readwrite", (s) => s.put(g));
export const drop = (id: string) => run("readwrite", (s) => s.delete(id));
export async function kept(): Promise<Kept[]> {
  const all: Kept[] = await run("readonly", (s) => s.getAll());
  return all
    .filter((g) => {
      try {
        return checked(g.steps).length > 0;
      } catch {
        return false;
      }
    })
    .sort((a, b) => b.at - a.at);
}
