import { createShelf, type Grown, merge as mix } from "../engine/keep";
import type { Earth } from "../engine/matter";
import { shape, VERSION } from "./land";
import type { Page, Plan } from "./plan";
import type { Sign } from "./signs";
import { OLD, OLD_Z } from "./town";

/** What people wrote and agreed on. */
export interface Town {
  signs: Sign[];
  book: Page[];
  plan: Plan | null;
}
const shelf = createShelf("earthworks", "town");
/** The old town and its hills came later than the meadow. */
const GROWN: Grown = {
  version: VERSION,
  now: (e) => shape(e),
  before: (e) => shape(e, 7, 1),
  first: [OLD, OLD_Z],
};
const grown = (land: string) => (land === "town" ? GROWN : undefined);

export const merge = (e: Earth, cells: Uint8Array) => mix(e, cells, GROWN);
export const { stay } = shelf;
export const keep: typeof shelf.keep = (land, e, me, rest, closed) =>
  shelf.keep(land, e, me, rest, closed, VERSION);
export const load = (land: string, e: Earth, fresh: (e: Earth) => void) =>
  shelf.load(land, e, fresh, grown(land));
export const forget = (land: string) => shelf.forget(land, "town");

export const keepTown = (land: string, town: Town) =>
  shelf.put(land, "town", town);
export const loadTown = (land: string) => shelf.get<Town>(land, "town");
/** What you have done counts in every land. */
export const keepDone = (done: string[]) => shelf.put("town", "done", done);
export const loadDone = () => shelf.get<string[]>("town", "done");
