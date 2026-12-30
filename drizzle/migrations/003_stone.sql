-- The stone: a public list that only grows.
-- The app runs this by itself the first time something is carved.

CREATE TABLE IF NOT EXISTS "Stone" (
    "n" INTEGER PRIMARY KEY,
    "id" UUID NOT NULL UNIQUE,
    "title" TEXT NOT NULL,
    "author" TEXT,
    "at" TEXT NOT NULL,
    "prev" CHAR(64) NOT NULL UNIQUE,
    "hash" CHAR(64) NOT NULL UNIQUE
  );

CREATE OR REPLACE FUNCTION stone_is_final() RETURNS trigger AS $$
  BEGIN
    RAISE EXCEPTION 'What is carved in stone stays there';
  END $$ LANGUAGE plpgsql;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'stone_no_change') THEN
      CREATE TRIGGER stone_no_change BEFORE UPDATE OR DELETE ON "Stone"
        FOR EACH ROW EXECUTE FUNCTION stone_is_final();
      CREATE TRIGGER stone_no_empty BEFORE TRUNCATE ON "Stone"
        FOR EACH STATEMENT EXECUTE FUNCTION stone_is_final();
    END IF;
  END $$;
