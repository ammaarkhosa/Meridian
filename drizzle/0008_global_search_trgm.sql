CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "projects_search_fts_idx"
  ON "projects"
  USING GIN (to_tsvector('english', coalesce("name", '') || ' ' || coalesce("key", '') || ' ' || coalesce("description", '')));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "projects_name_trgm_idx"
  ON "projects"
  USING GIN ("name" gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "projects_key_trgm_idx"
  ON "projects"
  USING GIN ("key" gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tasks_search_fts_idx"
  ON "tasks"
  USING GIN (to_tsvector('english', coalesce("title", '') || ' ' || coalesce("description", '')));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tasks_title_trgm_idx"
  ON "tasks"
  USING GIN ("title" gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "clients_search_fts_idx"
  ON "clients"
  USING GIN (to_tsvector('english', coalesce("name", '') || ' ' || coalesce("code", '') || ' ' || coalesce("primary_contact_name", '') || ' ' || coalesce("industry", '')));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "clients_name_trgm_idx"
  ON "clients"
  USING GIN ("name" gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "clients_code_trgm_idx"
  ON "clients"
  USING GIN ("code" gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "documents_search_fts_idx"
  ON "documents"
  USING GIN (to_tsvector('english', coalesce("title", '') || ' ' || coalesce("category", '')));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "documents_title_trgm_idx"
  ON "documents"
  USING GIN ("title" gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "approvals_search_fts_idx"
  ON "approvals"
  USING GIN (to_tsvector('english', coalesce("title", '') || ' ' || coalesce("description", '')));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "approvals_title_trgm_idx"
  ON "approvals"
  USING GIN ("title" gin_trgm_ops);
