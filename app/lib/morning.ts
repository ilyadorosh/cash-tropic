import type { Redis } from "@upstash/redis";

const MONTH = 60 * 60 * 24 * 30;

/**
 * Before the first change of a day, keeps a copy of how it was that morning.
 * Whatever somebody does to it, there is a way back for a month.
 */
export async function keepMorning(kv: Redis, key: string) {
  const copy = `${key}:day:${new Date().toISOString().slice(0, 10)}`;
  try {
    // Without "replace" a copy that is there already stays as it is.
    if (await kv.copy(key, copy)) await kv.expire(copy, MONTH);
  } catch (error) {
    // Saving matters more than the copy.
    console.error("No copy of", key, error);
  }
}
