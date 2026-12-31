import { createHash, randomBytes } from "node:crypto";
import { sql } from "@vercel/postgres";
import type { SharedChat } from "../share/shared-chat";

/** Same as drizzle/migrations/004_shared_chat.sql; safe to run again. */
const SETUP = `CREATE TABLE IF NOT EXISTS "SharedChat" (
  "id" TEXT PRIMARY KEY,
  "keyHash" CHAR(64) NOT NULL,
  "title" TEXT NOT NULL,
  "lines" JSONB NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now()
)`;

const secret = (bytes: number) => randomBytes(bytes).toString("base64url");
const hash = (key: string) => createHash("sha256").update(key).digest("hex");
const noTableYet = (error: unknown) =>
  (error as { code?: string }).code === "42P01";

/** Keeps a copy. Whoever has the id can read it, whoever has the key ends it. */
export async function shareChat({ title, lines }: SharedChat) {
  const id = secret(12);
  const key = secret(24);
  await sql.query(SETUP);
  await sql.query(
    'INSERT INTO "SharedChat" ("id","keyHash","title","lines") VALUES ($1,$2,$3,$4)',
    [id, hash(key), title, JSON.stringify(lines)],
  );
  return { id, key };
}

export async function readSharedChat(id: string): Promise<SharedChat | null> {
  try {
    const { rows } = await sql.query(
      'SELECT "title","lines" FROM "SharedChat" WHERE "id" = $1',
      [id],
    );
    return (rows[0] as SharedChat) ?? null;
  } catch (error) {
    if (noTableYet(error)) return null;
    throw error;
  }
}

/** Without a key only for the owner of the site. True when the link is gone. */
export async function stopSharing(id: string, key: string | null) {
  try {
    if (key === null) {
      await sql.query('DELETE FROM "SharedChat" WHERE "id" = $1', [id]);
      return true;
    }
    await sql.query(
      'DELETE FROM "SharedChat" WHERE "id" = $1 AND "keyHash" = $2',
      [id, hash(key)],
    );
    return (await readSharedChat(id)) === null;
  } catch (error) {
    if (noTableYet(error)) return true;
    throw error;
  }
}
