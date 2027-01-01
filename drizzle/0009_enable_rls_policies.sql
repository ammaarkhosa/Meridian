-- Phase 2: Database-level tenant isolation via PostgreSQL Row Level Security (RLS).
-- Every policy is fail-closed when transaction-local session variables
-- (`app.current_org_id`, `app.current_user_id`) are unset or empty.
-- Policies apply automatically to non-owner application roles and via `withTenantRlsContext`.

ALTER TABLE "organizations" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "meridian_rls_organizations" ON "organizations";
--> statement-breakpoint
CREATE POLICY "meridian_rls_organizations"
  ON "organizations"
  FOR ALL
  USING (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "id" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "id" = current_setting('app.current_org_id', true)
  );
--> statement-breakpoint
ALTER TABLE "user_profiles" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "meridian_rls_user_profiles" ON "user_profiles";
--> statement-breakpoint
CREATE POLICY "meridian_rls_user_profiles"
  ON "user_profiles"
  FOR ALL
  USING (
    nullif(current_setting('app.current_user_id', true), '') IS NOT NULL
    AND "user_id" = current_setting('app.current_user_id', true)
  )
  WITH CHECK (
    nullif(current_setting('app.current_user_id', true), '') IS NOT NULL
    AND "user_id" = current_setting('app.current_user_id', true)
  );
--> statement-breakpoint
ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "meridian_rls_notifications" ON "notifications";
--> statement-breakpoint
CREATE POLICY "meridian_rls_notifications"
  ON "notifications"
  FOR ALL
  USING (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND nullif(current_setting('app.current_user_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
    AND "user_id" = current_setting('app.current_user_id', true)
  )
  WITH CHECK (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND nullif(current_setting('app.current_user_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
    AND "user_id" = current_setting('app.current_user_id', true)
  );
--> statement-breakpoint
ALTER TABLE "organization_members" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "meridian_rls_organization_members" ON "organization_members";
--> statement-breakpoint
CREATE POLICY "meridian_rls_organization_members"
  ON "organization_members"
  FOR ALL
  USING (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  );
--> statement-breakpoint
ALTER TABLE "organization_invitations" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "meridian_rls_organization_invitations" ON "organization_invitations";
--> statement-breakpoint
CREATE POLICY "meridian_rls_organization_invitations"
  ON "organization_invitations"
  FOR ALL
  USING (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  );
--> statement-breakpoint
ALTER TABLE "activity_logs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "meridian_rls_activity_logs" ON "activity_logs";
--> statement-breakpoint
CREATE POLICY "meridian_rls_activity_logs"
  ON "activity_logs"
  FOR ALL
  USING (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  );
--> statement-breakpoint
ALTER TABLE "clients" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "meridian_rls_clients" ON "clients";
--> statement-breakpoint
CREATE POLICY "meridian_rls_clients"
  ON "clients"
  FOR ALL
  USING (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  );
--> statement-breakpoint
ALTER TABLE "projects" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "meridian_rls_projects" ON "projects";
--> statement-breakpoint
CREATE POLICY "meridian_rls_projects"
  ON "projects"
  FOR ALL
  USING (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  );
--> statement-breakpoint
ALTER TABLE "project_members" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "meridian_rls_project_members" ON "project_members";
--> statement-breakpoint
CREATE POLICY "meridian_rls_project_members"
  ON "project_members"
  FOR ALL
  USING (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  );
--> statement-breakpoint
ALTER TABLE "milestones" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "meridian_rls_milestones" ON "milestones";
--> statement-breakpoint
CREATE POLICY "meridian_rls_milestones"
  ON "milestones"
  FOR ALL
  USING (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  );
--> statement-breakpoint
ALTER TABLE "tasks" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "meridian_rls_tasks" ON "tasks";
--> statement-breakpoint
CREATE POLICY "meridian_rls_tasks"
  ON "tasks"
  FOR ALL
  USING (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  );
--> statement-breakpoint
ALTER TABLE "task_dependencies" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "meridian_rls_task_dependencies" ON "task_dependencies";
--> statement-breakpoint
CREATE POLICY "meridian_rls_task_dependencies"
  ON "task_dependencies"
  FOR ALL
  USING (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  );
--> statement-breakpoint
ALTER TABLE "task_comments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "meridian_rls_task_comments" ON "task_comments";
--> statement-breakpoint
CREATE POLICY "meridian_rls_task_comments"
  ON "task_comments"
  FOR ALL
  USING (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  );
--> statement-breakpoint
ALTER TABLE "time_entries" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "meridian_rls_time_entries" ON "time_entries";
--> statement-breakpoint
CREATE POLICY "meridian_rls_time_entries"
  ON "time_entries"
  FOR ALL
  USING (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  );
--> statement-breakpoint
ALTER TABLE "expenses" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "meridian_rls_expenses" ON "expenses";
--> statement-breakpoint
CREATE POLICY "meridian_rls_expenses"
  ON "expenses"
  FOR ALL
  USING (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  );
--> statement-breakpoint
ALTER TABLE "documents" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "meridian_rls_documents" ON "documents";
--> statement-breakpoint
CREATE POLICY "meridian_rls_documents"
  ON "documents"
  FOR ALL
  USING (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  );
--> statement-breakpoint
ALTER TABLE "document_versions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "meridian_rls_document_versions" ON "document_versions";
--> statement-breakpoint
CREATE POLICY "meridian_rls_document_versions"
  ON "document_versions"
  FOR ALL
  USING (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  );
--> statement-breakpoint
ALTER TABLE "approvals" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "meridian_rls_approvals" ON "approvals";
--> statement-breakpoint
CREATE POLICY "meridian_rls_approvals"
  ON "approvals"
  FOR ALL
  USING (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  );
--> statement-breakpoint
ALTER TABLE "automation_rules" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "meridian_rls_automation_rules" ON "automation_rules";
--> statement-breakpoint
CREATE POLICY "meridian_rls_automation_rules"
  ON "automation_rules"
  FOR ALL
  USING (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  );
--> statement-breakpoint
ALTER TABLE "automation_runs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "meridian_rls_automation_runs" ON "automation_runs";
--> statement-breakpoint
CREATE POLICY "meridian_rls_automation_runs"
  ON "automation_runs"
  FOR ALL
  USING (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  );
--> statement-breakpoint
ALTER TABLE "ai_insights" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "meridian_rls_ai_insights" ON "ai_insights";
--> statement-breakpoint
CREATE POLICY "meridian_rls_ai_insights"
  ON "ai_insights"
  FOR ALL
  USING (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    nullif(current_setting('app.current_org_id', true), '') IS NOT NULL
    AND "organization_id" = current_setting('app.current_org_id', true)
  );
