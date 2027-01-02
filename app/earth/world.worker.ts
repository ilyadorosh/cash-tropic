import { createMaker, type Old } from "./make";

/** What the page wants to have built. */
export interface Order {
  id: number;
  c: number;
  r: number;
  old?: Old;
}

const make = createMaker();
const tell = (what: object, mine: Transferable[] = []) =>
  (self as unknown as Worker).postMessage(what, mine);
/** One after the other: all of them are built in the same memory. */
let queue = Promise.resolve();
self.onmessage = ({ data: { id, c, r, old } }: MessageEvent<Order>) => {
  queue = queue.then(async () => {
    try {
      const made = await make(c, r, old);
      const { all, from, photo } = made;
      tell({ id, ...made }, [all.buffer, from.buffer, photo.buffer]);
    } catch (why) {
      tell({ id, why: String(why) });
    }
  });
};
