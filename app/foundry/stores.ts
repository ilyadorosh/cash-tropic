import { bytes } from "./concepts";

export type Store = "fade" | "keep" | "carve";

export const FADE_DAYS = 7;

/**
 * List prices in US dollars, December 2026. Both services have a free tier that
 * would cover this many times over; the point is what a sentence costs.
 */
const REDIS_COMMAND = 0.2 / 100_000;
const REDIS_GB_MONTH = 0.25;
const POSTGRES_GB_MONTH = 0.35;
/** Bytes a row takes beyond its own text: id, dates, index entries. */
const ROW = 200;

export const STORES: Record<
  Store,
  { name: string; where: string; promise: string; color: string }
> = {
  keep: {
    name: "Keep",
    where: "Postgres",
    promise: "Stays until you delete it",
    color: "var(--ui-keep)",
  },
  fade: {
    name: "Fade",
    where: "Redis",
    promise: `Gone in ${FADE_DAYS} days unless you take it back`,
    color: "var(--ui-fade)",
  },
  carve: {
    name: "Carve",
    where: "the stone",
    promise: "Public, and this site can never edit or remove it",
    color: "var(--ui-carve)",
  },
};

/** Dollars to hold one text: a week, ten years or a hundred. */
export function cost(store: Store, text: string) {
  const size = bytes(text) + ROW;
  const gb = size / 1e9;
  if (store === "fade")
    return REDIS_COMMAND * 4 + (gb * REDIS_GB_MONTH * FADE_DAYS) / 30;
  const months = store === "keep" ? 120 : 1200;
  // The stone also stores two fingerprints, 64 characters each.
  return (store === "carve" ? gb + 128e-9 : gb) * POSTGRES_GB_MONTH * months;
}
export const SPAN: Record<Store, string> = {
  fade: "for a week",
  keep: "for 10 years",
  carve: "for 100 years",
};

/** Cents are far too big for this, so it is shown in millionths of a dollar. */
export const price = (usd: number) => {
  const micro = usd * 1e6;
  return `${micro >= 10 ? Math.round(micro).toLocaleString("en-US") : micro.toPrecision(2)} millionths of a dollar`;
};
