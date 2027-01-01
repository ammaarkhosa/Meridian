-- Phase 3: Stored weighted `tsvector` columns ('english' dictionary explicitly)
-- indexed with GIN alongside `pg_trgm` trigram GIN indexes for sub-50ms hybrid search.

CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
DROP INDEX IF EXISTS "projects_search_fts_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "tasks_search_fts_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "clients_search_fts_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "documents_search_fts_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "approvals_search_fts_idx";
--> statement-breakpoint
ALTER TABLE "projects"
  ADD COLUMN IF NOT EXISTS "search_vector" tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce("name", '')), 'A') ||
    setweight(to_tsvector('english', coalesce("key", '')), 'A') ||
    setweight(to_tsvector('english', coalesce("description", '')), 'B')
  ) STORED;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "projects_search_vector_gin_idx"
  ON "projects"
  USING GIN ("search_vector");
--> statement-breakpoint
ALTER TABLE "tasks"
  ADD COLUMN IF NOT EXISTS "search_vector" tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce("title", '')), 'A') ||
    setweight(to_tsvector('english', coalesce("description", '')), 'B')
  ) STORED;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tasks_search_vector_gin_idx"
  ON "tasks"
  USING GIN ("search_vector");
--> statement-breakpoint
ALTER TABLE "clients"
  ADD COLUMN IF NOT EXISTS "search_vector" tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce("name", '')), 'A') ||
    setweight(to_tsvector('english', coalesce("code", '')), 'A') ||
    setweight(to_tsvector('english', coalesce("primary_contact_name", '')), 'B') ||
    setweight(to_tsvector('english', coalesce("industry", '')), 'C')
  ) STORED;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "clients_search_vector_gin_idx"
  ON "clients"
  USING GIN ("search_vector");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "clients_contact_trgm_idx"
  ON "clients"
  USING GIN ("primary_contact_name" gin_trgm_ops);
--> statement-breakpoint
ALTER TABLE "documents"
  ADD COLUMN IF NOT EXISTS "search_vector" tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce("title", '')), 'A') ||
    setweight(to_tsvector('english', coalesce("category", '')), 'B')
  ) STORED;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "documents_search_vector_gin_idx"
  ON "documents"
  USING GIN ("search_vector");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "documents_category_trgm_idx"
  ON "documents"
  USING GIN ("category" gin_trgm_ops);
--> statement-breakpoint
ALTER TABLE "approvals"
  ADD COLUMN IF NOT EXISTS "search_vector" tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce("title", '')), 'A') ||
    setweight(to_tsvector('english', coalesce("description", '')), 'B')
  ) STORED;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "approvals_search_vector_gin_idx"
  ON "approvals"
  USING GIN ("search_vector");
