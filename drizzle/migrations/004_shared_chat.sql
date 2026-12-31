-- Copies of chats that somebody shared with a link.
-- The app runs this by itself the first time a chat is shared.

CREATE TABLE IF NOT EXISTS "SharedChat" (
  "id" TEXT PRIMARY KEY,
  "keyHash" CHAR(64) NOT NULL,
  "title" TEXT NOT NULL,
  "lines" JSONB NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);
