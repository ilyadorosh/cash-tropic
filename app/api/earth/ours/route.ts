import { Redis } from "@upstash/redis";
import { NextRequest, NextResponse } from "next/server";
import {
  type Change,
  type Layer,
  MOST_CHANGES,
  MOST_THINGS,
  tidy,
} from "@/app/earth/ours";
import { isAdmin } from "@/app/lib/admin";

/**
 * Everybody's city. Whoever plays may change it, so three things keep it whole:
 * the map of the editor is never touched, every day begins with a copy that you
 * can go back to, and only what a building is made of gets in.
 */
export const dynamic = "force-dynamic";

const REV = "earth:ours:rev";
const ALL = "earth:ours";
const LOG = "earth:ours:log";
/** So many of the latest changes can be sent one by one. */
const KEPT = 600;
const BODY = 400_000;
const PER_MINUTE = 40;
const PER_DAY = 40_000;
const DAYS = 60 * 60 * 24 * 30;

const no = (error: string, status: number) =>
  NextResponse.json({ error }, { status });
const ready = () =>
  !!process.env.UPSTASH_REDIS_REST_URL &&
  !!process.env.UPSTASH_REDIS_REST_TOKEN;
const today = () => new Date().toISOString().slice(0, 10);
const copyOf = (day: string) => `earth:ours:day:${day}`;

/** Each change gets the next number. All of it happens at once, or not at all. */
const WRITE = `
if redis.call('EXISTS', KEYS[2]) == 1 and redis.call('EXISTS', KEYS[4]) == 0 then
  redis.call('COPY', KEYS[2], KEYS[4])
  redis.call('EXPIRE', KEYS[4], ${DAYS})
end
local room = ${MOST_THINGS} - redis.call('HLEN', KEYS[2])
local rev = tonumber(redis.call('GET', KEYS[1]) or '0')
for i = 1, #ARGV, 2 do
  local new = redis.call('HEXISTS', KEYS[2], ARGV[i]) == 0
  if not new or room > 0 then
    if new then room = room - 1 end
    rev = redis.call('INCR', KEYS[1])
    redis.call('HSET', KEYS[2], ARGV[i], ARGV[i + 1])
    redis.call('LPUSH', KEYS[3], '{"r":' .. rev .. ',"id":"' .. ARGV[i] .. '","v":' .. ARGV[i + 1] .. '}')
  end
end
redis.call('LTRIM', KEYS[3], 0, ${KEPT - 1})
return rev`;

async function since(kv: Redis, rev: number, from: number): Promise<Layer> {
  if (from === rev) return { rev, items: [] };
  if (from > 0 && from < rev && rev - from <= KEPT) {
    const log = await kv.lrange<Change & { r: number }>(LOG, 0, rev - from + 9);
    const news = log.filter((c) => c.r > from);
    // Somebody went back to an old copy, and the numbers jumped.
    if (news.some((c) => c.r === from + 1)) {
      const last = new Map<string, Change>();
      news.reverse().forEach(({ id, v }) => last.set(id, { id, v }));
      return {
        rev: Math.max(rev, ...news.map((c) => c.r)),
        items: Array.from(last.values()),
      };
    }
  }
  const all = (await kv.hgetall<Record<string, Change["v"]>>(ALL)) ?? {};
  return {
    rev,
    all: true,
    items: Object.entries(all).map(([id, v]) => ({ id, v })),
  };
}
const number = (v: unknown) => {
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
};

export async function GET(req: NextRequest) {
  // At home, without a database, the city is only the map of the editor.
  if (!ready()) return NextResponse.json({ rev: 0, items: [] });
  const from = number(req.nextUrl.searchParams.get("since"));
  try {
    const kv = Redis.fromEnv();
    const rev = number(await kv.get(REV));
    return NextResponse.json(await since(kv, rev, from), {
      // A hundred players who ask in the same moment are one question.
      headers: {
        "Cache-Control": "public, max-age=0, s-maxage=3",
      },
    });
  } catch (error) {
    console.error("ours GET", error);
    return no("The city doesn't answer", 503);
  }
}

export async function POST(req: NextRequest) {
  if (!ready()) return no("No database", 503);
  const text = await req.text();
  if (text.length > BODY) return no("Too much at once", 413);
  let body: any = null;
  try {
    body = JSON.parse(text);
  } catch {
    // Then there is nothing in it.
  }
  if (!Array.isArray(body?.changes)) return no("Nothing to change", 400);
  const changes = body.changes
    .slice(0, MOST_CHANGES)
    .map((c: any) => tidy(c ?? {}))
    .filter(Boolean) as Change[];
  const from = number(body.since);
  try {
    const kv = Redis.fromEnv();
    const now = Date.now();
    const ip = req.ip ?? req.headers.get("x-real-ip") ?? "unknown";
    const mine = `rate:ours:${ip}:${Math.floor(now / 60_000)}`;
    const all = `rate:ours:${today()}`;
    const [a, , b] = await kv
      .multi()
      .incr(mine)
      .expire(mine, 120)
      .incr(all)
      .expire(all, 172_800)
      .exec<[number, number, number, number]>();
    if (a > PER_MINUTE || b > PER_DAY) return no("Slow down a little", 429);
    let rev = number(await kv.get(REV));
    if (changes.length)
      rev = number(
        await kv.eval(
          WRITE,
          [REV, ALL, LOG, copyOf(today())],
          changes.flatMap(({ id, v }) => [id, JSON.stringify(v)]),
        ),
      );
    return NextResponse.json(await since(kv, rev, from));
  } catch (error) {
    console.error("ours POST", error);
    return no("The city doesn't answer", 503);
  }
}

/** Back to how it was on one of the last mornings, or to the bare map. */
export async function PUT(req: NextRequest) {
  if (!isAdmin(req)) return no("Admin code needed", 401);
  if (!ready()) return no("No database", 503);
  const { day } = await req.json().catch(() => ({ day: "" }));
  if (day !== "" && !/^\d{4}-\d\d-\d\d$/.test(day))
    return no("Which day?", 400);
  try {
    const kv = Redis.fromEnv();
    if (day && !(await kv.exists(copyOf(day)))) return no("No copy", 404);
    // What is there now is kept as well, in case this was a mistake.
    if (await kv.exists(ALL)) {
      const before = `${copyOf(today())}:before-${Date.now()}`;
      await kv.copy(ALL, before);
      await kv.expire(before, DAYS);
    }
    if (day) {
      await kv.copy(copyOf(day), ALL, { replace: true });
      await kv.persist(ALL);
    } else await kv.del(ALL);
    // A jump in the numbers: everybody has to load all of it again.
    const rev = await kv.incrby(REV, 10_000);
    return NextResponse.json({ rev });
  } catch (error) {
    console.error("ours PUT", error);
    return no("The city doesn't answer", 503);
  }
}
