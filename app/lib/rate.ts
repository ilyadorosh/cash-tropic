import { Redis } from "@upstash/redis";
import type { NextRequest } from "next/server";

/**
 * Answers of a model cost money, and one script could use up what is there for
 * everybody. Counts only numbers, per address and minute, and for all per day.
 */
export async function tooMuch(
  req: NextRequest,
  what: string,
  perMinute: number,
  perDay: number,
) {
  if (
    !process.env.UPSTASH_REDIS_REST_URL ||
    !process.env.UPSTASH_REDIS_REST_TOKEN
  )
    return false;
  const now = Date.now();
  const ip = req.ip ?? req.headers.get("x-real-ip") ?? "unknown";
  const mine = `rate:${what}:${ip}:${Math.floor(now / 60_000)}`;
  const all = `rate:${what}:${Math.floor(now / 86_400_000)}`;
  try {
    const [a, , b] = await Redis.fromEnv()
      .multi()
      .incr(mine)
      .expire(mine, 120)
      .incr(all)
      .expire(all, 172_800)
      .exec<[number, number, number, number]>();
    return a > perMinute || b > perDay;
  } catch {
    return false;
  }
}
