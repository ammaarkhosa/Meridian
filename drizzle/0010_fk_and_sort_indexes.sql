CREATE INDEX "org_invitations_org_status_idx" ON "organization_invitations" USING btree ("organization_id","status","created_at");--> statement-breakpoint
CREATE INDEX "user_profiles_default_org_idx" ON "user_profiles" USING btree ("default_organization_id");--> statement-breakpoint
CREATE INDEX "projects_org_updated_idx" ON "projects" USING btree ("organization_id","updated_at");--> statement-breakpoint
CREATE INDEX "projects_lead_id_idx" ON "projects" USING btree ("lead_id");--> statement-breakpoint
CREATE INDEX "milestones_org_project_idx" ON "milestones" USING btree ("organization_id","project_id");--> statement-breakpoint
CREATE INDEX "milestones_org_due_date_idx" ON "milestones" USING btree ("organization_id","due_date");--> statement-breakpoint
CREATE INDEX "task_deps_org_project_idx" ON "task_dependencies" USING btree ("organization_id","project_id");--> statement-breakpoint
CREATE INDEX "tasks_org_updated_idx" ON "tasks" USING btree ("organization_id","updated_at");--> statement-breakpoint
CREATE INDEX "tasks_org_due_date_idx" ON "tasks" USING btree ("organization_id","due_date");--> statement-breakpoint
CREATE INDEX "approvals_org_created_idx" ON "approvals" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "approvals_document_id_idx" ON "approvals" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "approvals_milestone_id_idx" ON "approvals" USING btree ("milestone_id");--> statement-breakpoint
CREATE INDEX "doc_versions_org_idx" ON "document_versions" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "documents_org_updated_idx" ON "documents" USING btree ("organization_id","updated_at");