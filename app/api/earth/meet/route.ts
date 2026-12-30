import { randomBytes } from "node:crypto";
import { Redis } from "@upstash/redis";
import { NextRequest, NextResponse } from "next/server";

/**
 * The place where two browsers find each other. It holds one greeting from
 * each side for two minutes, and nothing of what they say or build after.
 */
export const dynamic = "force-dynamic";

const ROOM = 3 * 60 * 60;
const GREETING = 120;
const LONGEST = 12_000;
const WAITING = 8;
const PER_MINUTE = 40;

interface Store {
  get(key: string): Promise<unknown>;
  set(key: string, value: string, seconds: number): Promise<unknown>;
  push(key: string, value: string, seconds: number): Promise<number>;
  /** Takes everything out. */
  take(key: string): Promise<string[]>;
  count(key: string): Promise<number>;
}

/** On your own computer there may be no Redis. Then memory will do. */
const memory = ((globalThis as any).__meet ??= new Map<string, any>());
const local: Store = {
  get: async (k) => memory.get(k),
  set: async (k, v) => memory.set(k, v),
  push: async (k, v) => {
    memory.set(k, [...(memory.get(k) ?? []), v]);
    return memory.get(k).length;
  },
  take: async (k) => {
    const all = memory.get(k) ?? [];
    memory.delete(k);
    return all;
  },
  count: async () => 0,
};
function store(): Store | null {
  if (
    !process.env.UPSTASH_REDIS_REST_URL ||
    !process.env.UPSTASH_REDIS_REST_TOKEN
  )
    return process.env.NODE_ENV === "production" ? null : local;
  // The greetings are plain text. Nothing here should be guessed to be JSON.
  const redis = Redis.fromEnv({ automaticDeserialization: false });
  return {
    get: (k) => redis.get(k),
    set: (k, v, ex) => redis.set(k, v, { ex }),
    push: async (k, v, seconds) => {
      const [n] = await redis
        .multi()
        .rpush(k, v)
        .expire(k, seconds)
        .exec<[number, number]>();
      return Number(n);
    },
    take: async (k) => {
      const [all] = await redis
        .multi()
        .lrange(k, 0, -1)
        .del(k)
        .exec<[string[], number]>();
      return all ?? [];
    },
    count: async (k) => {
      const [n] = await redis
        .multi()
        .incr(k)
        .expire(k, 120)
        .exec<[number, number]>();
      return Number(n);
    },
  };
}

const no = (error: string, status: number) =>
  NextResponse.json({ error }, { status });
const word = (v: unknown, most: number): v is string =>
  typeof v === "string" && v.length > 0 && v.length <= most;
const name = (v: unknown): v is string =>
  word(v, 40) && /^[A-Za-z0-9_-]+$/.test(v);

export async function POST(req: NextRequest) {
  const s = store();
  if (!s) return no("Digging together isn't set up here yet.", 503);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return no("Nothing to do.", 400);
  const { open, room, key, id, offer, answer } = body as Record<
    string,
    unknown
  >;

  try {
    if (open || offer) {
      // Only what stores something new is counted.
      const ip = req.ip ?? req.headers.get("x-real-ip") ?? "unknown";
      const minute = Math.floor(Date.now() / 60_000);
      if ((await s.count(`rate:meet:${ip}:${minute}`)) > PER_MINUTE)
        return no("A lot at once! Try again in a minute.", 429);
    }
    if (open) {
      const room = randomBytes(9).toString("base64url");
      const key = randomBytes(18).toString("base64url");
      await s.set(`earth:${room}`, key, ROOM);
      return NextResponse.json({ room, key });
    }
    if (!name(room)) return no("Which land?", 400);
    const owner = await s.get(`earth:${room}`);
    if (!owner) return no("This land is closed. Ask for a new link.", 404);

    if (key !== undefined) {
      if (key !== owner) return no("This isn't your land.", 403);
      if (answer !== undefined) {
        if (!name(id) || !word(answer, LONGEST)) return no("No answer.", 400);
        await s.set(`earth:${room}:${id}`, answer, GREETING);
        return NextResponse.json({ ok: true });
      }
      const all = await s.take(`earth:${room}:door`);
      return NextResponse.json({ offers: all.map((o) => JSON.parse(o)) });
    }
    if (offer !== undefined) {
      if (!word(offer, LONGEST)) return no("No greeting.", 400);
      const id = randomBytes(9).toString("base64url");
      const n = await s.push(
        `earth:${room}:door`,
        JSON.stringify({ id, offer }),
        GREETING,
      );
      if (n > WAITING) return no("Many are waiting. Try again soon.", 429);
      return NextResponse.json({ id });
    }
    if (!name(id)) return no("Who are you?", 400);
    return NextResponse.json({
      answer: (await s.get(`earth:${room}:${id}`)) ?? undefined,
    });
  } catch (error) {
    console.error("[meet]", error);
    return no("The connection didn't work. Try again.", 500);
  }
}
