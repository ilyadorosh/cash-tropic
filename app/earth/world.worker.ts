import { Earth } from "../engine/matter";
import { make, type Old } from "./make";
import { districtsAt, type Plan, type Plans } from "./tile";

export interface Order {
  id: number;
  c: number;
  r: number;
  old?: Old;
}

const e = new Earth();
const plans: Plans = {};
/** The real streets come from this page, and only when somebody gets near. */
async function fetchPlans(c: number, r: number) {
  await Promise.all(
    districtsAt(c, r).map(async ({ id }) => {
      if (plans[id]) return;
      const answer = await fetch(`/maps/${id}.json`);
      if (answer.ok) plans[id] = (await answer.json()) as Plan;
    }),
  );
}

/** One after the other: all of them are built in the same memory. */
let queue = Promise.resolve();
self.onmessage = ({ data }: MessageEvent<Order>) => {
  queue = queue.then(async () => {
    const { id, c, r, old } = data;
    try {
      // Without its map a city is country, until the next time.
      await fetchPlans(c, r).catch(() => {});
      const done = await make(e, c, r, plans, old);
      (self as unknown as Worker).postMessage({ id, ...done }, [
        done.all.buffer,
        done.from.buffer,
      ]);
    } catch (why) {
      (self as unknown as Worker).postMessage({ id, why: String(why) });
    }
  });
};
