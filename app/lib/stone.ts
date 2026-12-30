import { createHash } from "node:crypto";

/**
 * A public list that only grows. Each entry's fingerprint includes the one
 * before it, so changing any old entry would break every fingerprint after it.
 * The database itself also refuses to update, delete or empty the table.
 */
export interface Stone {
  n: number;
  id: string;
  title: string;
  author: string | null;
  at: string;
  prev: string;
  hash: string;
}
type Query = (
  text: string,
  values?: unknown[],
) => Promise<{ rows: Record<string, unknown>[] }>;

export const START = "0".repeat(64);

export const fingerprint = (s: Omit<Stone, "hash">) =>
  createHash("sha256")
    .update(JSON.stringify([s.n, s.id, s.title, s.author, s.at, s.prev]))
    .digest("hex");

/** The number of the first entry that does not fit, or null when all do. */
export function firstBreak(stones: Stone[]): number | null {
  let prev = START;
  for (let i = 0; i < stones.length; i++) {
    const s = stones[i];
    if (s.n !== i + 1 || s.prev !== prev || fingerprint(s) !== s.hash)
      return i + 1;
    prev = s.hash;
  }
  return null;
}

/** Same as drizzle/migrations/003_stone.sql; safe to run again. */
export const SETUP = [
  `CREATE TABLE IF NOT EXISTS "Stone" (
    "n" INTEGER PRIMARY KEY,
    "id" UUID NOT NULL UNIQUE,
    "title" TEXT NOT NULL,
    "author" TEXT,
    "at" TEXT NOT NULL,
    "prev" CHAR(64) NOT NULL UNIQUE,
    "hash" CHAR(64) NOT NULL UNIQUE
  )`,
  `CREATE OR REPLACE FUNCTION stone_is_final() RETURNS trigger AS $$
  BEGIN
    RAISE EXCEPTION 'What is carved in stone stays there';
  END $$ LANGUAGE plpgsql`,
  `DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'stone_no_change') THEN
      CREATE TRIGGER stone_no_change BEFORE UPDATE OR DELETE ON "Stone"
        FOR EACH ROW EXECUTE FUNCTION stone_is_final();
      CREATE TRIGGER stone_no_empty BEFORE TRUNCATE ON "Stone"
        FOR EACH STATEMENT EXECUTE FUNCTION stone_is_final();
    END IF;
  END $$`,
];

export async function readStones(query: Query): Promise<Stone[]> {
  try {
    const { rows } = await query('SELECT * FROM "Stone" ORDER BY "n"');
    return rows as unknown as Stone[];
  } catch (error) {
    // Nothing has been carved yet, so there is no table.
    if ((error as { code?: string }).code === "42P01") return [];
    throw error;
  }
}

export async function carve(
  query: Query,
  items: { id: string; title: string; author: string | null }[],
) {
  for (const s of SETUP) await query(s);
  const stones = await readStones(query);
  const known = new Set(stones.map((s) => s.id));
  let last = stones[stones.length - 1];
  for (const item of items) {
    if (known.has(item.id)) continue;
    const entry = {
      n: (last?.n ?? 0) + 1,
      ...item,
      at: new Date().toISOString(),
      prev: last?.hash ?? START,
    };
    last = { ...entry, hash: fingerprint(entry) };
    // If someone else carved in the meantime, the unique number refuses this.
    await query(
      'INSERT INTO "Stone" ("n","id","title","author","at","prev","hash") VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [last.n, last.id, last.title, last.author, last.at, last.prev, last.hash],
    );
  }
}
