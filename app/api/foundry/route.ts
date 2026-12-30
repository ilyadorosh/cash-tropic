import { sql } from "@vercel/postgres";
import { Redis } from "@upstash/redis";
import { NextRequest, NextResponse } from "next/server";
import { masked, unfit } from "@/app/foundry/concepts";
import { FADE_DAYS } from "@/app/foundry/stores";
import { isAdmin } from "@/app/lib/admin";
import { carve, firstBreak, readStones } from "@/app/lib/stone";

export const dynamic = "force-dynamic";

const KEPT = "foundry:kept";
const FADING = "foundry:fading";
const fadeKey = (id: string) => `foundry:fade:${id}`;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

interface Row {
  id: string;
  title: string;
  description: string | null;
  completed: boolean;
  createdAt: string;
}

const query = (text: string, values?: unknown[]) =>
  sql.query(text, values as never[]);

async function state() {
  const redis = Redis.fromEnv();
  const now = Date.now();
  const [{ rows }, kept, ids, stones] = await Promise.all([
    query(
      'SELECT "id","title","description","completed","createdAt" FROM "TodoItem" ORDER BY "createdAt" DESC LIMIT 200',
    ),
    redis.smembers(KEPT),
    redis.zrange<string[]>(FADING, now, "+inf", { byScore: true }),
    readStones(query),
  ]);
  const fading = ids.length
    ? (
        await redis.mget<(Row & { until: number })[]>(...ids.map(fadeKey))
      ).filter(Boolean)
    : [];
  const isKept = new Set(kept);
  const isCarved = new Set(stones.map((s) => s.id));
  const todos = (rows as unknown as Row[]).filter((r) => !isCarved.has(r.id));
  // Anyone can read this, so a key typed in by mistake is not passed on.
  const safe = <T extends Row>(list: T[]) =>
    list.map((r) => ({ ...r, title: masked(r.title) }));
  return {
    waiting: safe(todos.filter((r) => !r.completed && !isKept.has(r.id))),
    kept: safe(todos.filter((r) => isKept.has(r.id))),
    fading: safe(fading),
    stones,
    broken: firstBreak(stones),
  };
}

export async function GET() {
  try {
    return NextResponse.json(await state());
  } catch (error) {
    console.error("[foundry] read failed:", error);
    return NextResponse.json({ error: "Storage is away" }, { status: 503 });
  }
}

const idsIn = (list: unknown): string[] =>
  Array.isArray(list)
    ? list.filter((x): x is string => typeof x === "string" && UUID.test(x))
    : [];

/** Files a finished run: { fade: [id], keep: [id], carve: [{ id, author }] },
 * or brings one fading item back: { restore: id }. */
export async function POST(req: NextRequest) {
  if (!isAdmin(req))
    return NextResponse.json({ error: "Admin code needed" }, { status: 401 });
  try {
    const body = await req.json();
    const redis = Redis.fromEnv();

    const [restore] = idsIn([body.restore]);
    if (restore) {
      const row = await redis.get<Row>(fadeKey(restore));
      if (!row)
        return NextResponse.json({ error: "It has faded" }, { status: 404 });
      await query(
        'INSERT INTO "TodoItem" ("id","title","description","completed","createdAt") VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
        [row.id, row.title, row.description, row.completed, row.createdAt],
      );
      await redis.del(fadeKey(restore), "todos:all");
      await redis.zrem(FADING, restore);
      return NextResponse.json(await state());
    }

    const fade = idsIn(body.fade);
    const keep = idsIn(body.keep);
    const stones: { id: string; author: string | null }[] = (
      Array.isArray(body.carve) ? body.carve : []
    )
      .filter((c: { id?: unknown }) => idsIn([c?.id]).length)
      .map((c: { id: string; author?: unknown }) => ({
        id: c.id,
        author:
          typeof c.author === "string"
            ? c.author.trim().slice(0, 80) || null
            : null,
      }));
    const all = [...fade, ...keep, ...stones.map((s) => s.id)];
    if (!all.length || all.length > 200 || new Set(all).size !== all.length)
      return NextResponse.json({ error: "Nothing to file" }, { status: 400 });
    const { rows } = await query(
      'SELECT "id","title","description","completed","createdAt" FROM "TodoItem" WHERE "id" = ANY($1::uuid[])',
      [all],
    );
    const found = new Map((rows as unknown as Row[]).map((r) => [r.id, r]));

    // Check everything permanent before writing anything at all.
    const entries = stones.flatMap((s) => {
      const row = found.get(s.id);
      return row ? [{ ...s, title: row.title }] : [];
    });
    for (const e of entries) {
      const why = unfit(e.title) ?? (e.author && unfit(e.author));
      if (why)
        return NextResponse.json(
          { error: `“${e.title.slice(0, 12)}…” cannot be carved: ${why}.` },
          { status: 422 },
        );
    }
    if (entries.length) await carve(query, entries);
    if (keep.length) await redis.sadd(KEPT, keep[0], ...keep.slice(1));
    for (const id of fade) {
      const row = found.get(id);
      if (!row) continue;
      const until = Date.now() + FADE_DAYS * 86_400_000;
      // Safe in Redis first, only then out of Postgres.
      await redis.set(fadeKey(id), JSON.stringify({ ...row, until }), {
        ex: FADE_DAYS * 86_400,
      });
      await redis.zadd(FADING, { score: until, member: id });
      await query('DELETE FROM "TodoItem" WHERE "id" = $1', [id]);
    }
    await redis.del("todos:all");
    return NextResponse.json(await state());
  } catch (error) {
    console.error("[foundry] write failed:", error);
    return NextResponse.json(
      { error: "Not everything was written. Reload to see what was." },
      { status: 500 },
    );
  }
}
